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
    classes: [
      ['Caçador de Névoa', 'rastreia o que a névoa leva', { forca: 1, agilidade: 2, mente: 1, carisma: 0 }, 10],
      ['Cantora de Sinos', 'acalma mortos e vivos com música', { forca: -1, agilidade: 1, mente: 2, carisma: 2 }, 8],
      ['Ferreiro de Juramentos', 'forja armas que cobram promessas', { forca: 3, agilidade: 0, mente: 1, carisma: 0 }, 13],
    ],
  },
  {
    genre: 'cyberpunk',
    tone: 'neon, sujo e paranoico',
    places: ['Mercado Vertical 9', 'Clínica Clandestina Lótus', 'Torre Halcyon'],
    names: ['Dra. Nix', 'Kaio "Estática"', 'Mãe Ferro', 'Agente Sol', 'R0-Bento'],
    roles: ['médica de implantes', 'hacker adolescente', 'chefe do mercado', 'investigadora corporativa', 'robô de entregas com defeito'],
    titles: ['Chuva Sobre o Setor 9', 'Memória Alugada', 'O Último Backup'],
    classes: [
      ['Fantasma de Rede', 'entra em qualquer sistema, mas não em brigas', { forca: -1, agilidade: 2, mente: 3, carisma: 0 }, 7],
      ['Segurança Cromado', 'metade músculo, metade metal', { forca: 3, agilidade: 1, mente: 0, carisma: 0 }, 13],
      ['Atravessador', 'compra, vende e convence', { forca: 0, agilidade: 1, mente: 1, carisma: 2 }, 9],
    ],
  },
  {
    genre: 'faroeste espacial',
    tone: 'poeirento e esperançoso',
    places: ['Posto Avançado Kessel-Ré', 'Cânion das Antenas', 'Saloon Gravidade Zero'],
    names: ['Xerife Amaru', 'Lulu Parafuso', 'Padre Kovács', 'A Viúva de Órion', 'Teco'],
    roles: ['xerife cansada', 'mecânica falastrona', 'pregador suspeito', 'caçadora de recompensas', 'garoto alienígena'],
    titles: ['Ouro Sob Duas Luas', 'O Trem Que Não Para', 'Poeira de Estrela'],
    classes: [
      ['Pistoleiro de Órbita', 'saca mais rápido que a gravidade', { forca: 1, agilidade: 3, mente: 0, carisma: 0 }, 10],
      ['Pregador das Antenas', 'escuta mensagens que ninguém mais ouve', { forca: 0, agilidade: 0, mente: 2, carisma: 2 }, 9],
      ['Mecânico de Cargueiro', 'conserta qualquer coisa com fita e fé', { forca: 2, agilidade: 1, mente: 1, carisma: 0 }, 11],
    ],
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

  function customClass(wish) {
    const w = wish.toLowerCase();
    const attributes = { forca: 1, agilidade: 1, mente: 1, carisma: 1 };
    if (/mago|bruxa|feiti|hacker|sábio|cientista/.test(w)) Object.assign(attributes, { forca: -1, mente: 3, carisma: 1, agilidade: 1 });
    else if (/guerreir|lutador|soldado|bárbaro/.test(w)) Object.assign(attributes, { forca: 3, mente: 0, carisma: 0, agilidade: 1 });
    else if (/ladr|assassin|ninja|espiã/.test(w)) Object.assign(attributes, { agilidade: 3, forca: 0, mente: 1, carisma: 0 });
    else if (/bardo|músic|diplomat|vendedor/.test(w)) Object.assign(attributes, { carisma: 3, forca: -1, mente: 1, agilidade: 1 });
    const name = wish.split(' ').slice(0, 3).map((p) => p[0].toUpperCase() + p.slice(1)).join(' ');
    return { name, description: `do jeito que você imaginou: ${wish}`, attributes, hp_max: 10 };
  }

  function world() {
    const t = pick(rng, WORLDS);
    const npcs = t.names.slice(0, 4).map((name, i) => ({
      name,
      role: t.roles[i],
      gender: /^(Irmã|Dama|Dra|Mãe|Agente Sol|Xerife|Lulu|A Viúva)/.test(name) ? 'f' : 'm',
      voice: pick(rng, ['grave e lenta', 'média e normal', 'aguda e rápida', 'grave e rápida', 'aguda e lenta']),
      personality: pick(rng, ['sarcástica', 'gentil mas cansada', 'ambiciosa', 'medrosa', 'leal até demais']),
      appearance: pick(rng, ['cicatriz no queixo', 'olhos de cores diferentes', 'roupas remendadas', 'sorriso fácil demais']),
      goal: pick(rng, ['pagar uma dívida antiga', 'fugir da cidade', 'vingar alguém', 'descobrir a verdade']),
      secret: pick(rng, ['trabalha para o inimigo', 'conhece o passado do jogador', 'está doente', 'roubou algo valioso']),
      portrait: pick(rng, [
        'weathered woman in her fifties, grey braided hair, deep-set eyes, patched wool cloak, wary half smile',
        'young man, dark curly hair, scar on the chin, soot-stained leather apron, nervous eyes',
        'elderly person with milky white eyes, long silver beard, hooded robe, calm unsettling smile',
        'tall woman in her thirties, sharp cheekbones, black feathered collar, cold confident gaze',
      ]),
    }));
    return {
      title: pick(rng, t.titles),
      genre: t.genre,
      tone: t.tone,
      premise: `Em ${t.places[0]}, algo desapareceu e todos fingem que não. Você chegou sem saber por quê, e alguém já estava à sua espera.`,
      central_conflict: 'Quem apagou o que desapareceu, e por quê?',
      opening_location: t.places[0],
      factions: [{ name: 'Os Silenciosos', desire: 'que ninguém faça perguntas' }],
      art_style: t.genre === 'cyberpunk' ? 'neon-lit rainy megacity, teal and magenta, gritty' : t.genre === 'faroeste espacial' ? 'dusty frontier outpost under two moons, warm orange light' : 'foggy medieval village, muted colors, candlelight',
      classes: t.classes.map(([name, description, attributes, hp_max]) => ({ name, description, attributes, hp_max })),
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
    if (rng() < 0.35) {
      effects.add_items.push(pick(rng, [
        { name: 'chave enferrujada', description: 'Abre alguma porta que ninguém quer abrir.' },
        { name: 'mapa rasgado', description: 'Falta justamente o pedaço onde está o X.' },
        { name: 'chip sem rótulo', description: 'Quente ao toque. Ainda grava alguma coisa.' },
        { name: 'moeda estrangeira', description: 'De um país que não existe mais.' },
        { name: 'poção turva', description: 'Cheira a hortelã e a arrependimento.' },
        { name: 'faca de osso', description: 'Pequena, leve e mais afiada do que parece.' },
      ]));
    }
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
      const obj = kind === 'world' ? world() : kind === 'class' ? customClass(context.wish) : turn(context);
      return '```json\n' + JSON.stringify(obj) + '\n```';
    },
  };
}
