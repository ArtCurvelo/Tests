// Cliente do Pollinations (https://pollinations.ai) para gerar retratos.
// Sem chave: endpoint gratuito "clássico", 1 imagem a cada ~45 s, com marquinha no canto.
// Com chave (enter.pollinations.ai): sem limite por IP e sem marca. O endereço do modo com chave
// é configurável porque não deu para confirmar a documentação nova deste ambiente.

export class RateLimitError extends Error {
  constructor(retryAfterMs) {
    super(`limite do Pollinations, tentar de novo em ${Math.round(retryAfterMs / 1000)} s`);
    this.retryAfterMs = retryAfterMs;
  }
}

const CLASSIC_URL = 'https://image.pollinations.ai/prompt/';
const KEYED_URL = 'https://gen.pollinations.ai/image/';
const MAX_BYTES = 5 * 1024 * 1024;

export function createPollinationsClient({ key = '', url = '', fetchImpl = fetch, timeoutMs = 120_000 } = {}) {
  const base = url || (key ? KEYED_URL : CLASSIC_URL);

  return {
    name: `pollinations${key ? ' (com chave)' : ' (grátis)'}`,
    // Intervalo mínimo entre pedidos que a fila deve respeitar.
    intervalMs: key ? 3_000 : 46_000,

    async generate({ prompt, seed, width = 512, height = 768 }) {
      const params = new URLSearchParams({ width: String(width), height: String(height), seed: String(seed) });
      if (key) params.set('nologo', 'true');
      const headers = key ? { authorization: `Bearer ${key}` } : {};
      const res = await fetchImpl(`${base}${encodeURIComponent(prompt)}?${params}`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.status === 402 || res.status === 429) {
        const retry = Number(res.headers.get('retry-after'));
        throw new RateLimitError(Number.isFinite(retry) && retry > 0 ? retry * 1000 : 60_000);
      }
      if (!res.ok) throw new Error(`Pollinations respondeu ${res.status}`);
      const type = res.headers.get('content-type') ?? '';
      if (!type.startsWith('image/')) throw new Error(`Pollinations não devolveu imagem (${type || 'sem tipo'})`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0 || buf.length > MAX_BYTES) throw new Error('imagem vazia ou grande demais');
      return buf;
    },
  };
}
