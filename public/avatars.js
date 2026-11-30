// Estilos de caricatura que o jogador pode escolher. As cores (pele, cabelo, olhos)
// vêm da criação de personagem; aqui ficam só os traços. Usado pela tela e pelo servidor.
export const AVATARS = [
  { id: 'barbudo', label: 'Barba Cheia', look: 'barba enorme, nariz grande, pouco cabelo', lookEn: 'huge bushy beard, large nose, thinning hair', bg: '#3b2a1e', hairStyle: 'ralo', beard: true, nose: 1.4 },
  { id: 'sabichona', label: 'Óculos e Coque', look: 'óculos redondos, coque no cabelo', lookEn: 'round glasses, hair in a tight bun, clever eyes', bg: '#2d3a5c', hairStyle: 'coque', glasses: true, nose: 1.0 },
  { id: 'pirata', label: 'Pirata', look: 'tapa-olho, bandana vermelha e bigode', lookEn: 'eye patch, red bandana, thick mustache', bg: '#1f3f4f', hairStyle: 'bandana', eyepatch: true, mustache: true, nose: 1.3 },
  { id: 'rebelde', label: 'Rebelde', look: 'cabelo espetado e argola na orelha', lookEn: 'spiky hair, gold hoop earring, defiant look', bg: '#4b2e45', hairStyle: 'selvagem', earring: true, nose: 1.0 },
  { id: 'brutamontes', label: 'Brutamontes', look: 'careca, cicatriz no rosto, cara larga', lookEn: 'bald head, broad face, scar across the brow', bg: '#5a3d1f', hairStyle: 'careca', scar: true, wide: true, nose: 1.6 },
  { id: 'forasteiro', label: 'Forasteiro', look: 'chapéu de aba larga e bigode', lookEn: 'wide-brimmed hat, mustache, sun-tanned skin', bg: '#5c4a2a', hairStyle: 'chapeu', mustache: true, nose: 1.2 },
  { id: 'sonhadora', label: 'Cachos', look: 'cabelo cacheado volumoso e sardas', lookEn: 'voluminous curly hair, freckles, dreamy eyes', bg: '#2f4f3f', hairStyle: 'cachos', freckles: true, nose: 0.9 },
  { id: 'androide', label: 'Androide', look: 'pele metálica, visor luminoso e antena', lookEn: 'humanoid android with metallic silver skin, glowing cyan visor over the eyes, small antenna', bg: '#1a1240', hairStyle: 'antena', visor: true, nose: 0.6, skinOverride: '#a9b4c2', hairOverride: '#4a5566' },
];

export const AVATAR_IDS = AVATARS.map((a) => a.id);

export function findAvatar(id) {
  return AVATARS.find((a) => a.id === id) ?? null;
}
