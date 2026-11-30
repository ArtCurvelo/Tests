// Vozes por IA do próprio navegador (Web Speech API). Grátis e sem servidor.
// No Edge, as vozes "Natural" são neurais e soam bem realistas.
import { pickVoice, splitForSpeech, finalPitch } from './voicepick.js';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [];
let loading = null; // só espera pelas vozes uma vez

export function voiceSupported() {
  return Boolean(synth);
}

export function loadVoices() {
  if (!synth) return Promise.resolve([]);
  voices = synth.getVoices();
  if (voices.length) return Promise.resolve(voices);
  if (loading) return loading;
  return (loading = new Promise((resolve) => {
    const done = () => {
      voices = synth.getVoices();
      resolve(voices);
    };
    synth.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500); // alguns navegadores nunca disparam o evento
  }));
}

export function listVoices(lang) {
  return voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(lang.split('-')[0].toLowerCase()));
}

export function voiceFor(profile, lang) {
  return pickVoice(voices, profile ?? { gender: 'x', slot: 0 }, lang);
}

// O Chrome descarta uma fala que começa logo depois de um cancel(); por isso guardamos
// quando foi o último cancelamento e esperamos um pouco antes de falar de novo.
let lastCancel = 0;
const live = new Set(); // segura as falas na memória (o Chrome às vezes as perde antes do fim)

export function stopSpeaking() {
  if (!synth) return;
  if (synth.speaking || synth.pending) {
    synth.cancel();
    lastCancel = Date.now();
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Fala um texto com o perfil de voz. onProgress(charIndex) acompanha a leitura
// (para o texto aparecer junto com a voz). Resolve quando termina ou é cancelado.
export async function speak(text, profile, opts = {}) {
  const wait = 250 - (Date.now() - lastCancel);
  if (wait > 0) await sleep(wait);
  if (opts.signal?.aborted) return false;
  synth?.resume?.(); // o Chrome às vezes fica "pausado" sozinho
  return speakNow(text, profile, opts);
}

function speakNow(text, profile, { lang, volume = 1, speed = 1, onProgress, signal } = {}) {
  return new Promise((resolve) => {
    const picked = synth && text.trim() ? voiceFor(profile, lang) : null;
    if (!picked) return resolve(false);
    const { voice, pitchFactor } = picked;
    const chunks = splitForSpeech(text);
    const attempts = chunks.map(() => 0);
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
      lastCancel = Date.now();
      finish(false);
    });
    const next = () => {
      if (finished) return;
      if (i >= chunks.length) return finish(true);
      const chunk = chunks[i++];
      const u = new SpeechSynthesisUtterance(chunk);
      u.voice = voice;
      u.lang = voice.lang;
      u.pitch = finalPitch(profile?.pitch ?? 1, pitchFactor);
      u.rate = Math.min(2, Math.max(0.5, (profile?.rate ?? 1) * speed));
      u.volume = volume;
      const base = offset;
      u.onboundary = (e) => onProgress?.(base + e.charIndex + (e.charLength || 0));
      u.onend = () => {
        live.delete(u);
        offset += chunk.length;
        onProgress?.(offset);
        next();
      };
      u.onerror = (e) => {
        live.delete(u);
        // fala derrubada pelo navegador (não por nós): tenta essa frase de novo uma vez
        const idx = i - 1;
        if (!finished && attempts[idx]++ < 1 && /interrupted|canceled/.test(e?.error ?? '') && !signal?.aborted) {
          i = idx;
          return setTimeout(next, 250);
        }
        offset += chunk.length;
        next();
      };
      live.add(u);
      synth.speak(u);
    };
    next();
  });
}
