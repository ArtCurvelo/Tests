import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createPollinationsClient, RateLimitError } from '../src/images/pollinations.js';
import { createPortraitService, slugFor, PLAYER_SLUG, npcPrompt } from '../src/images/portraits.js';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
function reply(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300, status,
    headers: { get: (h) => headers[h.toLowerCase()] ?? null },
    arrayBuffer: async () => body,
  };
}

test('pollinations grátis: prompt no caminho, tamanho e semente na query, sem chave', async () => {
  const calls = [];
  const c = createPollinationsClient({ fetchImpl: async (url, init) => (calls.push({ url, init }), reply(200, JPEG, { 'content-type': 'image/jpeg' })) });
  const img = await c.generate({ prompt: 'velha bruxa, olhos/verdes', seed: 7 });
  assert.deepEqual(img, JPEG);
  const u = new URL(calls[0].url);
  assert.equal(u.origin + u.pathname, 'https://image.pollinations.ai/prompt/' + encodeURIComponent('velha bruxa, olhos/verdes'));
  assert.equal(u.searchParams.get('width'), '512');
  assert.equal(u.searchParams.get('height'), '768');
  assert.equal(u.searchParams.get('seed'), '7');
  assert.equal(calls[0].init.headers.authorization, undefined);
  assert.equal(c.intervalMs, 46_000);
});

test('pollinations com chave: manda no cabeçalho, nunca na URL', async () => {
  const calls = [];
  const c = createPollinationsClient({ key: 'sk_segredo', fetchImpl: async (url, init) => (calls.push({ url, init }), reply(200, JPEG, { 'content-type': 'image/jpeg' })) });
  await c.generate({ prompt: 'x', seed: 1 });
  assert.equal(calls[0].init.headers.authorization, 'Bearer sk_segredo');
  assert.ok(!calls[0].url.includes('sk_segredo'));
});

test('pollinations: limite vira RateLimitError com o tempo de espera; resposta sem imagem dá erro', async () => {
  const limited = createPollinationsClient({ fetchImpl: async () => reply(402, Buffer.alloc(0), { 'retry-after': '30' }) });
  await assert.rejects(limited.generate({ prompt: 'x', seed: 1 }), (e) => e instanceof RateLimitError && e.retryAfterMs === 30_000);
  const html = createPollinationsClient({ fetchImpl: async () => reply(200, Buffer.from('<html>'), { 'content-type': 'text/html' }) });
  await assert.rejects(html.generate({ prompt: 'x', seed: 1 }), /não devolveu imagem/);
});

test('slug: tira acento e símbolo, nunca vazio', () => {
  assert.equal(slugFor('Irmã Velka'), 'irma-velka');
  assert.equal(slugFor('Kaio "Estática"'), 'kaio-estatica');
  assert.equal(slugFor('!!!'), 'sem-nome');
});

test('prompt do NPC usa a descrição em inglês e o estilo do mundo', () => {
  const p = npcPrompt({ portrait: 'old fisherman, grey beard', role: 'pescador' }, { art_style: 'foggy harbor', genre: 'fantasia' });
  assert.match(p, /old fisherman, grey beard/);
  assert.match(p, /foggy harbor/);
  assert.match(p, /realistic portrait/);
});

function fakeState(over = {}) {
  return {
    id: '11111111-2222-3333-4444-555555555555',
    world: { genre: 'fantasia', art_style: 'foggy' },
    player: { name: 'Arthur', avatar: 'pirata', className: 'Caçador' },
    npcs: [
      { name: 'Ana', met: true, portrait: 'woman' },
      { name: 'Bento', met: true, portrait: 'man' },
      { name: 'Oculto', met: false, portrait: 'ghost' },
    ],
    current: { speaker: 'Bento' },
    ...over,
  };
}

