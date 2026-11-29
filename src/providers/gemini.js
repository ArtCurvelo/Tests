// Google Gemini via REST (API generateContent). Precisa de GEMINI_API_KEY.
export function createGeminiProvider({ apiKey, model = 'gemini-2.5-flash', fetchImpl = fetch } = {}) {
  if (!apiKey) throw new Error('GEMINI_API_KEY não configurada (veja .env.example)');
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  return {
    name: `gemini:${model}`,
    async complete({ system, user }) {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 1.0 },
        }),
      });
      if (!res.ok) throw new Error(`Gemini respondeu ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!text) throw new Error('Gemini não devolveu texto');
      return text;
    },
  };
}
