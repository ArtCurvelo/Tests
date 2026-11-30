// A "tomada" de IA: o jogo não sabe qual IA está do outro lado.
import { createMockProvider } from './mock.js';
import { createGeminiProvider } from './gemini.js';
import { createOllamaProvider } from './ollama.js';

export function createProvider(env = process.env) {
  const kind = (env.PROVIDER || 'mock').toLowerCase();
  switch (kind) {
    case 'mock':
      return createMockProvider({ seed: env.MOCK_SEED ? Number(env.MOCK_SEED) : Date.now() });
    case 'gemini':
      return createGeminiProvider({ apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL || undefined, fallbackModel: env.GEMINI_FALLBACK_MODEL || '', log: console.log });
    case 'ollama':
      return createOllamaProvider({ url: env.OLLAMA_URL || undefined, model: env.OLLAMA_MODEL || undefined });
    default:
      throw new Error(`PROVIDER desconhecido: ${kind} (use mock, gemini ou ollama)`);
  }
}