test('fila: jogador primeiro, depois quem fala, depois os outros (até os que ainda não apareceram)', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'retratos-'));
  const order = [];
  const client = { intervalMs: 0, generate: async ({ prompt }) => (order.push(prompt), JPEG) };
  const svc = createPortraitService({ dir, client, wait: async () => {} });
  const state = fakeState();
  await svc.ensure(state);
  await svc.drain();
  assert.equal(order.length, 4);
  assert.match(order[0], /eye patch/); // jogador (caricatura Pirata)
  assert.match(order[1], /\. man\./);  // Bento, que está falando
  assert.match(order[2], /woman/);     // Ana (já apareceu)
  assert.match(order[3], /ghost/);     // Oculto: pintado antes de aparecer
  const files = (await readdir(path.join(dir, state.id))).sort();
  assert.deepEqual(files, ['ana.jpg', 'bento.jpg', 'oculto.jpg', `${PLAYER_SLUG}.jpg`]);
  assert.deepEqual(await readFile(path.join(dir, state.id, 'ana.jpg')), JPEG);
  const st = await svc.status(state);
  assert.equal(st.pending, 0);
  assert.equal(st.ready['@player'], `/api/games/${state.id}/portraits/${PLAYER_SLUG}.jpg`);
  assert.equal(st.ready.Ana, `/api/games/${state.id}/portraits/ana.jpg`);
  assert.equal(st.ready.Oculto, undefined); // não aparece na tela antes de ser encontrado
  // pedir de novo não gera de novo
  await svc.ensure(state);
  await svc.drain();
  assert.equal(order.length, 4);
  await rm(dir, { recursive: true, force: true });
});

test('fila: espera o limite e tenta de novo; desiste depois de 3 falhas', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'retratos-'));
  const waits = [];
  let calls = 0;
  const client = {
    intervalMs: 5,
    generate: async () => {
      calls++;
      if (calls === 1) throw new RateLimitError(9000);
      throw new Error('servidor caiu');
    },
  };
  const svc = createPortraitService({ dir, client, wait: async (ms) => waits.push(ms) });
  const state = fakeState({ player: { name: 'A', avatar: 'pirata', className: null }, npcs: [{ name: 'Ana', met: true }], current: null });
  for (let i = 0; i < 5; i++) {
    await svc.ensure(state);
    await svc.drain();
  }
  assert.equal(waits[0], 9000);       // respeitou o Retry-After
  assert.equal(calls, 1 + 3);         // 1 limite + 3 falhas, depois para de tentar
  await rm(dir, { recursive: true, force: true });
});

test('retrato do jogador usa sexo e cores escolhidos', async () => {
  const { playerPrompt } = await import('../src/images/portraits.js');
  const p = playerPrompt({ avatar: 'forasteiro', className: 'Pistoleiro', appearance: { sex: 'mulher', eyes: 'azul', hair: 'loiro', skin: 'negra' } }, { genre: 'faroeste', art_style: 'dusty' });
  assert.match(p, /woman with dark brown skin, blond hair and blue eyes/);
  assert.match(p, /wide-brimmed hat/);
  assert.match(p, /Pistoleiro/);
});

test('fila: quem começa a falar passa na frente, mesmo já estando na fila', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'retratos-'));
  const order = [];
  let release;
  const gate = new Promise((r) => (release = r));
  const client = { intervalMs: 0, generate: async ({ prompt }) => (order.push(prompt), order.length === 1 && (await gate), JPEG) };
  const svc = createPortraitService({ dir, client, wait: async () => {} });
  const state = fakeState({
    player: { name: 'A', avatar: 'pirata', className: null },
    npcs: ['Um', 'Dois', 'Tres', 'Quatro'].map((n) => ({ name: n, met: false, portrait: n })),
    current: null,
  });
  await svc.ensure(state); // mundo criado: todos na fila, "Um" já sendo pintado
  state.current = { speaker: 'Quatro' };
  state.npcs[3].met = true;
  await svc.ensure(state); // Quatro começa a falar
  release();
  await svc.drain();
  assert.deepEqual(order.map((p) => p.match(/\. (\w+)\. Setting/)[1]), ['Um', 'Quatro', 'Dois', 'Tres']);
  const st = await svc.status(state);
  assert.equal(st.error, null);
  await rm(dir, { recursive: true, force: true });
});

test('erro aparece no status para a tela mostrar', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'retratos-'));
  const client = { intervalMs: 0, generate: async () => { throw new Error('Pollinations respondeu 500'); } };
  const svc = createPortraitService({ dir, client, wait: async () => {} });
  const state = fakeState();
  await svc.ensure(state);
  await svc.drain();
  assert.equal((await svc.status(state)).error, 'Pollinations respondeu 500');
  await rm(dir, { recursive: true, force: true });
});
