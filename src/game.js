// Orquestra uma partida: monta o pedido, chama a IA, valida e aplica.
import { randomUUID } from 'node:crypto';
import { createRng } from './engine/rules.js';
import { extractJson, normalizeTurn, normalizeWorld, SchemaError } from './engine/schema.js';
import { createGame, resolveAction, applyTurn } from './engine/state.js';
import { GM_SYSTEM, buildWorldPrompt, buildOpeningPrompt, buildTurnPrompt } from './engine/prompts.js';

const INSPIRATIONS = [
  'fantasia sombria', 'cyberpunk', 'faroeste espacial', 'horror rural', 'pós-apocalipse tropical',
  'mistério vitoriano', 'piratas do céu', 'cidade submersa', 'mitologia brasileira reinventada',
  'colônia em planeta gelado', 'circo amaldiçoado', 'império de insetos', 'sonho lúcido coletivo',
];

export class GameMaster {
  constructor({ provider, rng = createRng(), maxAttempts = 2, log = () => {} }) {
    this.provider = provider;
    this.rng = rng;
    this.maxAttempts = maxAttempts;
    this.log = log;
  }

  // Pede à IA, e se o formato vier errado, pede de novo explicando o erro.
  async ask({ kind, user, context, normalize }) {
    let prompt = user;
    let lastError;
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      const raw = await this.provider.complete({ kind, system: GM_SYSTEM, user: prompt, context });
      try {
        return normalize(extractJson(raw));
      } catch (err) {
        if (!(err instanceof SchemaError)) throw err;
        lastError = err;
        this.log(`[${this.provider.name}] resposta inválida (tentativa ${attempt}): ${err.message}`);
        prompt = `${user}\n\nSua resposta anterior foi rejeitada: ${err.message}. Responda de novo, só o JSON no formato pedido.`;
      }
    }
    throw new Error(`a IA não respondeu no formato certo: ${lastError.message}`);
  }

  async newGame() {
    const inspiration = this.rng() < 0.8 ? INSPIRATIONS[Math.floor(this.rng() * INSPIRATIONS.length)] : null;
    const world = await this.ask({ kind: 'world', user: buildWorldPrompt(inspiration), context: { inspiration }, normalize: normalizeWorld });
    const state = createGame(world, randomUUID());
    const turn = await this.ask({ kind: 'turn', user: buildOpeningPrompt(state), context: { state, action: null }, normalize: normalizeTurn });
    return applyTurn(state, turn, null);
  }

  async act(state, input) {
    const action = resolveAction(state, input, this.rng);
    const turn = await this.ask({ kind: 'turn', user: buildTurnPrompt(state, action), context: { state, action }, normalize: normalizeTurn });
    return applyTurn(state, turn, action);
  }
}
