import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameMaster, validateHero } from '../src/game.js';
import { createMockProvider } from '../src/providers/mock.js';
import { createRng } from '../src/engine/rules.js';
import { publicView } from '../src/engine/state.js';

const gm = (seed = 1) => new GameMaster({ provider: createMockProvider({ seed }), rng: createRng(seed) });
const HERO = { name: 'Arthur', avatar: 'pirata' };

// Cria o mundo e escolhe a primeira classe: deixa a partida pronta para jogar.
async function start(master) {
  const state = await master.newGame(HERO);
  return master.pickClass(state, { choice: 0 });
}

test('partida completa com o mestre falso: cria mundo e joga 15 turnos', async () => {
  const master = gm(3);
  const state = await start(master);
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
  const state = await start(master);
  state.current.options = [{ text: 'Pular o muro', check: { attribute: 'agilidade', dc: 10 } }, { text: 'Esperar', check: null }];
  await master.act(state, { choice: 0 });
  const check = state.current.lastAction.check;
  assert.equal(check.attribute, 'agilidade');
  assert.equal(check.total, check.roll + state.player.attributes.agilidade);
});

test('vida chegando a zero encerra a partida', async () => {
  const master = gm(2);
  const state = await start(master);
  state.player.hp = 1;
  master.provider = { name: 'fixo', complete: async () => JSON.stringify({ narration: 'Ai.', options: ['a', 'b'], effects: { hp: -5 } }) };
  await master.act(state, { choice: 0 });
  assert.equal(state.over, true);
  assert.equal(state.ending, 'derrota');
  await assert.rejects(master.act(state, { choice: 0 }), /já terminou/);
});

test('escolha inválida e ação vazia são recusadas', async () => {
  const master = gm(4);
  const state = await start(master);
  await assert.rejects(master.act(state, { choice: 99 }), /opção inválida/);
  await assert.rejects(master.act(state, { text: '   ' }), /ação vazia/);
});

test('se a IA responde formato errado, o jogo pede de novo explicando o erro', async () => {
  const master = gm(6);
  const state = await start(master);
  const prompts = [];
  const replies = ['não sei fazer JSON', JSON.stringify({ narration: 'Ok.', options: ['a', 'b'] })];
  master.provider = { name: 'teimoso', complete: async ({ user }) => (prompts.push(user), replies.shift()) };
  await master.act(state, { choice: 0 });
  assert.equal(prompts.length, 2);
  assert.match(prompts[1], /foi rejeitada/);
  assert.equal(state.current.narration, 'Ok.');
});

test('visão pública não vaza segredos nem NPCs desconhecidos', async () => {
  const state = await start(gm(8));
  const view = publicView(state);
  assert.ok(!JSON.stringify(view).includes('"secret"'));
  assert.ok(view.npcs.length <= state.npcs.filter((n) => n.met).length);
});

test('NPC citado como falante que não existe vira NPC conhecido', async () => {
  const master = gm(9);
  const state = await start(master);
  master.provider = { name: 'fixo', complete: async () => JSON.stringify({ speaker: 'Zé Novato', line: 'Oi!', options: ['a', 'b'] }) };
  await master.act(state, { choice: 0 });
  assert.ok(publicView(state).npcs.some((n) => n.name === 'Zé Novato'));
});

test('criação: mundo nasce esperando a classe, com o nome e a caricatura do jogador', async () => {
  const state = await gm(12).newGame({ name: '  Zé   da Silva ', avatar: 'androide' });
  assert.equal(state.phase, 'class');
  assert.equal(state.player.name, 'Zé da Silva');
  assert.equal(state.player.avatar, 'androide');
  assert.match(state.player.look, /visor/);
  assert.ok(state.world.classes.length >= 2);
  assert.equal(state.turn, 0);
  const view = publicView(state);
  assert.equal(view.classes.length, state.world.classes.length);
});

test('criação: nome vazio, nome gigante ou caricatura inexistente são recusados', () => {
  assert.throws(() => validateHero({ name: '', avatar: 'pirata' }), /nome/);
  assert.throws(() => validateHero({ name: 'x'.repeat(30), avatar: 'pirata' }), /nome/);
  assert.throws(() => validateHero({ name: 'Ana', avatar: 'dragao' }), /caricaturas/);
  assert.equal(validateHero({ name: '<b>Ana</b>', avatar: 'pirata' }).name, 'bAna/b');
});

