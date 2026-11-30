import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceProfile, normalizeGender, normalizeVoiceHint, inferGender, allocateVoice } from '../src/engine/voices.js';
import { guessGender, voiceQuality, pickVoice, voicesForLanguage, splitForSpeech, finalPitch } from '../public/voicepick.js';

test('distribuição: cada personagem do mesmo gênero ganha um slot diferente; a ordem embaralha por campanha', () => {
  const s1 = { voiceSalt: 'campanha-1' };
  const a = allocateVoice(s1, 'Ana', 'f');
  const b = allocateVoice(s1, 'Bia', 'f');
  const c = allocateVoice(s1, 'Caio', 'm');
  assert.deepEqual([a.slot, b.slot, c.slot], [0, 1, 0]);
  assert.equal(a.shift, b.shift);
  const s2 = { voiceSalt: 'campanha-2' };
  assert.notEqual(allocateVoice(s2, 'Ana', 'f').shift, a.shift);
});

test('gênero deduzido quando a IA não informa', () => {
  assert.equal(inferGender('Bartolomeu Vasques', 'prefeito da vila'), 'm');
  assert.equal(inferGender('Maré', 'prefeita'), 'f');
  assert.equal(inferGender('Dona Celeste', ''), 'f');
  assert.equal(inferGender('Padre Kovács', ''), 'm');
  assert.equal(inferGender('Irmã Velka', 'curandeira'), 'f');
  assert.equal(inferGender('Joana', ''), 'f');
  assert.equal(inferGender('Tobiah Ferrugem', 'ferreiro endividado'), 'm');
  assert.equal(inferGender('Xyz', ''), null);
});

test('perfil de voz: grave é mais grave que aguda, lenta mais lenta que rápida', () => {
  for (let i = 0; i < 50; i++) {
    const grave = voiceProfile(`s${i}`, { pitch: 'grave', pace: 'lenta' });
    const aguda = voiceProfile(`s${i}`, { pitch: 'aguda', pace: 'rapida' });
    assert.ok(grave.pitch < aguda.pitch);
    assert.ok(grave.rate < aguda.rate);
    assert.ok(grave.pitch > 0.6 && aguda.pitch < 1.4);
  }
});

test('gênero e dica de voz vindos da IA em vários formatos', () => {
  assert.equal(normalizeGender('Feminino'), 'f');
  assert.equal(normalizeGender('male'), 'm');
  assert.equal(normalizeGender('robô'), 'x');
  assert.deepEqual(normalizeVoiceHint('grave e lenta'), { pitch: 'grave', pace: 'lenta' });
  assert.deepEqual(normalizeVoiceHint('high and fast'), { pitch: 'aguda', pace: 'rapida' });
  assert.deepEqual(normalizeVoiceHint({ pitch: 'aguda' }), { pitch: 'aguda', pace: 'normal' });
  assert.deepEqual(normalizeVoiceHint(undefined), { pitch: 'media', pace: 'normal' });
});

// Vozes como as do Edge e do Chrome no Windows
const VOICES = [
  { name: 'Microsoft Maria - Portuguese (Brazil)', lang: 'pt-BR' },
  { name: 'Microsoft Daniel - Portuguese (Brazil)', lang: 'pt-BR' },
  { name: 'Microsoft Francisca Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR' },
  { name: 'Microsoft Antonio Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR' },
  { name: 'Microsoft Thalita Online (Natural) - Portuguese (Brazil)', lang: 'pt-BR' },
  { name: 'Microsoft Duarte Online (Natural) - Portuguese (Portugal)', lang: 'pt-PT' },
  { name: 'Google português do Brasil', lang: 'pt-BR' },
  { name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Jenny Online (Natural) - English (United States)', lang: 'en-US' },
  { name: 'Google español', lang: 'es-ES' },
];

test('adivinha o gênero e a qualidade da voz pelo nome', () => {
  assert.equal(guessGender(VOICES[0]), 'f');
  assert.equal(guessGender(VOICES[1]), 'm');
  assert.equal(guessGender(VOICES[3]), 'm');
  assert.equal(guessGender({ name: 'Google UK English Male' }), 'm');
  assert.equal(voiceQuality(VOICES[2]), 3);
  assert.equal(voiceQuality(VOICES[6]), 2);
  assert.equal(voiceQuality(VOICES[0]), 1);
});

test('idioma: prefere a região exata (pt-BR, não pt-PT)', () => {
  assert.ok(voicesForLanguage(VOICES, 'pt-BR').every((v) => v.lang === 'pt-BR'));
  assert.equal(voicesForLanguage(VOICES, 'en').length, 2);
  assert.equal(voicesForLanguage(VOICES, 'fr').length, 0);
});

test('vozes únicas: cada slot tem voz diferente; neurais primeiro; depois repete com outro tom', () => {
  const combos = new Set();
  const fem = [];
  for (let slot = 0; slot < 8; slot++) {
    const { voice, pitchFactor } = pickVoice(VOICES, { gender: 'f', slot, shift: 7 }, 'pt-BR');
    assert.equal(voice.lang, 'pt-BR');
    combos.add(`${voice.name}|${pitchFactor}`);
    fem.push(voice.name);
  }
  assert.equal(combos.size, 8, 'nenhum personagem repete voz + tom');
  assert.match(fem[0], /Online/); // os primeiros pegam as vozes neurais
  assert.match(fem[1], /Online/);
  assert.deepEqual(pickVoice(VOICES, { gender: 'f', slot: 2, shift: 7 }, 'pt-BR'), pickVoice(VOICES, { gender: 'f', slot: 2, shift: 7 }, 'pt-BR'));
  // homem nunca recebe voz de mulher quando existe voz masculina
  for (let slot = 0; slot < 5; slot++) assert.match(pickVoice(VOICES, { gender: 'm', slot, shift: 3 }, 'pt-BR').voice.name, /Antonio|Daniel/);
  assert.equal(pickVoice(VOICES, { gender: 'f', slot: 0 }, 'fr'), null);
  // sem voz masculina no idioma: usa outra, mais grave, em vez de ficar mudo
  const es = pickVoice(VOICES, { gender: 'm', slot: 0 }, 'es');
  assert.ok(es.voice && es.pitchFactor < 1);
});

test('divide texto longo em frases sem perder nada', () => {
  const t = 'Primeira frase. Segunda frase bem maior que a primeira! Terceira? '.repeat(6);
  const parts = splitForSpeech(t, 80);
  assert.equal(parts.join(''), t);
  assert.ok(parts.every((p) => p.length <= 80 || !p.slice(0, -1).match(/[.!?]/)));
  assert.deepEqual(splitForSpeech('Oi'), ['Oi']);
});

test('mesma voz reaproveitada soa bem diferente, mesmo com dicas opostas da mestre', () => {
  // vaga 0 com voz "aguda" vs vaga que repete a voz (fator 0.74) também "aguda"
  const a = finalPitch(1.22, 1);
  const b = finalPitch(1.22, 0.74);
  assert.ok(a - b > 0.25, `${a} vs ${b}`);
  // pior caso: a primeira é grave e a reaproveitada é aguda com fator agudo
  assert.ok(Math.abs(finalPitch(0.78, 1) - finalPitch(1.22, 1.3)) > 0.25);
});
