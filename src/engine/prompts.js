// Textos enviados para a IA mestre. Mantidos aqui para poder ajustar a "personalidade" da mestre.
import { ATTRIBUTES } from './rules.js';
import { findLanguage } from '../../public/options.js';

// A mestre escreve no idioma escolhido nas configurações.
export function gmSystem(language = 'pt-BR') {
  const lang = findLanguage(language)?.prompt ?? 'português do Brasil';
  return GM_SYSTEM.replace('{IDIOMA}', lang);
}

export const GM_SYSTEM = `Você é a Mestre, uma narradora de RPG de mesa.
IDIOMA: escreva TODO o texto do jogo (narração, falas, opções, nomes de classes, itens, crônica) em {IDIOMA}. Só os campos marcados "in ENGLISH" ficam em inglês.
As chaves do JSON e os valores técnicos (attribute, mood) continuam exatamente como no formato pedido.
Princípios:
- Cada mundo é original. Não copie obras existentes (nomes, personagens, lugares).
- NPCs são pessoas com vontade própria: têm objetivo, segredo e opinião sobre o jogador. Mantenha a personalidade de cada um.
- Respeite a crônica e a bíblia do mundo. Nunca contradiga fatos já estabelecidos.
- Números (vida, ouro, dados) são decididos pelo jogo. Quando houver resultado de teste, narre de acordo com ele: sucesso é sucesso, falha tem consequência.
- Frases curtas e vivas. Narração com no máximo 3 frases; fala com no máximo 3 frases.
- Ofereça de 2 a 4 opções concretas e diferentes entre si. Opções arriscadas levam "check" com um atributo (${ATTRIBUTES.join(', ')}) e uma dificuldade "dc" de 5 (fácil) a 20 (quase impossível).
- Responda SOMENTE com um objeto JSON válido, sem texto fora dele.`;

export const WORLD_SCHEMA = `{
  "title": "nome da história",
  "genre": "ex.: fantasia sombria, cyberpunk, faroeste espacial, horror rural...",
  "tone": "2 a 4 palavras",
  "premise": "3 a 4 frases: onde estamos e qual a situação",
  "central_conflict": "1 frase",
  "opening_location": "nome do primeiro lugar",
  "factions": [{"name": "...", "desire": "..."}],
  "classes": [{"name": "nome da classe neste mundo", "description": "1 frase: o que ela faz e por que importa aqui", "attributes": {"forca": 0, "agilidade": 0, "mente": 0, "carisma": 0}, "hp_max": 10}],
  "art_style": "in ENGLISH, for an image generator: visual style of this world (era, palette, lighting, mood)",
  "npcs": [{"name": "...", "role": "...", "personality": "...", "appearance": "...", "goal": "...", "secret": "...", "gender": "OBRIGATÓRIO: m (homem) ou f (mulher), coerente com o nome e o papel", "voice": "como a voz soa: grave, média ou aguda; lenta, normal ou rápida", "portrait": "in ENGLISH, for a portrait painter: age, gender, skin tone, hair, face, clothing, expression, one striking detail"}]
}`;

export const TURN_SCHEMA = `{
  "narration": "o que acontece (pode ser vazio se só houver fala)",
  "speaker": "Narrador ou o nome exato de um NPC",
  "mood": "uma palavra: calmo, irritado, assustado, alegre, desconfiado, triste, ameaçador...",
  "line": "fala do NPC em primeira pessoa (vazio se speaker for Narrador)",
  "options": [{"text": "o que o jogador pode fazer", "check": null}, {"text": "ação arriscada", "check": {"attribute": "agilidade", "dc": 12}}],
  "new_npcs": [{"name": "só se surgir alguém novo e importante", "role": "...", "personality": "...", "appearance": "...", "goal": "...", "secret": "...", "gender": "OBRIGATÓRIO: m ou f", "voice": "grave/média/aguda; lenta/normal/rápida", "portrait": "in ENGLISH: age, gender, skin tone, hair, face, clothing, expression"}],
  "effects": {"hp": 0, "gold": 0, "add_items": [{"name": "item ganho", "description": "1 frase: como é e para que serve"}], "remove_items": ["nome exato de item perdido ou usado"]},
  "location": "lugar atual",
  "memory": "1 frase resumindo o que aconteceu neste turno, para a crônica",
  "game_over": false
}`;

