// Perfis de voz. O servidor só guarda números (gênero, tom, velocidade, variante);
// o navegador escolhe, entre as vozes instaladas, qual voz usar para cada perfil.
// A "salt" muda a cada partida: o mesmo NPC ganha uma voz nova em cada história.

function hash(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

const PITCH = { grave: 0.78, media: 1.0, aguda: 1.22 };
const PACE = { lenta: 0.88, normal: 1.0, rapida: 1.12 };

export function normalizeGender(raw) {
  const g = String(raw ?? '').toLowerCase();
  if (/^(f|fem|female|mulher|woman)/.test(g)) return 'f';
  if (/^(m|masc|male|homem|man)/.test(g)) return 'm';
  return 'x';
}

// Aceita {pitch, pace} ou um texto livre ("grave e lenta", "high and fast").
export function normalizeVoiceHint(raw) {
  const t = typeof raw === 'string' ? raw.toLowerCase() : `${raw?.pitch ?? ''} ${raw?.pace ?? ''}`.toLowerCase();
  const pitch = /grav|deep|low|rouc/.test(t) ? 'grave' : /agud|high|fin|squeak/.test(t) ? 'aguda' : 'media';
  const pace = /lent|slow|calm/.test(t) ? 'lenta' : /rápid|rapid|fast|quick|apressad/.test(t) ? 'rapida' : 'normal';
  return { pitch, pace };
}

export function voiceProfile(seedText, { gender = 'x', pitch = 'media', pace = 'normal' } = {}) {
  const h = hash(seedText);
  const jitter = (n, span) => ((n % 1000) / 1000 - 0.5) * span;
  return {
    gender,
    pitch: Math.round(((PITCH[pitch] ?? 1) + jitter(h, 0.16)) * 100) / 100,
    rate: Math.round(((PACE[pace] ?? 1) + jitter(h >>> 10, 0.1)) * 100) / 100,
    variant: (h >>> 4) % 997,
  };
}
