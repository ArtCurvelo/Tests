// Mestre falso: sem IA, grátis, determinístico com semente. Serve para testar o jogo todo.
import { createRng } from '../engine/rules.js';

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

const WORLDS = [
  {
    genre: 'fantasia sombria',
    tone: 'melancólico e tenso',
    places: ['Vila de Brumaseca', 'Ponte dos Enforcados', 'Mosteiro Afundado'],
    names: ['Irmã Velka', 'Tobiah Ferrugem', 'Oslan, o Cego', 'Dama Corvina', 'Pequeno Juno'],
    roles: ['curandeira', 'ferreiro endividado', 'profeta de rua', 'nobre exilada', 'menino mensageiro'],
    titles: ['A Névoa que Come Nomes', 'O Sino Sob o Lago', 'Cinzas de Brumaseca'],
    concept: 'mercenária que perdeu a memória do último ano',
  },
  {
    genre: 'cyberpunk',
    tone: 'neon, sujo e paranoico',
    places: ['Mercado Vertical 9', 'Clínica Clandestina Lótus', 'Torre Halcyon'],
    names: ['Dra. Nix', 'Kaio "Estática"', 'Mãe Ferro', 'Agente Sol', 'R0-Bento'],
    roles: ['médica de implantes', 'hacker adolescente', 'chefe do mercado', 'investigadora corporativa', 'robô de entregas com defeito'],
    titles: ['Chuva Sobre o Setor 9', 'Memória Alugada', 'O Último Backup'],
    concept: 'ex-segurança corporativo com um implante que não é seu',
  },
  {
    genre: 'faroeste espacial',
    tone: 'poeirento e esperançoso',
    places: ['Posto Avançado Kessel-Ré', 'Cânion das Antenas', 'Saloon Gravidade Zero'],
    names: ['Xerife Amaru', 'Lulu Parafuso', 'Padre Kovács', 'A Viúva de Órion', 'Teco'],
    roles: ['xerife cansada', 'mecânica falastrona', 'pregador suspeito', 'caçadora de recompensas', 'garoto alienígena'],
    titles: ['Ouro Sob Duas Luas', 'O Trem Que Não Para', 'Poeira de Estrela'],
    concept: 'piloto de cargueiro fugindo de uma dívida',
  },
];

const MOODS = ['desconfiado', 'calmo', 'irritado', 'assustado', 'alegre', 'ameaçador'];
const LINES = [
  'Você não deveria estar aqui. Mas já que está... preciso de um favor.',
  'Eu sei quem você é. A pergunta é: você sabe?',
  'Fale baixo. As paredes ouvem, e algumas respondem.',
  'Tenho uma proposta. Pague agora ou pague depois, com juros.',
  'Ninguém volta de lá inteiro. Ainda quer ir?',
];
const OPTIONS = [
  { text: 'Perguntar o que ela realmente quer', check: null },
  { text: 'Intimidar para arrancar a verdade', check: { attribute: 'forca', dc: 13 } },
  { text: 'Convencer com uma boa história', check: { attribute: 'carisma', dc: 12 } },
  { text: 'Examinar o lugar em silêncio', check: { attribute: 'mente', dc: 10 } },
  { text: 'Escapar antes que fique pior', check: { attribute: 'agilidade', dc: 11 } },
  { text: 'Oferecer ajuda sem pedir nada', check: null },
];

export function createMockProvider({ seed = 42 } = {}) {
  const rng = createRng(seed);

  function world() {
    const t = pick(rng, WORLDS);
    const npcs = t.names.slice(0, 4).map((name, i) => ({
      name,
      role: t.roles[i],
      personality: pick(rng, ['sarcástica', 'gentil mas cansada', 'ambiciosa', 'medrosa', 'leal até demais']),
      appearance: pick(rng, ['cicatriz no queixo', 'olhos de cores diferentes', 'roupas remendadas', 'sorriso fácil demais']),
      goal: pick(rng, ['pagar uma dívida antiga', 'fugir da cidade', 'vingar alguém', 'descobrir a verdade']),
      secret: pick(rng, ['trabalha para o inimigo', 'conhece o passado do jogador', 'está doente', 'roubou algo valioso']),
    }));
    return {
      title: pick(rng, t.titles),
      genre: t.genre,
      tone: t.tone,
      premise: `Em ${t.places[0]}, algo desapareceu e todos fingem que não. Você chegou sem saber por quê, e alguém já estava à sua espera.`,
      central_conflict: 'Quem apagou o que desapareceu, e por quê?',
      opening_location: t.places[0],
      factions: [{ name: 'Os Silenciosos', desire: 'que ninguém faça perguntas' }],
      player: { name: pick(rng, ['Rhea', 'Davi', 'Inês', 'Talo']), concept: t.concept, attributes: { forca: 1, agilidade: 1, mente: 1, carisma: 1 }, hp_max: 10 },
      npcs,
      _places: t.places,
    };
  }

  function turn(context) {
    const { state, action } = context;
    const npc = pick(rng, state.npcs);
    const opts = [...OPTIONS].sort(() => rng() - 0.5).slice(0, 3);
    let narration = `${npc.name} se aproxima, ${npc.appearance}.`;
    const effects = { hp: 0, gold: 0, add_items: [], remove_items: [] };
    if (action?.check) {
      if (action.check.success) {
        narration = `Deu certo: "${action.text}" funciona melhor do que o esperado. ${narration}`;
        effects.gold = 5;
      } else {
        narration = `Não deu certo: "${action.text}" sai pela culatra e você se machuca. ${narration}`;
        effects.hp = -2;
      }
    } else if (action) {
      narration = `Você decide: "${action.text}". ${narration}`;
    }
    if (rng() < 0.2) effects.add_items.push(pick(rng, ['chave enferrujada', 'mapa rasgado', 'chip sem rótulo', 'moeda estrangeira']));
    return {
      narration,
      speaker: npc.name,
      mood: pick(rng, MOODS),
      line: pick(rng, LINES),
      options: opts,
      new_npcs: [],
      effects,
      location: state.location,
      memory: action ? `Jogador tentou "${action.text}" e falou com ${npc.name}.` : `Jogador chegou e conheceu ${npc.name}.`,
      game_over: state.turn >= 30,
    };
  }

  return {
    name: 'mock',
    // Recebe o mesmo pedido que uma IA real, mais o contexto estruturado para poder improvisar.
    async complete({ kind, context }) {
      const obj = kind === 'world' ? world() : turn(context);
      return '```json\n' + JSON.stringify(obj) + '\n```';
    },
  };
}
