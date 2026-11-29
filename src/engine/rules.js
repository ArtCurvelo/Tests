// Regras de jogo puras. Tudo que envolve número é decidido aqui, nunca pela IA.

export const ATTRIBUTES = ['forca', 'agilidade', 'mente', 'carisma'];

export const ATTRIBUTE_LABELS = {
  forca: 'Força',
  agilidade: 'Agilidade',
  mente: 'Mente',
  carisma: 'Carisma',
};

// Gerador pseudoaleatório com semente (mulberry32), para testes reproduzíveis.
export function createRng(seed = Date.now()) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollDie(sides, rng) {
  return 1 + Math.floor(rng() * sides);
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Teste de atributo: d20 + atributo contra dificuldade.
// 20 natural sempre passa, 1 natural sempre falha.
export function skillCheck({ attribute, dc }, attributes, rng) {
  const bonus = attributes[attribute] ?? 0;
  const roll = rollDie(20, rng);
  const total = roll + bonus;
  let success = total >= dc;
  if (roll === 20) success = true;
  if (roll === 1) success = false;
  return {
    attribute,
    label: ATTRIBUTE_LABELS[attribute] ?? attribute,
    roll,
    bonus,
    total,
    dc,
    success,
    critical: roll === 20 ? 'sucesso' : roll === 1 ? 'falha' : null,
  };
}

// Limites do que a IA pode mexer em um único turno.
export const EFFECT_LIMITS = {
  hp: [-6, 4],
  gold: [-100, 100],
  maxItemsPerTurn: 3,
};
