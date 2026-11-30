// A IA está sobrecarregada ou no limite de uso: problema passageiro, vale tentar de novo depois.
export class ProviderBusyError extends Error {
  constructor(detail) {
    super('a IA está sobrecarregada agora. Espere alguns segundos e tente de novo');
    this.detail = detail;
  }
}
