// Google Gemini via REST (API generateContent). Precisa de GEMINI_API_KEY.
// Quando o Gemini está sobrecarregado (503) ou no limite (429), espera e tenta de novo;
// se ainda assim falhar e houver um modelo reserva (GEMINI_FALLBACK_MODEL), usa ele.
import { ProviderBusyError } from './errors.js';

const BUSY = new Set([429, 500, 502, 503, 504]);
const DELAYS_MS = [2000, 5000, 10000];

export function createGeminiProvider({
  apiKey,
  model = 'gemini-2.5-flash',
  fallbackModel = '',
  fetchImpl = fetch,
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  log = () => {},
} = {}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY não configurada (veja .env.example)');

  async function call(m, system, user) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 1.0 },
      }),
    });
    if (BUSY.has(res.status)) {
      const retry = Number(res.headers?.get?.('retry-after'));
      return { busy: true, status: res.status, retryMs: Number.isFinite(retry) && retry > 0 ? retry * 1000 : null };
    }
    if (!res.ok) throw new Error(`Gemini respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text) throw new Error('Gemini não devolveu texto');
    return { text };
  }

  async function withRetries(m, system, user) {
    let last;
    for (let attempt = 0; attempt <= DELAYS_MS.length; attempt++) {
      last = await call(m, system, user);
      if (!last.busy) return last;
      if (attempt < DELAYS_MS.length) {
        const ms = Math.min(last.retryMs ?? DELAYS_MS[attempt], 15000);
        log(`Gemini (${m}) ocupado (${last.status}), tentando de novo em ${Math.round(ms / 1000)} s…`);
        await wait(ms);
      }
    }
    return last;
  }

  return {
    name: `gemini:${model}${fallbackModel ? ` (reserva: ${fallbackModel})` : ''}`,
    async complete({ system, user }) {
      let r = await withRetries(model, system, user);
      if (r.busy && fallbackModel) {
        log(`Gemini (${model}) continua ocupado, usando o modelo reserva ${fallbackModel}`);
        r = await withRetries(fallbackModel, system, user);
      }
      if (r.busy) throw new ProviderBusyError(`Gemini respondeu ${r.status}`);
      return r.text;
    },
  };
}
