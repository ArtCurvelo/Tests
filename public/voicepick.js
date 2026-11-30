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

// profile: { gender: 'm'|'f'|'x', variant }. Mesma entrada = mesma voz.
export function pickVoice(voices, profile, lang) {
  const pool = voicesForLanguage(voices, lang);
  if (!pool.length) return null;
  const best = Math.max(...pool.map(voiceQuality));
  const top = pool.filter((v) => voiceQuality(v) === best);
  const byGender = (list) => (profile.gender === 'x' ? list : list.filter((v) => guessGender(v) === profile.gender));
  // prefere: melhor qualidade + gênero certo; senão qualquer qualidade + gênero certo; senão qualquer uma
  const candidates = [byGender(top), byGender(pool), top].find((l) => l.length);
  const sorted = [...candidates].sort((a, b) => a.name.localeCompare(b.name));
  return sorted[(profile.variant ?? 0) % sorted.length];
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
