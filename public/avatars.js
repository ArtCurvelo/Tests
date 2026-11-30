// Caricaturas pré-definidas que o jogador pode escolher. Usado pela tela e pelo servidor.
export const AVATARS = [
  { id: 'barbudo', look: 'barba enorme, nariz grande, pouco cabelo', label: 'O Barbudo', skin: '#e0ac69', hair: '#5a3a1a', bg: '#3b2a1e', hairStyle: 'ralo', beard: true, nose: 1.4 },
  { id: 'sabichona', look: 'óculos redondos, coque no cabelo', label: 'A Sabichona', skin: '#f1c9a5', hair: '#2b1b12', bg: '#2d3a5c', hairStyle: 'coque', glasses: true, nose: 1.0 },
  { id: 'pirata', look: 'tapa-olho, bandana vermelha e bigode', label: 'O Pirata', skin: '#c68642', hair: '#b22222', bg: '#1f3f4f', hairStyle: 'bandana', eyepatch: true, mustache: true, nose: 1.3 },
  { id: 'rebelde', look: 'cabelo roxo espetado e argola na orelha', label: 'A Rebelde', skin: '#8d5524', hair: '#7b2d8e', bg: '#4b2e45', hairStyle: 'selvagem', earring: true, nose: 1.0 },
  { id: 'brutamontes', look: 'careca, cicatriz no rosto, cara larga', label: 'O Brutamontes', skin: '#d9b8a0', hair: '#000000', bg: '#5a3d1f', hairStyle: 'careca', scar: true, wide: true, nose: 1.6 },
  { id: 'forasteiro', look: 'chapéu de aba larga e bigode', label: 'O Forasteiro', skin: '#c68642', hair: '#3a2a1a', bg: '#5c4a2a', hairStyle: 'chapeu', mustache: true, nose: 1.2 },
  { id: 'sonhadora', look: 'cabelo cacheado e sardas', label: 'A Sonhadora', skin: '#5c3a21', hair: '#1b1b1b', bg: '#2f4f3f', hairStyle: 'cachos', freckles: true, nose: 0.9 },
  { id: 'androide', look: 'pele metálica, visor luminoso e antena', label: 'O Androide', skin: '#a9b4c2', hair: '#4a5566', bg: '#1a1240', hairStyle: 'antena', visor: true, nose: 0.6 },
];

export const AVATAR_IDS = AVATARS.map((a) => a.id);

export function findAvatar(id) {
  return AVATARS.find((a) => a.id === id) ?? null;
}
