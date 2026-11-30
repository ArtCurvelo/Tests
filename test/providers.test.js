import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGeminiProvider } from '../src/providers/gemini.js';
import { createOllamaProvider } from '../src/providers/ollama.js';
import { createProvider } from '../src/providers/index.js';
import { ProviderBusyError } from '../src/providers/errors.js';

// Sem rede: um fetch falso confere o pedido e devolve uma resposta no formato da API.
function fakeFetch(reply, calls) {
  return async (url, init) => {
    calls.push({ url, init, body: JSON.parse(init.body) });
    return { ok: true, status: 200, json: async () => reply, text: async () => '' };
  };
}

test('gemini: manda chave no cabeçalho, pede JSON e lê o texto', async () => {
  const calls = [];
  const p = createGeminiProvider({ apiKey: 'k', model: 'm', fetchImpl: fakeFetch({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }, calls) });
  assert.equal(await p.complete({ system: 'S', user: 'U' }), '{"a":1}');
  assert.match(calls[0].url, /models\/m:generateContent$/);
  assert.equal(calls[0].init.headers['x-goog-api-key'], 'k');
  assert.equal(calls[0].body.generationConfig.responseMimeType, 'application/json');
  assert.equal(calls[0].body.systemInstruction.parts[0].text, 'S');
});

test('gemini sem chave falha com mensagem clara', () => {
  assert.throws(() => createGeminiProvider({}), /GEMINI_API_KEY/);
});

test('ollama: chama /api/chat com format json', async () => {
  const calls = [];
  const p = createOllamaProvider({ url: 'http://h:1/', model: 'x', fetchImpl: fakeFetch({ message: { content: '{"b":2}' } }, calls) });
  assert.equal(await p.complete({ system: 'S', user: 'U' }), '{"b":2}');
  assert.equal(calls[0].url, 'http://h:1/api/chat');
  assert.equal(calls[0].body.format, 'json');
  assert.equal(calls[0].body.messages[0].role, 'system');
});

test('PROVIDER padrão é o mestre falso; desconhecido dá erro', () => {
  assert.equal(createProvider({}).name, 'mock');
  assert.throws(() => createProvider({ PROVIDER: 'xyz' }), /desconhecido/);
});

// Respostas em sequência: números viram status de erro, strings viram texto do Gemini.
function scripted(seq, calls) {
  return async (url, init) => {
    calls.push(url);
    const next = seq.shift();
    if (typeof next === 'number') return { ok: false, status: next, headers: { get: () => null }, text: async () => 'busy' };
    return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ candidates: [{ content: { parts: [{ text: next }] } }] }) };
  };
}

test('gemini: sobrecarregado (503) espera e tenta de novo até dar certo', async () => {
  const calls = [], waits = [];
  const p = createGeminiProvider({ apiKey: 'k', model: 'm', fetchImpl: scripted([503, 429, '{"ok":1}'], calls), wait: async (ms) => waits.push(ms) });
  assert.equal(await p.complete({ system: 'S', user: 'U' }), '{"ok":1}');
  assert.equal(calls.length, 3);
  assert.deepEqual(waits, [2000, 5000]);
});

test('gemini: continua ocupado → usa o modelo reserva', async () => {
  const calls = [];
  const p = createGeminiProvider({ apiKey: 'k', model: 'principal', fallbackModel: 'reserva', fetchImpl: scripted([503, 503, 503, 503, '{"ok":2}'], calls), wait: async () => {} });
  assert.equal(await p.complete({ system: 'S', user: 'U' }), '{"ok":2}');
  assert.match(calls.at(-1), /models\/reserva:generateContent/);
});

test('gemini: ocupado sem reserva → erro amigável (não "travou"); outros erros continuam erros', async () => {
  const p = createGeminiProvider({ apiKey: 'k', model: 'm', fetchImpl: scripted([503, 503, 503, 503], []), wait: async () => {} });
  await assert.rejects(p.complete({ system: 'S', user: 'U' }), (e) => e instanceof ProviderBusyError && /sobrecarregada/.test(e.message));
  const bad = createGeminiProvider({ apiKey: 'k', model: 'm', fetchImpl: scripted([400], []), wait: async () => {} });
  await assert.rejects(bad.complete({ system: 'S', user: 'U' }), /Gemini respondeu 400/);
});