test('classe da lista: atributos e vida vêm da classe e a história começa', async () => {
  const master = gm(13);
  const state = await master.newGame(HERO);
  const cls = state.world.classes[1];
  await master.pickClass(state, { choice: 1 });
  assert.equal(state.phase, 'playing');
  assert.equal(state.player.className, cls.name);
  assert.deepEqual(state.player.attributes, cls.attributes);
  assert.equal(state.player.hp, cls.hp_max);
  assert.equal(state.turn, 1);
  assert.equal(publicView(state).classes, undefined);
});

test('classe inventada: a IA cria, mas o código limita os atributos', async () => {
  const master = gm(14);
  const state = await master.newGame(HERO);
  master.provider = {
    name: 'generoso',
    complete: async ({ kind }) => kind === 'class'
      ? JSON.stringify({ name: 'Deus', description: 'pode tudo', attributes: { forca: 9, agilidade: 9, mente: 9, carisma: 9 }, hp_max: 500 })
      : JSON.stringify({ narration: 'Começa.', options: ['a', 'b'] }),
  };
  await master.pickClass(state, { custom: 'um deus todo poderoso' });
  const sum = Object.values(state.player.attributes).reduce((s, v) => s + v, 0);
  assert.ok(sum <= 4);
  assert.equal(state.player.hp_max, 14);
});

test('classe: não dá para jogar antes nem escolher duas vezes', async () => {
  const master = gm(15);
  const state = await master.newGame(HERO);
  await assert.rejects(master.act(state, { choice: 0 }), /escolha uma classe/);
  await assert.rejects(master.pickClass(state, { choice: 9 }), /classe inválida/);
  await assert.rejects(master.pickClass(state, { custom: '  ' }), /descreva/);
  await master.pickClass(state, { choice: 0 });
  await assert.rejects(master.pickClass(state, { choice: 0 }), /já foi escolhida/);
});

test('mestre falso também inventa classe a partir do texto', async () => {
  const master = gm(16);
  const state = await master.newGame(HERO);
  await master.pickClass(state, { custom: 'mago de feira' });
  assert.equal(state.player.className, 'Mago De Feira');
  assert.equal(state.player.attributes.mente, 3);
});

test('diário guarda cada turno com ação, dado e mudanças', async () => {
  const master = gm(21);
  const state = await start(master);
  state.current.options = [{ text: 'Pular', check: { attribute: 'agilidade', dc: 5 } }, { text: 'Ficar', check: null }];
  master.provider = {
    name: 'fixo',
    complete: async () => JSON.stringify({
      speaker: 'Ana', line: 'Pegue isto.', options: ['a', 'b'],
      effects: { gold: 7, hp: -1, add_items: [{ name: 'lanterna velha', description: 'Pisca quando há perigo.' }] },
    }),
  };
  await master.act(state, { choice: 0 });
  assert.equal(state.journal.length, 2);
  const e = state.journal[1];
  assert.equal(e.turn, 2);
  assert.equal(e.action.text, 'Pular');
  assert.equal(e.action.check.attribute, 'agilidade');
  assert.deepEqual(e.changes, { hp: -1, gold: 7, gained: ['lanterna velha'], lost: [] });
  assert.deepEqual(state.player.items.at(-1), { name: 'lanterna velha', description: 'Pisca quando há perigo.', turn: 2 });
  const ana = publicView(state).npcs.find((n) => n.name === 'Ana');
  assert.equal(ana.lastLine, 'Pegue isto.');
  assert.equal(ana.lastSeenTurn, 2);
});

test('itens perdidos saem da mochila pelo nome, sem diferenciar maiúsculas', async () => {
  const master = gm(22);
  const state = await start(master);
  state.player.items = [{ name: 'Chave de Ferro', description: '', turn: 1 }];
  master.provider = { name: 'fixo', complete: async () => JSON.stringify({ narration: 'A porta abre.', options: ['a', 'b'], effects: { remove_items: ['chave de ferro'] } }) };
  await master.act(state, { choice: 0 });
  assert.equal(state.player.items.length, 0);
  assert.deepEqual(state.journal.at(-1).changes.lost, ['Chave de Ferro']);
});

