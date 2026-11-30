// Servidor HTTP sem dependências: serve a tela e a API do jogo.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameMaster, InputError } from './game.js';
import { createStore } from './store.js';
import { createProvider } from './providers/index.js';
import { publicView, journalView } from './engine/state.js';
import { createPollinationsClient } from './images/pollinations.js';
import { createPortraitService, SLUG_RE } from './images/portraits.js';
import { ProviderBusyError } from './providers/errors.js';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PUBLIC = path.join(ROOT, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readBody(req, limit = 4096) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw Object.assign(new Error('corpo grande demais'), { status: 413 });
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('JSON inválido'), { status: 400 });
  }
}

async function serveStatic(req, res) {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const filePath = path.normalize(path.join(PUBLIC, urlPath === '/' ? 'index.html' : urlPath));
  if (!filePath.startsWith(PUBLIC + path.sep)) return send(res, 403, { error: 'proibido' });
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { 'content-type': TYPES[path.extname(filePath)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    send(res, 404, { error: 'não encontrado' });
  }
}

export function createServer({ gm, store, portraits = null, log = console.log }) {
  // Coloca retratos na fila sem atrasar a resposta da jogada.
  const queuePortraits = (state) => portraits?.ensure(state).catch((err) => log(`retratos: ${err.message}`));

  const busy = new Set(); // uma ação por vez em cada partida

  return http.createServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://x');
      if (pathname === '/api/games' && req.method === 'POST') {
        const state = await gm.newGame(await readBody(req));
        await store.save(state);
        log(`nova partida ${state.id}: "${state.world.title}" (${state.world.genre})`);
        queuePortraits(state);
        return send(res, 201, publicView(state));
      }
      const m = pathname.match(/^\/api\/games\/([^/]+)(?:\/(act|class|journal|portraits)(?:\/([a-z0-9-]+)\.jpg)?)?$/);
      if (m) {
        const state = await store.load(m[1]);
        if (!state) return send(res, 404, { error: 'partida não encontrada' });
        if (!m[2] && req.method === 'GET') return send(res, 200, publicView(state));
        if (m[2] === 'journal' && req.method === 'GET') return send(res, 200, journalView(state));
        if (m[2] === 'portraits' && req.method === 'GET') {
          if (!portraits) return send(res, 200, { ready: {}, pending: 0, enabled: false });
          if (!m[3]) {
            queuePortraits(state);
            return send(res, 200, { ...(await portraits.status(state)), enabled: true });
          }
          if (!SLUG_RE.test(m[3])) return send(res, 404, { error: 'retrato não encontrado' });
          try {
            const img = await readFile(portraits.fileFor(state.id, m[3]));
            res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'max-age=86400' });
            return res.end(img);
          } catch {
            return send(res, 404, { error: 'retrato ainda não existe' });
          }
        }
        if (m[3]) return send(res, 404, { error: 'rota desconhecida' });
        if ((m[2] === 'act' || m[2] === 'class') && req.method === 'POST') {
          const action = m[2];
          if (busy.has(state.id)) return send(res, 409, { error: 'a mestre ainda está pensando' });
          busy.add(state.id);
          try {
            const body = await readBody(req);
            const choice = Number.isInteger(body.choice) ? { choice: body.choice } : null;
            try {
              if (action === 'class') await gm.pickClass(state, choice ?? { custom: body.custom });
              else await gm.act(state, choice ?? { text: body.text });
            } catch (err) {
              if (err instanceof InputError || /opção inválida|ação vazia|já terminou|escolha uma classe/.test(err.message)) {
                return send(res, 400, { error: err.message });
              }
              throw err;
            }
            await store.save(state);
            queuePortraits(state);
            return send(res, 200, publicView(state));
          } finally {
            busy.delete(state.id);
          }
        }
        return send(res, 405, { error: 'método não permitido' });
      }
      if (pathname.startsWith('/api/')) return send(res, 404, { error: 'rota desconhecida' });
      if (req.method !== 'GET') return send(res, 405, { error: 'método não permitido' });
      return serveStatic(req, res);
    } catch (err) {
      if (err instanceof InputError) return send(res, 400, { error: err.message });
      if (err instanceof ProviderBusyError) {
        log(`IA ocupada: ${err.detail}`);
        return send(res, 503, { error: err.message, busy: true });
      }
      log(`erro: ${err.message}`);
      send(res, err.status ?? 502, { error: err.status ? err.message : `a mestre travou: ${err.message}` });
    }
  });
}

// Executado direto: `npm start`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.loadEnvFile(path.join(ROOT, '.env'));
  } catch {
    /* sem .env: usa o mestre falso */
  }
  const provider = createProvider();
  const gm = new GameMaster({ provider, log: console.log });
  const store = createStore(path.join(ROOT, 'data', 'saves'));
  const imagesOn = (process.env.IMAGES || 'pollinations').toLowerCase() !== 'off';
  const portraits = imagesOn
    ? createPortraitService({
        dir: path.join(ROOT, 'data', 'portraits'),
        client: createPollinationsClient({ key: process.env.POLLINATIONS_KEY || '', url: process.env.POLLINATIONS_URL || '' }),
        log: console.log,
      })
    : null;
  const port = Number(process.env.PORT || 3000);
  createServer({ gm, store, portraits }).listen(port, '127.0.0.1', () => {
    console.log(`Mestre IA rodando em http://localhost:${port} (IA: ${provider.name}; retratos: ${portraits ? 'ligados' : 'desligados'})`);
  });
}
