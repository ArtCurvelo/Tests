// Escolhe, entre as vozes instaladas no navegador, a voz de cada personagem.
// Lógica pura (sem DOM) para poder ser testada no Node.

const FEMALE = /\b(maria|francisca|thalita|leticia|letícia|brenda|elza|giovanna|leila|manuela|yara|vitoria|vitória|raquel|fernanda|luciana|camila|heloisa|heloísa|jenny|aria|ava|emma|michelle|zira|hazel|susan|samantha|karen|sonia|sónia|elvira|laura|helena|sabina|paloma|dalia|dália|sofia|ana|irene|lucia|lúcia|monica|mónica|paulina|ximena|larissa|clara|libby|sonia|natasha|catherine|moira|tessa|fiona|victoria|allison|joanna|kimberly|salli|ivy|kendra|nora|female|feminina|mulher)\b/i;
const MALE = /\b(daniel|antonio|antônio|fabio|fábio|humberto|julio|júlio|nicolau|valerio|valério|donato|ryan|guy|davis|tony|andrew|brian|christopher|eric|roger|steffan|mark|david|george|james|jorge|pablo|alvaro|álvaro|raul|raúl|dario|darío|alonso|thomas|liam|duarte|gerardo|tomas|tomás|alex|fred|ralph|aaron|arthur|oliver|male|masculino|homem)\b/i;

export function guessGender(voice) {
  const n = `${voice.name} ${voice.voiceURI ?? ''}`;
  if (/\bmale\b/i.test(n) && !/female/i.test(n)) return 'm';
  if (FEMALE.test(n)) return 'f';
  if (MALE.test(n)) return 'm';
  if (/google/i.test(n)) return 'f'; // vozes Google sem indicação costumam ser femininas
  return 'x';
}

// Vozes neurais ("Natural"/"Online" do Edge) soam muito melhor.
export function voiceQuality(voice) {
  const n = voice.name;
  if (/natural|neural|online/i.test(n)) return 3;
  if (/google/i.test(n)) return 2;
  return 1;
}

const norm = (l) => String(l ?? '').replace('_', '-').toLowerCase();

export function voicesForLanguage(voices, lang) {
  const want = norm(lang);
  const base = want.split('-')[0];
  const exact = voices.filter((v) => norm(v.lang) === want);
  if (exact.length) return exact;
  return voices.filter((v) => norm(v.lang).split('-')[0] === base);
}

function hash(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

// Tons usados quando as vozes instaladas acabam: o 2º personagem com a mesma voz fica mais grave, o 3º mais agudo…
export const PITCH_BANDS = [1, 0.74, 1.3, 0.6, 1.5];

// Ordem das vozes de um gênero nesta campanha: melhores primeiro, embaralhadas pelo shift.
export function voiceOrder(pool, shift = 0) {
  return [...pool].sort((a, b) => voiceQuality(b) - voiceQuality(a) || hash(`${shift}:${a.name}`) - hash(`${shift}:${b.name}`));
}

// profile: { gender, slot, shift }. Cada slot de um gênero recebe uma voz diferente;
// quando as vozes acabam, repete a voz com outro tom (pitchFactor). Mesma entrada = mesma saída.
export function pickVoice(voices, profile, lang) {
  const pool = voicesForLanguage(voices, lang);
  if (!pool.length) return null;
  const g = profile?.gender ?? 'x';
  let list = g === 'x' ? pool : pool.filter((v) => guessGender(v) === g);
  let genderFix = 1;
  if (!list.length) {
    // não há voz desse gênero no idioma: usa outra e ajusta o tom
    list = pool;
    genderFix = g === 'm' ? 0.78 : g === 'f' ? 1.2 : 1;
  }
  const ordered = voiceOrder(list, profile?.shift ?? 0);
  const slot = profile?.slot ?? profile?.variant ?? 0;
  const round = Math.floor(slot / ordered.length);
  return { voice: ordered[slot % ordered.length], pitchFactor: PITCH_BANDS[round % PITCH_BANDS.length] * genderFix };
}

// Tom final: o deslocamento da vaga manda; a dica da mestre (grave/aguda) só ajusta um pouco,
// para dois personagens com a mesma voz nunca soarem parecidos.
export function finalPitch(profilePitch = 1, pitchFactor = 1) {
  return Math.min(2, Math.max(0.1, pitchFactor * (1 + (profilePitch - 1) * 0.4)));
}

// Divide o texto em frases curtas (o Chrome corta falas longas no meio).
export function splitForSpeech(text, max = 180) {
  const parts = text.match(/[^.!?…]+[.!?…]*["”»']?\s*/g) ?? [text];
  const out = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length > max && cur) {
      out.push(cur);
      cur = '';
    }
    cur += p;
  }
  if (cur.trim()) out.push(cur);
  return out;
}
