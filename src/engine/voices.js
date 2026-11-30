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
  const g = String(raw ?? '').trim().toLowerCase();
  if (/^(f|fem|female|mulher|woman|feminino|femenino)/.test(g)) return 'f';
  if (/^(m|masc|male|homem|man|masculino)/.test(g)) return 'm';
  return 'x';
}

const F_TITLES = /^(a|dona|dna|sra|senhora|irmã|madre|mãe|madame|lady|dama|rainha|princesa|duquesa|condessa|baronesa|tia|vó|avó|doutora|dra|professora|capitã|general[a]?|xerifa|sóror|lady|mrs|ms|miss|queen|sister|mother|la|doña|señora|reina)\b/i;
const M_TITLES = /^(o|seu|sr|senhor|irmão|frei|padre|pai|mestre|lorde|lord|rei|príncipe|duque|conde|barão|tio|vô|avô|doutor|dr|professor|capitão|general|xerife|sir|mr|king|brother|father|el|don|señor|rey)\b/i;
const F_ROLE = /\b(prefeita|rainha|curandeira|ferreira|mercadora|guerreira|sacerdotisa|bruxa|feiticeira|princesa|condessa|duquesa|viúva|freira|mãe|filha|irmã|esposa|garota|menina|mulher|senhora|dona|caçadora|ladra|espiã|médica|cientista-chefe|mecânica|pirata-capitã|capitã|taberneira|estalajadeira|cozinheira|costureira|professora|guardiã|líder rebelde|vendedora|camponesa|pescadora|aprendiz feminina|investigadora|hacker|detetive feminina|atriz|cantora|dançarina|enfermeira|bibliotecária|herdeira|nobre exilada)\b/i;
const M_ROLE = /\b(prefeito|rei|curandeiro|ferreiro|mercador|guerreiro|sacerdote|bruxo|feiticeiro|príncipe|conde|duque|viúvo|frade|monge|padre|pai|filho|irmão|marido|garoto|menino|homem|senhor|caçador|ladrão|espião|médico|mecânico|capitão|taberneiro|estalajadeiro|cozinheiro|alfaiate|professor|guardião|vendedor|camponês|pescador|investigador|detetive|ator|cantor|dançarino|enfermeiro|bibliotecário|herdeiro|pregador|profeta|xerife|cavaleiro|soldado|mordomo|barão|lorde|mayor|king|priest|father|brother|man|boy)\b/i;

// Quando a IA não diz o gênero, deduz pelo título, pela profissão ou pelo primeiro nome.
export function inferGender(name = '', role = '') {
  const n = name.trim();
  if (F_TITLES.test(n)) return 'f';
  if (M_TITLES.test(n)) return 'm';
  if (F_ROLE.test(role)) return 'f';
  if (M_ROLE.test(role)) return 'm';
  const first = n.split(/[\s,]+/)[0].toLowerCase().replace(/[^a-zà-ú]/g, '');
  if (/(a|ah|ane|ine|elle|ette|y|ie|isse)$/.test(first) && !/^(luca|nikita|joshua|elias|tobias|jonas|lucas|matias)$/.test(first)) return 'f';
  if (/(o|os|or|er|el|im|on|us|ius|ard|ert|an|en|ik|ok|uk)$/.test(first)) return 'm';
  return null;
}

// Aceita {pitch, pace} ou um texto livre ("grave e lenta", "high and fast").
export function normalizeVoiceHint(raw) {
  const t = typeof raw === 'string' ? raw.toLowerCase() : `${raw?.pitch ?? ''} ${raw?.pace ?? ''}`.toLowerCase();
  const pitch = /grav|deep|low|rouc/.test(t) ? 'grave' : /agud|high|fin|squeak/.test(t) ? 'aguda' : 'media';
  const pace = /lent|slow|calm/.test(t) ? 'lenta' : /rápid|rapid|fast|quick|apressad/.test(t) ? 'rapida' : 'normal';
  return { pitch, pace };
}

// slot: ordem do personagem entre os do mesmo gênero nesta campanha (0, 1, 2…).
// O navegador dá a cada slot uma voz instalada diferente; quando as vozes acabam,
// repete a voz com outro tom. shift embaralha a distribuição a cada campanha.
export function voiceProfile(seedText, { gender = 'x', pitch = 'media', pace = 'normal' } = {}, slot = 0, shift = 0) {
  const h = hash(seedText);
  const jitter = (n, span) => ((n % 1000) / 1000 - 0.5) * span;
  return {
    gender,
    pitch: Math.round(((PITCH[pitch] ?? 1) + jitter(h, 0.08)) * 100) / 100,
    rate: Math.round(((PACE[pace] ?? 1) + jitter(h >>> 10, 0.08)) * 100) / 100,
    slot,
    shift,
  };
}

// Dá a próxima voz livre do gênero nesta campanha (narradora, jogador e NPCs nunca repetem).
export function allocateVoice(state, key, gender, hint = {}) {
  state.voiceSlots ??= { m: 0, f: 0, x: 0 };
  const g = gender === 'm' || gender === 'f' ? gender : 'x';
  const slot = state.voiceSlots[g]++;
  return voiceProfile(`${state.voiceSalt}:${key}`, { gender: g, ...hint }, slot, hash(`${state.voiceSalt}:${g}`) % 997);
}
