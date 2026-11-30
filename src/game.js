// Orquestra uma partida: monta o pedido, chama a IA, valida e aplica.
import { randomUUID } from 'node:crypto';
import { createRng } from './engine/rules.js';
import { extractJson, normalizeClass, normalizeTurn, normalizeWorld, SchemaError } from './engine/schema.js';
import { createGame, chooseClass, resolveAction, applyTurn } from './engine/state.js';
import { GM_SYSTEM, buildWorldPrompt, buildCustomClassPrompt, buildOpeningPrompt, buildTurnPrompt } from './engine/prompts.js';
import { findAvatar } from '../public/avatars.js';

export class InputError extends Error {}

// Valida o personagem que o jogador montou na tela de criação.
export function validateHero(input) {
  const name = typeof input?.name === 'string' ? input.name.replace(/[\u0000-\u001f<>{}"`]/g, '').replace(/\s+/g, ' ').trim() : '';
  if (name.length < 1 || name.length > 24) throw new InputError('o nome precisa ter de 1 a 24 letras');
  const avatar = findAvatar(input?.avatar);
  if (!avatar) throw new InputError('escolha uma das caricaturas');
  return { name, avatar: avatar.id, look: avatar.look };
}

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

  // Passo 1: a mestre cria o mundo e as classes possíveis para o personagem do jogador.
  async newGame(heroInput) {
    const hero = validateHero(heroInput);
    const inspiration = this.rng() < 0.8 ? INSPIRATIONS[Math.floor(this.rng() * INSPIRATIONS.length)] : null;
    const world = await this.ask({ kind: 'world', user: buildWorldPrompt(inspiration, hero), context: { inspiration, hero }, normalize: normalizeWorld });
    return createGame(world, randomUUID(), hero);
  }

  // Passo 2: o jogador escolhe uma classe da lista ou inventa a sua; aí a história começa.
  async pickClass(state, input) {
    if (state.phase !== 'class') throw new InputError('a classe já foi escolhida');
    let cls;
    if (Number.isInteger(input?.choice)) {
      cls = state.world.classes[input.choice];
      if (!cls) throw new InputError('classe inválida');
    } else {
      const wish = typeof input?.custom === 'string' ? input.custom.replace(/\s+/g, ' ').trim().slice(0, 120) : '';
      if (!wish) throw new InputError('descreva a classe que você quer');
      cls = await this.ask({
        kind: 'class',
        user: buildCustomClassPrompt(state, wish),
        context: { state, wish },
        normalize: (raw) => normalizeClass(raw) ?? (() => { throw new SchemaError('classe sem nome'); })(),
      });
    }
    chooseClass(state, cls);
    const turn = await this.ask({ kind: 'turn', user: buildOpeningPrompt(state), context: { state, action: null }, normalize: normalizeTurn });
    return applyTurn(state, turn, null);
  }

  async act(state, input) {
    const action = resolveAction(state, input, this.rng);
    const turn = await this.ask({ kind: 'turn', user: buildTurnPrompt(state, action), context: { state, action }, normalize: normalizeTurn });
    return applyTurn(state, turn, action);
  }
}
