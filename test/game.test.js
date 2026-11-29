import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameMaster } from '../src/game.js';
import { createMockProvider } from '../src/providers/mock.js';
import { createRng } from '../src/engine/rules.js';
import { publicView } from '../src/engine/state.js';

const gm = (seed = 1) => new GameMaster({ provider: createMockProvider({ seed }), rng: createRng(seed) });

test('partida completa com o mestre falso: cria mundo e joga 15 turnos', async () => {
  const master = gm(3);
  const state = await master.newGame();
  assert.equal(state.turn, 1);
  assert.ok(state.world.npcs.length >= 1);
  for (let i = 0; i < 15 && !state.over; i++) {
    const input = i % 4 === 3 ? { text: 'Grito por socorro' } : { choice: i % state.current.options.length };
    await master.act(state, input);
    assert.ok(state.player.hp >= 0 && state.player.hp <= state.player.hp_max);
    assert.ok(state.player.gold >= 0);
  }
  assert.ok(state.chronicle.length > 0);
  assert.ok(state.history.length <= 6);
});

test('opção com teste rola dado no servidor e guarda o resultado', async () => {
  const master = gm(5);
  const state = await master.newGame();
  state.current.options = [{ text: 'Pular o muro', check: { attribute: 'agilidade', dc: 10 } }, { text: 'Esperar', check: null }];
  await master.act(state, { choice: 0 });
  const check = state.current.lastAction.check;
  assert.equal(check.attribute, 'agilidade');
  assert.equal(check.total, check.roll + state.player.attributes.agilidade);
});

test('vida chegando a zero encerra a partida', async () => {
  const master = gm(2);
  const state = await master.newGame();
  state.player.hp = 1;
  master.provider = { name: 'fixo', complete: async () => JSON.stringify({ narration: 'Ai.', options: ['a', 'b'], effects: { hp: -5 } }) };
  await master.act(state, { choice: 0 });
  assert.equal(state.over, true);
  assert.equal(state.ending, 'derrota');
  await assert.rejects(master.act(state, { choice: 0 }), /já terminou/);
});

test('escolha inválida e ação vazia são recusadas', async () => {
  const master = gm(4);
  const state = await master.newGame();
  await assert.rejects(master.act(state, { choice: 99 }), /opção inválida/);
  await assert.rejects(master.act(state, { text: '   ' }), /ação vazia/);
});

test('se a IA responde formato errado, o jogo pede de novo explicando o erro', async () => {
  const master = gm(6);
  const state = await master.newGame();
  const prompts = [];
  const replies = ['não sei fazer JSON', JSON.stringify({ narration: 'Ok.', options: ['a', 'b'] })];
  master.provider = { name: 'teimoso', complete: async ({ user }) => (prompts.push(user), replies.shift()) };
  await master.act(state, { choice: 0 });
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /foi rejeitada/);
  assert.equal(state.current.narration, 'Ok.');
});

test('visão pública não vaza segredos nem NPCs desconhecidos', async () => {
  const state = await gm(8).newGame();
  const view = publicView(state);
  assert.ok(!JSON.stringify(view).includes('"secret"'));
  assert.ok(view.npcs.length <= state.npcs.filter((n) => n.met).length);
});

test('NPC citado como falante que não existe vira NPC conhecido', async () => {
  const master = gm(9);
  const state = await master.newGame();
  master.provider = { name: 'fixo', complete: async () => JSON.stringify({ speaker: 'Zé Novato', line: 'Oi!', options: ['a', 'b'] }) };
  await master.act(state, { choice: 0 });
  assert.ok(publicView(state).npcs.some((n) => n.name === 'Zé Novato'));
});
