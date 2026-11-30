// Estado da partida. O servidor é a autoridade: a IA sugere, o código aplica com limites.
import { skillCheck, clamp } from './rules.js';
import { normalizeNpc } from './schema.js';

const MAX_NPCS = 12;
const HISTORY_SIZE = 6;
const CHRONICLE_SIZE = 40;

// Partida nasce na fase "class": o mundo existe, mas o jogador ainda escolhe quem será nele.
export function createGame(world, id, hero) {
  return {
    id,
    version: 2,
    phase: 'class',
    createdAt: new Date().toISOString(),
    world,
    player: {
      name: hero.name,
      avatar: hero.avatar,
      look: hero.look,
      className: null,
      concept: null,
      attributes: null,
      hp: 0,
      hp_max: 0,
      gold: 10,
      items: [],
    },
    npcs: world.npcs.map((n) => ({ ...n, met: false })),
    location: world.opening_location,
    chronicle: [],
    history: [],
    turn: 0,
    current: null,
    over: false,
    ending: null,
  };
}

export function chooseClass(state, cls) {
  if (state.phase !== 'class') throw new Error('a classe já foi escolhida');
  const p = state.player;
  p.className = cls.name;
  p.concept = `${cls.name}: ${cls.description}`;
  p.attributes = { ...cls.attributes };
  p.hp_max = cls.hp_max;
  p.hp = cls.hp_max;
  state.phase = 'playing';
  return state;
}

export function findNpc(state, name) {
  const key = name.toLowerCase();
  return state.npcs.find((n) => n.name.toLowerCase() === key) ?? null;
}

// Converte a escolha do jogador em uma ação, rolando dados se a opção pedir teste.
export function resolveAction(state, input, rng) {
  if (state.over) throw new Error('a partida já terminou');
  if (state.phase !== 'playing') throw new Error('escolha uma classe antes de jogar');
  if (input && Number.isInteger(input.choice)) {
    const option = state.current?.options?.[input.choice];
    if (!option) throw new Error('opção inválida');
    const check = option.check ? skillCheck(option.check, state.player.attributes, rng) : null;
    return { text: option.text, free: false, check };
  }
  const text = typeof input?.text === 'string' ? input.text.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  if (!text) throw new Error('ação vazia');
  return { text, free: true, check: null };
}

export function applyTurn(state, turn, action = null) {
  const p = state.player;
  const fx = turn.effects;

  p.hp = clamp(p.hp + fx.hp, 0, p.hp_max);
  p.gold = Math.max(0, p.gold + fx.gold);
  for (const item of fx.remove_items) {
    const idx = p.items.findIndex((i) => i.toLowerCase() === item.toLowerCase());
    if (idx !== -1) p.items.splice(idx, 1);
  }
  for (const item of fx.add_items) if (p.items.length < 12) p.items.push(item);

  for (const npc of turn.new_npcs) {
    if (!findNpc(state, npc.name) && state.npcs.length < MAX_NPCS) state.npcs.push({ ...npc, met: true });
  }
  if (turn.speaker !== 'Narrador') {
    let npc = findNpc(state, turn.speaker);
    if (!npc && state.npcs.length < MAX_NPCS) {
      npc = { ...normalizeNpc({ name: turn.speaker, role: 'desconhecido' }), met: true };
      state.npcs.push(npc);
    }
    if (npc) npc.met = true;
  }
  if (turn.location) state.location = turn.location;

  if (turn.memory) {
    state.chronicle.push(`T${state.turn + 1}: ${turn.memory}`);
    if (state.chronicle.length > CHRONICLE_SIZE) state.chronicle.shift();
  }
  state.history.push({
    action: action ? { text: action.text, check: action.check } : null,
    speaker: turn.speaker,
    narration: turn.narration,
    line: turn.line,
  });
  if (state.history.length > HISTORY_SIZE) state.history.shift();

  state.turn += 1;
  state.current = { ...turn, lastAction: action };

  if (p.hp <= 0) {
    state.over = true;
    state.ending = 'derrota';
  } else if (turn.game_over) {
    state.over = true;
    state.ending = 'fim';
  }
  return state;
}

// O que o navegador pode ver: sem segredos dos NPCs, só quem o jogador já conheceu.
export function publicView(state) {
  return {
    id: state.id,
    title: state.world.title,
    genre: state.world.genre,
    tone: state.world.tone,
    premise: state.world.premise,
    phase: state.phase,
    classes: state.phase === 'class' ? state.world.classes : undefined,
    location: state.location,
    turn: state.turn,
    over: state.over,
    ending: state.ending,
    player: {
      name: state.player.name,
      avatar: state.player.avatar,
      className: state.player.className,
      concept: state.player.concept,
      attributes: state.player.attributes,
      hp: state.player.hp,
      hp_max: state.player.hp_max,
      gold: state.player.gold,
      items: state.player.items,
    },
    npcs: state.npcs
      .filter((n) => n.met)
      .map(({ name, role, appearance, personality }) => ({ name, role, appearance, personality })),
    current: state.current && {
      narration: state.current.narration,
      speaker: state.current.speaker,
      mood: state.current.mood,
      line: state.current.line,
      options: state.current.options,
      lastAction: state.current.lastAction,
    },
    chronicle: state.chronicle.slice(-8),
  };
}
