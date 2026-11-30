// Estado da partida. O servidor é a autoridade: a IA sugere, o código aplica com limites.
import { skillCheck, clamp } from './rules.js';
import { normalizeNpc } from './schema.js';
import { allocateVoice, inferGender } from './voices.js';

const MAX_NPCS = 12;
const HISTORY_SIZE = 6;
const CHRONICLE_SIZE = 40;
const JOURNAL_SIZE = 500;
const MAX_ITEMS = 12;
export const STATE_VERSION = 5;

const npcVoice = (state, npc) => allocateVoice(state, npc.name, npc.gender, npc.voiceHint);

// Partida nasce na fase "class": o mundo existe, mas o jogador ainda escolhe quem será nele.
export function createGame(world, id, hero, voiceSalt = id) {
  const state = {
    id,
    version: STATE_VERSION,
    phase: 'class',
    language: hero.language ?? 'pt-BR',
    voiceSalt,
    narratorVoice: null,
    createdAt: new Date().toISOString(),
    world,
    player: {
      name: hero.name,
      avatar: hero.avatar,
      appearance: hero.appearance,
      voice: null,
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
    journal: [],
    turn: 0,
    current: null,
    over: false,
    ending: null,
  };
  // ordem: narradora, jogador, NPCs — cada um com uma voz diferente
  state.narratorVoice = allocateVoice(state, 'narrador', voiceSalt.charCodeAt(0) % 2 ? 'f' : 'm');
  const sex = hero.appearance?.sex;
  state.player.voice = allocateVoice(state, 'jogador', sex === 'mulher' ? 'f' : sex === 'homem' ? 'm' : 'x');
  for (const n of state.npcs) n.voice = npcVoice(state, n);
  return state;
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
  const lost = [];
  for (const name of fx.remove_items) {
    const idx = p.items.findIndex((i) => i.name.toLowerCase() === name.toLowerCase());
    if (idx !== -1) lost.push(...p.items.splice(idx, 1).map((i) => i.name));
  }
  const gained = [];
  for (const item of fx.add_items) {
    if (p.items.length >= MAX_ITEMS) break;
    p.items.push({ ...item, turn: state.turn + 1 });
    gained.push(item.name);
  }

  for (const npc of turn.new_npcs) {
    if (!findNpc(state, npc.name) && state.npcs.length < MAX_NPCS) state.npcs.push({ ...npc, met: true, voice: npcVoice(state, npc) });
  }
  if (turn.speaker !== 'Narrador') {
    let npc = findNpc(state, turn.speaker);
    if (!npc && state.npcs.length < MAX_NPCS) {
      npc = { ...normalizeNpc({ name: turn.speaker, role: 'desconhecido' }), met: true };
      npc.voice = npcVoice(state, npc);
      state.npcs.push(npc);
    }
    if (npc) {
      npc.met = true;
      npc.lastSeenTurn = state.turn + 1;
      if (turn.line) npc.lastLine = turn.line;
    }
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

  // Diário: registro completo para o jogador reler a história.
  state.journal.push({
    turn: state.turn + 1,
    location: state.location,
    action: action ? { text: action.text, check: action.check } : null,
    speaker: turn.speaker,
    mood: turn.mood,
    narration: turn.narration,
    line: turn.line,
    changes: { hp: fx.hp, gold: fx.gold, gained, lost },
  });
  if (state.journal.length > JOURNAL_SIZE) state.journal.shift();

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
    language: state.language,
    narratorVoice: state.narratorVoice,
    classes: state.phase === 'class' ? state.world.classes : undefined,
    location: state.location,
    turn: state.turn,
    over: state.over,
    ending: state.ending,
    player: {
      name: state.player.name,
      avatar: state.player.avatar,
      appearance: state.player.appearance,
      voice: state.player.voice,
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
      .map(({ name, role, appearance, personality, lastSeenTurn, lastLine, voice }) => ({ name, role, appearance, personality, lastSeenTurn, lastLine, voice })),
    current: state.current && {
      narration: state.current.narration,
      speaker: state.current.speaker,
      mood: state.current.mood,
      line: state.current.line,
      options: state.current.options,
      lastAction: state.current.lastAction,
    },
    chronicle: state.chronicle.slice(-8),
    journalSize: state.journal.length,
  };
}

export function journalView(state) {
  return { id: state.id, entries: state.journal };
}

// Partidas salvas em versões antigas continuam abrindo.
export function migrateState(state) {
  if (!state || (state.version ?? 1) >= STATE_VERSION) return state;
  state.player.items = (state.player.items ?? []).map((i) => (typeof i === 'string' ? { name: i, description: '', turn: 0 } : i));
  state.journal ??= (state.history ?? []).map((h, i) => ({
    turn: i + 1, location: state.location, action: h.action, speaker: h.speaker, mood: 'neutro',
    narration: h.narration, line: h.line, changes: { hp: 0, gold: 0, gained: [], lost: [] },
  }));
  state.phase ??= 'playing';
  // v4: idioma e vozes
  state.language ??= 'pt-BR';
  state.voiceSalt ??= state.id;
  // v5: vozes distribuídas sem repetir; gênero deduzido quando faltava
  if ((state.version ?? 1) < 5) {
    state.voiceSlots = { m: 0, f: 0, x: 0 };
    state.narratorVoice = allocateVoice(state, 'narrador', state.narratorVoice?.gender ?? 'f');
    const sex = state.player.appearance?.sex;
    state.player.voice = allocateVoice(state, 'jogador', sex === 'mulher' ? 'f' : sex === 'homem' ? 'm' : state.player.voice?.gender ?? 'x');
    for (const n of state.npcs ?? []) {
      if (!n.gender || n.gender === 'x') n.gender = inferGender(n.name, `${n.role ?? ''} ${n.portrait ?? ''}`) ?? 'x';
      n.voice = npcVoice(state, { voiceHint: {}, ...n });
    }
  }
  state.version = STATE_VERSION;
  return state;
}