test('save antigo (itens como texto, sem diário) é migrado', async () => {
  const { migrateState, STATE_VERSION } = await import('../src/engine/state.js');
  const old = { version: 2, phase: 'playing', location: 'Vila', player: { items: ['mapa'] }, history: [{ action: null, speaker: 'Narrador', narration: 'Oi', line: '' }] };
  const s = migrateState(old);
  assert.equal(s.version, STATE_VERSION);
  assert.deepEqual(s.player.items, [{ name: 'mapa', description: '', turn: 0 }]);
  assert.equal(s.journal.length, 1);
});

test('criação: sexo, cores e idioma são validados e guardados', async () => {
  const state = await gm(31).newGame({ name: 'Lia', avatar: 'rebelde', appearance: { sex: 'mulher', eyes: 'verde', hair: 'ruivo', skin: 'clara' }, language: 'en' });
  assert.deepEqual(state.player.appearance, { sex: 'mulher', eyes: 'verde', hair: 'ruivo', skin: 'clara' });
  assert.equal(state.language, 'en');
  assert.equal(state.player.voice.gender, 'f');
  assert.match(state.player.look, /mulher.*ruivo.*verdes/);
  assert.throws(() => validateHero({ name: 'A', avatar: 'pirata', appearance: { sex: 'dragão' } }), /homem ou mulher/);
  assert.throws(() => validateHero({ name: 'A', avatar: 'pirata', appearance: { eyes: 'arco-íris' } }), /cor inválida/);
  assert.equal(validateHero({ name: 'A', avatar: 'pirata', language: 'klingon' }).language, 'pt-BR');
});

test('idioma escolhido vai para as instruções da mestre', async () => {
  const master = gm(32);
  const systems = [];
  const real = master.provider;
  master.provider = { name: 'espião', complete: async (args) => (systems.push(args.system), real.complete(args)) };
  const state = await master.newGame({ ...HERO, language: 'es' });
  await master.pickClass(state, { choice: 0 });
  assert.ok(systems.length >= 2);
  for (const s of systems) {
    assert.match(s, /em español/);
    assert.ok(!s.includes('{IDIOMA}'));
  }
});

test('vozes: narradora, jogador e NPCs nunca dividem a mesma vaga de voz; nova partida embaralha', async () => {
  const a = await start(gm(33));
  const b = await start(gm(33)); // mesmo mundo do mestre falso, partida diferente
  const view = publicView(a);
  assert.ok(view.player.voice && view.narratorVoice);
  const all = [a.narratorVoice, a.player.voice, ...a.npcs.map((n) => n.voice)];
  const keys = all.map((v) => `${v.gender}:${v.slot}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.notEqual(a.npcs[0].voice.shift, b.npcs[0].voice.shift);
});

test('prefeito sem gênero informado pela IA ganha voz masculina', async () => {
  const master = gm(34);
  const state = await start(master);
  master.provider = { name: 'fixo', complete: async () => JSON.stringify({ speaker: 'Bartolomeu Vasques', line: 'Bem-vindo à minha vila.', options: ['a', 'b'], new_npcs: [{ name: 'Bartolomeu Vasques', role: 'prefeito' }] }) };
  await master.act(state, { choice: 0 });
  const npc = state.npcs.find((n) => n.name === 'Bartolomeu Vasques');
  assert.equal(npc.gender, 'm');
  assert.equal(npc.voice.gender, 'm');
});

test('save da versão 3 ganha idioma e vozes', async () => {
  const { migrateState, STATE_VERSION } = await import('../src/engine/state.js');
  const old = { version: 3, id: 'x', phase: 'playing', location: 'Vila', player: { items: [] }, npcs: [{ name: 'Ana', met: true }], journal: [], history: [] };
  const s = migrateState(old);
  assert.equal(s.version, STATE_VERSION);
  assert.equal(s.language, 'pt-BR');
  assert.ok(s.narratorVoice && s.player.voice && s.npcs[0].voice);
});