export const CLASS_SCHEMA = `{"name": "...", "description": "...", "attributes": {"forca": 0, "agilidade": 0, "mente": 0, "carisma": 0}, "hp_max": 10}`;

export function buildWorldPrompt(inspiration, hero) {
  return `Crie um mundo novo e original para uma partida curta de RPG.
${inspiration ? `Inspiração sorteada (use livremente): ${inspiration}.` : 'Escolha você o gênero, surpreenda.'}
O jogador se chama ${hero.name} (aparência: ${hero.look}). Ele ainda vai escolher sua classe, então NÃO defina o papel dele.
Regras: 3 a 5 NPCs marcantes; 4 classes que façam sentido NESTE mundo (nada genérico), bem diferentes entre si,
cada uma com atributos entre -1 e 3 somando no máximo 4, e hp_max entre 6 (frágil) e 14 (resistente).
Formato exato:
${WORLD_SCHEMA}`;
}

export function buildCustomClassPrompt(state, wish) {
  return `${worldBible(state)}

O jogador quer inventar a própria classe: "${wish}".
Transforme isso em uma classe que faça sentido neste mundo, com o nome no estilo do mundo.
Seja justo: atributos entre -1 e 3 somando no máximo 4; hp_max entre 6 e 14. Pontos fortes exigem fraquezas.
Formato exato:
${CLASS_SCHEMA}`;
}

export function buildOpeningPrompt(state) {
  return `${worldBible(state)}

Comece a história. Coloque o jogador em ${state.location} e faça um NPC interessante falar com ele logo no primeiro turno.
Formato exato:
${TURN_SCHEMA}`;
}

export function buildTurnPrompt(state, action) {
  const recent = state.history
    .map((h) => {
      const a = h.action ? `Jogador: ${h.action.text}${h.action.check ? ` [teste ${h.action.check.label}: ${h.action.check.success ? 'SUCESSO' : 'FALHA'}]` : ''}\n` : '';
      return `${a}${h.speaker}: ${[h.narration, h.line].filter(Boolean).join(' | ')}`;
    })
    .join('\n');

  let result = 'Sem teste de dados.';
  if (action.check) {
    const c = action.check;
    result = `Teste de ${c.label}: rolou ${c.roll} + ${c.bonus} = ${c.total} contra dificuldade ${c.dc} → ${c.success ? 'SUCESSO' : 'FALHA'}${c.critical ? ` (crítico: ${c.critical})` : ''}.`;
  }

  return `${worldBible(state)}

Últimos acontecimentos:
${recent || '(nenhum)'}

Ação do jogador${action.free ? ' (escrita livremente; trate como intenção, o mundo pode resistir)' : ''}: "${action.text}"
${result}

Continue a história a partir dessa ação.${state.turn >= 25 ? ' A história está longa: caminhe para um desfecho.' : ''}
Formato exato:
${TURN_SCHEMA}`;
}

function worldBible(state) {
  const w = state.world;
  const p = state.player;
  const who = p.concept ? `${p.name}, ${p.concept}` : `${p.name} (classe ainda não escolhida)`;
  const npcs = state.npcs
    .map((n) => `- ${n.name} (${n.role}): ${n.personality}. Quer: ${n.goal || '?'}. Segredo: ${n.secret || 'nenhum'}.${n.met ? ' [já conhece o jogador]' : ''}`)
    .join('\n');
  return `BÍBLIA DO MUNDO (só a Mestre sabe os segredos)
Título: ${w.title} | Gênero: ${w.genre} | Tom: ${w.tone}
Premissa: ${w.premise}
Conflito: ${w.central_conflict}
Facções: ${w.factions.map((f) => `${f.name} (quer ${f.desire})`).join('; ') || 'nenhuma'}
NPCs:
${npcs}

JOGADOR: ${who}. Aparência: ${p.look || 'comum'}. Vida ${p.hp}/${p.hp_max}, ouro ${p.gold}, itens: ${p.items.map((i) => i.name).join(', ') || 'nenhum'}.
Lugar atual: ${state.location}. Turno ${state.turn}.

CRÔNICA:
${state.chronicle.join('\n') || '(a história ainda não começou)'}`;
}
