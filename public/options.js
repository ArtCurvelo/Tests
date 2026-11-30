// Opções de criação de personagem e idiomas. Usado pela tela e pelo servidor.

export const SEXES = [
  { id: 'homem', label: 'Homem', en: 'man' },
  { id: 'mulher', label: 'Mulher', en: 'woman' },
];

export const EYE_COLORS = [
  { id: 'castanho', label: 'Castanhos', hex: '#6b3f1d', en: 'brown' },
  { id: 'preto', label: 'Pretos', hex: '#1d1612', en: 'dark brown, almost black' },
  { id: 'azul', label: 'Azuis', hex: '#3b7dd8', en: 'blue' },
  { id: 'verde', label: 'Verdes', hex: '#3f9a4f', en: 'green' },
  { id: 'mel', label: 'Mel', hex: '#b07a2a', en: 'hazel' },
  { id: 'cinza', label: 'Cinzas', hex: '#8a96a3', en: 'grey' },
  { id: 'violeta', label: 'Violeta', hex: '#8a4fd1', en: 'violet' },
];

export const HAIR_COLORS = [
  { id: 'preto', label: 'Preto', hex: '#161210', en: 'black' },
  { id: 'castanho', label: 'Castanho', hex: '#4a2f1b', en: 'brown' },
  { id: 'ruivo', label: 'Ruivo', hex: '#a8431f', en: 'red' },
  { id: 'loiro', label: 'Loiro', hex: '#d9b25a', en: 'blond' },
  { id: 'grisalho', label: 'Grisalho', hex: '#b8b8b8', en: 'grey' },
  { id: 'branco', label: 'Branco', hex: '#ecebe6', en: 'white' },
  { id: 'roxo', label: 'Roxo', hex: '#7b2d8e', en: 'dyed purple' },
  { id: 'azul', label: 'Azul', hex: '#2c6fb8', en: 'dyed blue' },
];

export const SKIN_TONES = [
  { id: 'clara', label: 'Clara', hex: '#f1c9a5', en: 'fair' },
  { id: 'media', label: 'Média', hex: '#e0ac69', en: 'medium' },
  { id: 'morena', label: 'Morena', hex: '#c68642', en: 'olive-brown' },
  { id: 'parda', label: 'Parda', hex: '#a0663a', en: 'tan brown' },
  { id: 'negra', label: 'Negra', hex: '#5c3a21', en: 'dark brown' },
];

export const LANGUAGES = [
  { id: 'pt-BR', label: 'Português (Brasil)', prompt: 'português do Brasil', narrator: 'Narradora' },
  { id: 'en', label: 'English', prompt: 'English', narrator: 'Narrator' },
  { id: 'es', label: 'Español', prompt: 'español', narrator: 'Narradora' },
];

export const DEFAULT_APPEARANCE = { sex: 'homem', eyes: 'castanho', hair: 'castanho', skin: 'media' };

const byId = (list, id) => list.find((o) => o.id === id) ?? null;
export const findSex = (id) => byId(SEXES, id);
export const findEyes = (id) => byId(EYE_COLORS, id);
export const findHair = (id) => byId(HAIR_COLORS, id);
export const findSkin = (id) => byId(SKIN_TONES, id);
export const findLanguage = (id) => byId(LANGUAGES, id);

// Descrição em português (para a mestre) e em inglês (para o gerador de retratos).
export function describeAppearance(a) {
  const sex = findSex(a.sex), eyes = findEyes(a.eyes), hair = findHair(a.hair), skin = findSkin(a.skin);
  return {
    pt: `${sex?.label.toLowerCase() ?? 'pessoa'}, pele ${skin?.label.toLowerCase() ?? ''}, cabelo ${hair?.label.toLowerCase() ?? ''}, olhos ${eyes?.label.toLowerCase() ?? ''}`,
    en: `${sex?.en ?? 'person'} with ${skin?.en ?? ''} skin, ${hair?.en ?? ''} hair and ${eyes?.en ?? ''} eyes`,
  };
}
