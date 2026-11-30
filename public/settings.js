// Configurações do jogador, salvas no navegador.
const KEY = 'mestre-ia:settings';

export const DEFAULT_SETTINGS = {
  language: 'pt-BR',
  voices: true,
  volume: 1,
  speed: 1,
  readNarration: true,
  readActions: true,
};

export function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s) {
  localStorage.setItem(KEY, JSON.stringify(s));
}
