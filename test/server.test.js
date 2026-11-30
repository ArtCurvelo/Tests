import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { GameMaster } from '../src/game.js';
import { createStore } from '../src/store.js';
import { createMockProvider } from '../src/providers/mock.js';
import { createRng } from '../src/engine/rules.js';

let server, base, dir;

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'mestre-'));
  const gm = new GameMaster({ provider: createMockProvider({ seed: 11 }), rng: createRng(11) });
  server = createServer({ gm, store: createStore(dir), log: () => {} });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.close();
  await rm(dir, { recursive: true, force: true });
});

const post = (url, body) => fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) });

const HERO = { name: 'Arthur', avatar: 'barbudo' };

test('fluxo HTTP: criar personagem, escolher classe, jogar, recarregar do disco', async () => {
  const res = await post('/api/games', HERO);
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.phase, 'class');
  assert.equal(created.player.avatar, 'barbudo');

  const game = await (await post(`/api/games/${created.id}/class`, { choice: 0 })).json();
  assert.equal(game.phase, 'playing');
  assert.equal(game.turn, 1);
  assert.ok(game.current.options.length >= 2);

  const played = await (await post(`/api/games/${game.id}/act`, { choice: 0 })).json();
  assert.equal(played.turn, 2);

  const loaded = await (await fetch(`${base}/api/games/${game.id}`)).json();
  assert.equal(loaded.turn, 2);

  const journal = await (await fetch(`${base}/api/games/${game.id}/journal`)).json();
  assert.equal(journal.entries.length, 2);
  assert.equal(journal.entries[1].action.text, game.current.options[0].text);
  assert.equal((await post(`/api/games/${game.id}/journal`, {})).status, 405);
});

test('erros: partida inexistente, opção inválida, id malicioso', async () => {
  assert.equal((await fetch(`${base}/api/games/00000000-0000-0000-0000-000000000000`)).status, 404);
  assert.equal((await fetch(`${base}/api/games/..%2F..%2Fetc`)).status, 404);
  assert.equal((await post('/api/games', { name: '', avatar: 'barbudo' })).status, 400);
  assert.equal((await post('/api/games', { name: 'Ana', avatar: 'nada' })).status, 400);
  const game = await (await post('/api/games', HERO)).json();
  assert.equal((await post(`/api/games/${game.id}/act`, { choice: 0 })).status, 400);
  assert.equal((await post(`/api/games/${game.id}/class`, { choice: 42 })).status, 400);
  await post(`/api/games/${game.id}/class`, { choice: 0 });
  assert.equal((await post(`/api/games/${game.id}/act`, { choice: 42 })).status, 400);
});

test('serve a página e bloqueia arquivos fora de public/', async () => {
  const page = await fetch(base + '/');
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Mestre IA/);
  const sneaky = await fetch(base + '/..%2Fpackage.json');
  assert.notEqual(sneaky.status, 200);
});
