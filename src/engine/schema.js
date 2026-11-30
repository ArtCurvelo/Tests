// Valida e normaliza o que a IA devolve. A IA erra formato; o jogo não pode quebrar por isso.
import { ATTRIBUTES, EFFECT_LIMITS, clamp } from './rules.js';
import { normalizeGender, normalizeVoiceHint, inferGender } from './voices.js';

export class SchemaError extends Error {}

function str(value, max, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const s = value.replace(/\s+/g, ' ').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function int(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : fallback;
}

function list(value) {
  return Array.isArray(value) ? value : [];
}

// Extrai o primeiro objeto JSON de um texto (modelos às vezes embrulham em ```json).
export function extractJson(text) {
  if (typeof text !== 'string') throw new SchemaError('resposta vazia');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new SchemaError('nenhum JSON encontrado');
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch (err) {
    throw new SchemaError(`JSON inválido: ${err.message}`);
  }
}

// Gênero da IA; se faltar, deduz pelo nome e papel; androides/criaturas podem ficar neutros.
function genderOf(raw, name) {
  const g = normalizeGender(raw.gender);
  if (g !== 'x') return g;
  if (/\b(robô|robo|androide|android|máquina|ia|ai|criatura|espírito|entidade|drone)\b/i.test(`${raw.role ?? ''} ${raw.portrait ?? ''}`)) return 'x';
  return inferGender(name, `${raw.role ?? ''} ${raw.portrait ?? ''}`) ?? 'x';
}

export function normalizeNpc(raw) {
  const name = str(raw?.name, 40);
  if (!name) return null;
  return {
    name,
    role: str(raw.role, 60, 'desconhecido'),
    personality: str(raw.personality, 160),
    appearance: str(raw.appearance, 160),
    goal: str(raw.goal, 160),
    secret: str(raw.secret, 200),
    portrait: str(raw.portrait, 300),
    gender: genderOf(raw, name),
    voiceHint: normalizeVoiceHint(raw.voice),
  };
}

// Orçamento de atributos: cada um entre -1 e 3, soma no máximo 4 (ninguém nasce invencível).
export function normalizeAttributes(raw) {
  const attributes = {};
  for (const a of ATTRIBUTES) attributes[a] = clamp(int(raw?.[a], 0), -1, 3);
  let total = Object.values(attributes).reduce((s, v) => s + v, 0);
  for (const a of [...ATTRIBUTES].reverse()) {
    while (total > 4 && attributes[a] > -1) {
      attributes[a] -= 1;
      total -= 1;
    }
  }
  return attributes;
}

export function normalizeClass(raw) {
  const name = str(raw?.name, 40);
  if (!name) return null;
  return {
    name,
    description: str(raw.description, 200, 'sem descrição'),
    attributes: normalizeAttributes(raw.attributes),
    hp_max: clamp(int(raw.hp_max, 10), 6, 14),
  };
}

export function normalizeWorld(raw) {
  if (!raw || typeof raw !== 'object') throw new SchemaError('mundo não é objeto');
  const title = str(raw.title, 80);
  const premise = str(raw.premise, 600);
  if (!title || !premise) throw new SchemaError('mundo sem título ou premissa');

  const npcs = list(raw.npcs).map(normalizeNpc).filter(Boolean).slice(0, 6);
  if (npcs.length === 0) throw new SchemaError('mundo sem NPCs');

  const classes = list(raw.classes).map(normalizeClass).filter(Boolean).slice(0, 4);
  if (classes.length < 2) throw new SchemaError('mundo precisa de pelo menos 2 classes');

  return {
    title,
    genre: str(raw.genre, 40, 'fantasia'),
    tone: str(raw.tone, 80),
    premise,
    central_conflict: str(raw.central_conflict, 300),
    opening_location: str(raw.opening_location, 80, 'Lugar desconhecido'),
    art_style: str(raw.art_style, 200),
    factions: list(raw.factions)
      .map((f) => ({ name: str(f?.name, 60), desire: str(f?.desire, 160) }))
      .filter((f) => f.name)
      .slice(0, 4),
    classes,
    npcs,
  };
}

function normalizeCheck(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const attribute = typeof raw.attribute === 'string' ? raw.attribute.toLowerCase() : '';
  if (!ATTRIBUTES.includes(attribute)) return null;
  return { attribute, dc: clamp(int(raw.dc, 12), 5, 20) };
}

export function normalizeTurn(raw) {
  if (!raw || typeof raw !== 'object') throw new SchemaError('turno não é objeto');
  const narration = str(raw.narration, 1200);
  const line = str(raw.line, 600);
  if (!narration && !line) throw new SchemaError('turno sem narração nem fala');

  const gameOver = raw.game_over === true;
  const options = list(raw.options)
    .map((o) => (typeof o === 'string' ? { text: o } : o))
    .map((o) => ({ text: str(o?.text, 140), check: normalizeCheck(o?.check) }))
    .filter((o) => o.text)
    .slice(0, 4);
  if (!gameOver && options.length < 2) throw new SchemaError('turno precisa de pelo menos 2 opções');

  const e = raw.effects ?? {};
  const names = (v) => list(v).map((i) => str(typeof i === 'string' ? i : i?.name, 50)).filter(Boolean).slice(0, EFFECT_LIMITS.maxItemsPerTurn);
  // Itens ganhos podem vir como texto simples ou com descrição.
  const items = (v) => list(v)
    .map((i) => (typeof i === 'string' ? { name: i } : i))
    .map((i) => ({ name: str(i?.name, 50), description: str(i?.description, 160) }))
    .filter((i) => i.name)
    .slice(0, EFFECT_LIMITS.maxItemsPerTurn);

  return {
    narration,
    speaker: str(raw.speaker, 40, 'Narrador') || 'Narrador',
    mood: str(raw.mood, 30, 'neutro') || 'neutro',
    line,
    options,
    new_npcs: list(raw.new_npcs).map(normalizeNpc).filter(Boolean).slice(0, 2),
    effects: {
      hp: clamp(int(e.hp, 0), ...EFFECT_LIMITS.hp),
      gold: clamp(int(e.gold, 0), ...EFFECT_LIMITS.gold),
      add_items: items(e.add_items),
      remove_items: names(e.remove_items),
    },
    location: str(raw.location, 80),
    memory: str(raw.memory, 240),
    game_over: gameOver,
  };
}
