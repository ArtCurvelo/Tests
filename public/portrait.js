// Retratos em estilo caricatura, desenhados por código.
// NPCs: traços sorteados a partir do nome (mesmo nome = mesmo rosto).
// Jogador: traços da caricatura escolhida (avatars.js).
import { findAvatar } from './avatars.js';
import { DEFAULT_APPEARANCE, findEyes, findHair, findSkin } from './options.js';

function hash(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

const SKIN = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#d9b8a0', '#a7c4a0', '#b9a7d6'];
const HAIR = ['#1b1b1b', '#4a2f1b', '#a0522d', '#d8c27a', '#c0c0c0', '#7b2d8e', '#2c7fb8', '#b22222'];
const BG = ['#2d3a5c', '#4b2e45', '#2f4f3f', '#5a3d1f', '#1f3f4f', '#3f2a5a'];
const STYLES = ['ralo', 'coque', 'selvagem', 'careca', 'cachos', 'longo', 'topete'];
const IRIS = ['#6b3f1d', '#6b3f1d', '#1d1612', '#3b7dd8', '#3f9a4f', '#b07a2a', '#8a96a3'];

const MOUTHS = {
  alegre: 'M38 82 Q50 94 62 82',
  triste: 'M40 88 Q50 80 60 88',
  irritado: 'M40 86 L60 84',
  'ameaçador': 'M36 84 Q50 78 64 86',
  assustado: 'M45 82 Q50 94 55 82 Q50 86 45 82',
};

export function portraitSvg(name, { mood = 'neutro', genre = '' } = {}) {
  if (!name || name === 'Narrador') return narratorSvg();
  const h = hash(name);
  const futuristic = /cyber|neon|futur|espacial|tecno/i.test(genre);
  return face(
    {
      skin: SKIN[h % SKIN.length],
      hair: HAIR[(h >>> 3) % HAIR.length],
      bg: BG[(h >>> 6) % BG.length],
      hairStyle: STYLES[(h >>> 9) % STYLES.length],
      iris: IRIS[(h >>> 29) % IRIS.length],
      nose: 0.8 + ((h >>> 12) % 7) / 10,
      wide: (h >>> 15) % 3 === 0,
      beard: (h >>> 17) % 5 === 0,
      mustache: (h >>> 19) % 5 === 1,
      glasses: (h >>> 21) % 6 === 0,
      scar: (h >>> 23) % 7 === 0,
      visor: futuristic && (h >>> 25) % 3 === 0,
      earring: (h >>> 27) % 4 === 0,
    },
    mood,
    name,
  );
}

// Caricatura do jogador: traços do estilo escolhido + cores da criação de personagem.
export function avatarSvg(id, { mood = 'alegre', appearance = DEFAULT_APPEARANCE, label } = {}) {
  const a = findAvatar(id);
  if (!a) return narratorSvg();
  const ap = { ...DEFAULT_APPEARANCE, ...appearance };
  return face(
    {
      ...a,
      skin: a.skinOverride ?? findSkin(ap.skin)?.hex,
      hair: a.hairOverride ?? findHair(ap.hair)?.hex,
      iris: findEyes(ap.eyes)?.hex,
      feminine: ap.sex === 'mulher',
    },
    mood,
    label ?? a.label,
  );
}

function face(t, mood, label) {
  const rx = t.wide ? 34 : 28; // cabeça grande, estilo caricatura
  const cx = 50, cy = 62;
  const mouth = MOUTHS[mood] ?? 'M40 84 Q50 88 60 84';
  const angry = mood === 'irritado' || mood === 'ameaçador';
  const brow = angry ? 'M33 50 L45 55 M55 55 L67 50' : 'M33 52 L45 51 M55 51 L67 52';
  const n = t.nose ?? 1;

  const back = {
    selvagem: `<path d="M12 70 Q8 20 50 14 Q92 20 88 70 Q96 40 80 22 Q50 0 20 22 Q4 40 12 70 Z" fill="${t.hair}"/>`,
    longo: `<path d="M${cx - rx - 4} 104 Q${cx - rx - 8} 24 50 22 Q${cx + rx + 8} 24 ${cx + rx + 4} 104 Z" fill="${t.hair}"/>`,
    cachos: [18, 30, 44, 58, 72, 84].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 28 : 36}" r="12" fill="${t.hair}"/>`).join('')
      + `<circle cx="16" cy="58" r="11" fill="${t.hair}"/><circle cx="84" cy="58" r="11" fill="${t.hair}"/>`,
  }[t.hairStyle] ?? '';

  const front = {
    ralo: `<path d="M${cx - rx + 2} 46 Q50 26 ${cx + rx - 2} 46 Q50 36 ${cx - rx + 2} 46 Z" fill="${t.hair}"/>`,
    coque: `<circle cx="50" cy="22" r="11" fill="${t.hair}"/><path d="M${cx - rx} 50 Q50 24 ${cx + rx} 50 Q50 38 ${cx - rx} 50 Z" fill="${t.hair}"/>`,
    selvagem: `<path d="M${cx - rx} 50 L36 34 L44 44 L50 30 L58 44 L66 34 L${cx + rx} 50 Q50 38 ${cx - rx} 50 Z" fill="${t.hair}"/>`,
    careca: `<path d="M38 36 Q50 32 62 36" stroke="#fff" stroke-width="3" opacity="0.35" fill="none"/>`,
    cachos: '',
    longo: `<path d="M${cx - rx} 52 Q50 24 ${cx + rx} 52 Q50 40 ${cx - rx} 52 Z" fill="${t.hair}"/>`,
    topete: `<path d="M${cx - rx} 48 Q40 14 72 26 Q${cx + rx} 34 ${cx + rx} 48 Q50 38 ${cx - rx} 48 Z" fill="${t.hair}"/>`,
    bandana: `<path d="M${cx - rx - 2} 48 Q50 22 ${cx + rx + 2} 48 L${cx + rx} 52 Q50 42 ${cx - rx} 52 Z" fill="#b22222"/><path d="M${cx + rx} 46 L${cx + rx + 12} 40 L${cx + rx + 10} 54 Z" fill="#b22222"/>`,
    chapeu: `<path d="M${cx - rx} 52 Q${cx - rx} 40 40 40 L60 40 Q${cx + rx} 40 ${cx + rx} 52 Z" fill="${t.hair}"/><ellipse cx="50" cy="40" rx="46" ry="8" fill="#3a2a1a"/><path d="M30 40 Q32 14 50 14 Q68 14 70 40 Z" fill="#3a2a1a"/><rect x="31" y="32" width="38" height="4" fill="#b8860b"/>`,
    antena: `<line x1="50" y1="34" x2="50" y2="14" stroke="${t.hair}" stroke-width="3"/><circle cx="50" cy="12" r="5" fill="#ff4f6d"/><rect x="${cx - rx + 4}" y="40" width="${2 * rx - 8}" height="4" fill="${t.hair}"/>`,
  }[t.hairStyle] ?? '';

  let eyes;
  if (t.visor) eyes = `<rect x="${cx - rx + 4}" y="56" width="${2 * rx - 8}" height="11" rx="5" fill="#2de2e6" opacity="0.9"/>`;
  else {
    const left = t.eyepatch
      ? `<ellipse cx="40" cy="60" rx="7" ry="6" fill="#111"/><path d="M${cx - rx} 50 L66 46" stroke="#111" stroke-width="2"/>`
      : eye(40, t.iris);
    eyes = `${left}${eye(60, t.iris)}`;
    if (t.feminine) {
      const lashes = (x) => `<path d="M${x - 6} 55 l-3 -3 M${x - 2} 53 l-1 -4 M${x + 3} 53 l1 -4" stroke="#222" stroke-width="1.6" stroke-linecap="round"/>`;
      eyes += (t.eyepatch ? '' : lashes(40)) + lashes(60);
    }
  }
  const glasses = t.glasses && !t.visor
    ? `<circle cx="40" cy="60" r="10" fill="none" stroke="#222" stroke-width="2.5"/><circle cx="60" cy="60" r="10" fill="none" stroke="#222" stroke-width="2.5"/><line x1="50" y1="60" x2="50" y2="60" stroke="#222"/><path d="M48 59 L52 59" stroke="#222" stroke-width="2.5"/>`
    : '';
  const nose = `<path d="M50 ${64} Q${50 + 7 * n} ${70 + 4 * n} 50 ${72 + 3 * n} Q${48 - 2 * n} ${72 + 3 * n} 47 ${70 + 2 * n}" fill="none" stroke="#000" stroke-opacity="0.35" stroke-width="2"/>`;
  const beard = t.beard ? `<path d="M${cx - rx + 2} 70 Q50 120 ${cx + rx - 2} 70 Q60 92 50 92 Q40 92 ${cx - rx + 2} 70 Z" fill="${t.hair}"/>` : '';
  const mustache = t.mustache ? `<path d="M38 80 Q44 74 50 78 Q56 74 62 80 Q56 78 50 81 Q44 78 38 80 Z" fill="${t.hair}"/>` : '';
  const scar = t.scar ? `<path d="M62 46 L70 64 M64 52 L68 50 M66 57 L70 55" stroke="#8b3a3a" stroke-width="2"/>` : '';
  const freckles = t.freckles ? [36, 40, 44, 56, 60, 64].map((x, i) => `<circle cx="${x}" cy="${71 + (i % 2) * 2}" r="1.1" fill="#3a2010" opacity="0.7"/>`).join('') : '';
  const earring = t.earring ? `<circle cx="${cx - rx}" cy="74" r="3" fill="none" stroke="#e8c46a" stroke-width="2"/>` : '';

  return `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retrato de ${escapeAttr(label)}">
  <rect width="100" height="120" fill="${t.bg}"/>
  ${back}
  <path d="M10 120 Q50 92 90 120 Z" fill="${t.hair}" opacity="0.6"/>
  <rect x="43" y="88" width="14" height="14" fill="${t.skin}"/>
  <ellipse cx="${cx - rx}" cy="64" rx="5" ry="8" fill="${t.skin}"/><ellipse cx="${cx + rx}" cy="64" rx="5" ry="8" fill="${t.skin}"/>
  <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="32" fill="${t.skin}"/>
  ${front}${freckles}${scar}
  <path d="${brow}" stroke="#222" stroke-width="2.5" fill="none" stroke-linecap="round"/>
  ${eyes}${glasses}${nose}${beard}${mustache}
  <path d="${mouth}" stroke="${t.feminine ? '#a3354a' : '#5a2a2a'}" stroke-width="${t.feminine ? 3.4 : 2.5}" fill="none" stroke-linecap="round"/>
  ${earring}
</svg>`;
}

function eye(x, iris = '#6b3f1d') {
  return `<ellipse cx="${x}" cy="60" rx="6" ry="7" fill="#fff"/><circle cx="${x + 1}" cy="61" r="3.6" fill="${iris}"/><circle cx="${x + 1}" cy="61" r="1.7" fill="#111"/><circle cx="${x + 2.2}" cy="59.6" r="0.9" fill="#fff"/>`;
}

function narratorSvg() {
  return `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Narradora">
  <rect width="100" height="120" fill="#1c1a24"/>
  <path d="M20 120 Q20 40 50 26 Q80 40 80 120 Z" fill="#3b3350"/>
  <ellipse cx="50" cy="66" rx="18" ry="22" fill="#0d0c12"/>
  <circle cx="43" cy="64" r="2.5" fill="#e8c46a"/><circle cx="57" cy="64" r="2.5" fill="#e8c46a"/>
</svg>`;
}

function escapeAttr(s) {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
