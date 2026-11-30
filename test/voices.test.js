import { test } from 'node:test';
import assert from 'node:assert/strict';
import { voiceProfile, normalizeGender, normalizeVoiceHint } from '../src/engine/voices.js';
import { guessGender, voiceQuality, pickVoice, voicesForLanguage, splitForSpeech } from '../public/voicepick.js';

test('perfil de voz: mesmo personagem e partida = mesma voz; partida nova = voz nova', () => {
  const a = voiceProfile('salt1:Ana', { gender: 'f' });
  assert.deepEqual(a, voiceProfile('salt1:Ana', { gender: 'f' }));
  assert.notDeepEqual(a, voiceProfile('salt2:Ana', { gender: 'f' }));
  assert.equal(a.gender, 'f');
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

test('escolhe voz neural do gênero certo, sempre a mesma para o mesmo perfil', () => {
  const m = pickVoice(VOICES, { gender: 'm', variant: 5 }, 'pt-BR');
  assert.match(m.name, /Antonio Online/);
  for (let v = 0; v < 6; v++) {
    const f = pickVoice(VOICES, { gender: 'f', variant: v }, 'pt-BR');
    assert.match(f.name, /(Francisca|Thalita) Online/);
    assert.equal(f, pickVoice(VOICES, { gender: 'f', variant: v }, 'pt-BR'));
  }
  assert.equal(pickVoice(VOICES, { gender: 'f', variant: 0 }, 'fr'), null);
  // sem voz masculina no idioma: usa outra em vez de ficar mudo
  assert.ok(pickVoice(VOICES, { gender: 'm', variant: 0 }, 'es'));
});

test('divide texto longo em frases sem perder nada', () => {
  const t = 'Primeira frase. Segunda frase bem maior que a primeira! Terceira? '.repeat(6);
  const parts = splitForSpeech(t, 80);
  assert.equal(parts.join(''), t);
  assert.ok(parts.every((p) => p.length <= 80 || !p.slice(0, -1).match(/[.!?]/)));
  assert.deepEqual(splitForSpeech('Oi'), ['Oi']);
});
