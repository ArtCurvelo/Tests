// Vozes por IA do próprio navegador (Web Speech API). Grátis e sem servidor.
// No Edge, as vozes "Natural" são neurais e soam bem realistas.
import { pickVoice, splitForSpeech } from './voicepick.js';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [];

export function voiceSupported() {
  return Boolean(synth);
}

export function loadVoices() {
  if (!synth) return Promise.resolve([]);
  voices = synth.getVoices();
  if (voices.length) return Promise.resolve(voices);
  return new Promise((resolve) => {
    const done = () => {
      voices = synth.getVoices();
      resolve(voices);
    };
    synth.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500); // alguns navegadores nunca disparam o evento
  });
}

export function listVoices(lang) {
  return voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang.split('-')[0].toLowerCase()));
}

export function voiceFor(profile, lang) {
  return pickVoice(voices, profile ?? { gender: 'x', variant: 0 }, lang);
}

export function stopSpeaking() {
  synth?.cancel();
}

// Fala um texto com o perfil de voz. onProgress(charIndex) acompanha a leitura
// (para o texto aparecer junto com a voz). Resolve quando termina ou é cancelado.
export function speak(text, profile, { lang, volume = 1, speed = 1, onProgress, signal } = {}) {
  return new Promise((resolve) => {
    const voice = synth && text.trim() ? voiceFor(profile, lang) : null;
    if (!voice) return resolve(false);
    const chunks = splitForSpeech(text);
    let offset = 0;
    let i = 0;
    let finished = false;
    const finish = (ok) => {
      if (finished) return;
      finished = true;
      resolve(ok);
    };
    signal?.addEventListener('abort', () => {
      synth.cancel();
      finish(false);
    });
    const next = () => {
      if (finished) return;
      if (i >= chunks.length) return finish(true);
      const chunk = chunks[i++];
      const u = new SpeechSynthesisUtterance(chunk);
      u.voice = voice;
      u.lang = voice.lang;
      u.pitch = Math.min(2, Math.max(0, profile?.pitch ?? 1));
      u.rate = Math.min(2, Math.max(0.5, (profile?.rate ?? 1) * speed));
      u.volume = volume;
      const base = offset;
      u.onboundary = (e) => onProgress?.(base + e.charIndex + (e.charLength || 0));
      u.onend = () => {
        offset += chunk.length;
        onProgress?.(offset);
        next();
      };
      u.onerror = () => {
        offset += chunk.length;
        next();
      };
      synth.speak(u);
    };
    next();
  });
}
