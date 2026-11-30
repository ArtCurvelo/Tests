// Retratos realistas: uma fila em segundo plano gera uma imagem por personagem e salva no disco.
// O estado da partida não é alterado: "tem retrato" = o arquivo existe. Assim não há corrida
// entre a fila e as jogadas.
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { RateLimitError } from './pollinations.js';
import { findAvatar } from '../../public/avatars.js';
import { describeAppearance } from '../../public/options.js';

const GAME_ID_RE = /^[0-9a-f-]{36}$/;
export const SLUG_RE = /^[a-z0-9-]{1,48}$/;
export const PLAYER_SLUG = 'p--jogador';

export function slugFor(name) {
  const s = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  return s || 'sem-nome';
}

function seedFor(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return (h >>> 0) % 1_000_000;
}

const QUALITY = 'realistic portrait, head and shoulders, detailed face, natural skin texture, cinematic lighting, sharp focus, shallow depth of field, high detail, no text, no watermark';

export function npcPrompt(npc, world) {
  const who = npc.portrait || [npc.role, npc.appearance].filter(Boolean).join(', ');
  return `${QUALITY}. ${who}. Setting: ${world.art_style || world.genre}.`;
}

export function playerPrompt(player, world) {
  const style = findAvatar(player.avatar)?.lookEn ?? 'a traveler';
  const body = player.appearance ? describeAppearance(player.appearance).en : 'a person';
  return `${QUALITY}. A ${body}; ${style}; dressed and equipped as a ${player.className} (${world.genre}). Setting: ${world.art_style || world.genre}.`;
}

export function createPortraitService({ dir, client, log = () => {}, wait = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const queue = [];          // { gameId, slug, prompt, seed }
  const queued = new Set();  // "gameId/slug"
  const failed = new Map();  // "gameId/slug" -> tentativas
  const lastError = new Map(); // gameId -> mensagem do último erro (para mostrar na tela)
  let running = false;
  let idle = Promise.resolve();
  let ensuring = 0; // chamadas de ensure() ainda montando a fila

  const fileFor = (gameId, slug) => {
    if (!GAME_ID_RE.test(gameId) || !SLUG_RE.test(slug)) throw new Error('retrato inválido');
    return path.join(dir, gameId, `${slug}.jpg`);
  };
  const exists = (f) => access(f).then(() => true, () => false);

  function enqueue(job, front = false) {
    const key = `${job.gameId}/${job.slug}`;
    if (queued.has(key)) {
      // já está na fila: se ficou urgente (ex.: começou a falar), passa para a frente
      const idx = queue.findIndex((j) => j.gameId === job.gameId && j.slug === job.slug);
      if (front && idx > 0) queue.unshift(...queue.splice(idx, 1));
      return;
    }
    if ((failed.get(key) ?? 0) >= 3) return;
    queued.add(key);
    front ? queue.unshift(job) : queue.push(job);
  }

  function kick() {
    if (!running && queue.length) idle = run();
  }

  async function run() {
    running = true;
    while (queue.length) {
      const job = queue.shift();
      const key = `${job.gameId}/${job.slug}`;
      const file = fileFor(job.gameId, job.slug);
      try {
        if (!(await exists(file))) {
          const img = await client.generate({ prompt: job.prompt, seed: job.seed });
          await mkdir(path.dirname(file), { recursive: true });
          await writeFile(file, img);
          log(`retrato pronto: ${job.label}`);
        }
        queued.delete(key);
        lastError.delete(job.gameId);
        if (queue.length) await wait(client.intervalMs);
      } catch (err) {
        if (err instanceof RateLimitError) {
          log(`retratos: ${err.message}`);
          lastError.set(job.gameId, err.message);
          queue.unshift(job); // tenta o mesmo de novo depois da espera
          await wait(err.retryAfterMs);
          continue;
        }
        queued.delete(key);
        failed.set(key, (failed.get(key) ?? 0) + 1);
        log(`retrato falhou (${job.label}): ${err.message}`);
        lastError.set(job.gameId, err.message);
        if (queue.length) await wait(client.intervalMs);
      }
    }
    running = false;
  }

  return {
    fileFor,

    // Coloca na fila quem ainda não tem retrato: jogador primeiro, depois quem está falando.
    async ensure(state) {
      if (!GAME_ID_RE.test(state.id)) return;
      ensuring++;
      try {
        await fill(state);
      } finally {
        ensuring--;
      }
      kick(); // só começa a gerar depois que a fila está na ordem certa
    },

    // Para a tela: quais retratos já existem (nome -> endereço) e quantos ainda estão na fila.
    status,

    // Só para testes: espera a fila esvaziar.
    async drain() {
      while (ensuring > 0 || running) {
        await idle;
        await new Promise((r) => setImmediate(r));
      }
    },
  };

  async function fill(state) {
      const jobs = [];
      if (state.player.className) {
        jobs.push({ slug: PLAYER_SLUG, label: state.player.name, prompt: playerPrompt(state.player, state.world), seed: seedFor(state.id + state.player.name) });
      }
      const speaker = state.current?.speaker;
      // quem já apareceu primeiro (quem fala na frente); os outros do mundo depois,
      // para já estarem prontos quando entrarem na história
      const met = [...state.npcs].sort((a, b) => (b.name === speaker) - (a.name === speaker) || Number(b.met) - Number(a.met));
      for (const n of met) jobs.push({ slug: slugFor(n.name), label: n.name, prompt: npcPrompt(n, state.world), seed: seedFor(state.id + n.name) });
      const missing = [];
      for (const j of jobs) if (!(await exists(fileFor(state.id, j.slug)))) missing.push({ ...j, gameId: state.id });
      const urgent = (j) => j.slug === PLAYER_SLUG || j.label === speaker;
      // jogador fica na frente de tudo, quem está falando logo atrás
      for (const j of missing.filter(urgent).reverse()) enqueue(j, true);
      for (const j of missing.filter((j) => !urgent(j))) enqueue(j);
  }

  async function status(state) {
      const ready = {};
      const people = [{ name: state.player.name, slug: PLAYER_SLUG, key: '@player' }, ...state.npcs.filter((n) => n.met).map((n) => ({ name: n.name, slug: slugFor(n.name), key: n.name }))];
      let pending = 0;
      for (const p of people) {
        if (await exists(fileFor(state.id, p.slug))) ready[p.key] = `/api/games/${state.id}/portraits/${p.slug}.jpg`;
        else if (queued.has(`${state.id}/${p.slug}`)) pending++;
      }
      return { ready, pending, error: lastError.get(state.id) ?? null };
  }
}
