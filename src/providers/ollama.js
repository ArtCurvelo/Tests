// Modelo local via Ollama (https://ollama.com). Grátis, roda no seu PC.
export function createOllamaProvider({ url = 'http://localhost:11434', model = 'llama3.1', fetchImpl = fetch } = {}) {
  return {
    name: `ollama:${model}`,
    async complete({ system, user }) {
      const res = await fetchImpl(`${url.replace(/\/$/, '')}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          stream: false,
          format: 'json',
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      if (!res.ok) throw new Error(`Ollama respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const data = await res.json();
      return data?.message?.content ?? '';
    },
  };
}
