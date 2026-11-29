// Retratos gerados por código a partir do nome: o mesmo NPC sempre tem o mesmo rosto.
function hash(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

const SKIN = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#d9b8a0', '#a7c4a0', '#b9a7d6'];
const HAIR = ['#1b1b1b', '#4a2f1b', '#a0522d', '#d8c27a', '#c0c0c0', '#7b2d8e', '#2c7fb8', '#b22222'];
const BG = ['#2d3a5c', '#4b2e45', '#2f4f3f', '#5a3d1f', '#1f3f4f', '#3f2a5a'];

const MOUTHS = {
  alegre: 'M40 74 Q50 84 60 74',
  triste: 'M40 80 Q50 72 60 80',
  irritado: 'M40 78 L60 76',
  'ameaçador': 'M38 76 Q50 72 62 78',
  assustado: 'M45 74 Q50 84 55 74 Q50 78 45 74',
};

export function portraitSvg(name, { mood = 'neutro', genre = '' } = {}) {
  if (!name || name === 'Narrador') return narratorSvg();
  const h = hash(name);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >>> 3) % HAIR.length];
  const bg = BG[(h >>> 6) % BG.length];
  const style = (h >>> 9) % 4;
  const eyeY = 54 + ((h >>> 12) % 3);
  const faceW = 24 + ((h >>> 14) % 6);
  const mouth = MOUTHS[mood] ?? 'M42 76 Q50 79 58 76';
  const brow = mood === 'irritado' || mood === 'ameaçador' ? 'M36 46 L46 50 M54 50 L64 46' : 'M36 47 L46 47 M54 47 L64 47';
  const cyber = /cyber|neon|futur|espacial|tecno/i.test(genre) && (h >>> 17) % 2 === 0;

  const hairShapes = [
    `<path d="M${50 - faceW - 2} 52 Q50 8 ${50 + faceW + 2} 52 L${50 + faceW} 40 Q50 24 ${50 - faceW} 40 Z" fill="${hair}"/>`,
    `<path d="M${50 - faceW - 4} 90 Q${50 - faceW - 8} 20 50 18 Q${50 + faceW + 8} 20 ${50 + faceW + 4} 90 L${50 + faceW} 50 Q50 30 ${50 - faceW} 50 Z" fill="${hair}"/>`,
    `<path d="M${50 - faceW} 42 Q50 18 ${50 + faceW} 42 Z" fill="${hair}"/>`,
    `<circle cx="50" cy="20" r="10" fill="${hair}"/><path d="M${50 - faceW} 44 Q50 22 ${50 + faceW} 44 Z" fill="${hair}"/>`,
  ];

  return `<svg viewBox="0 0 100 120" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Retrato de ${escapeAttr(name)}">
  <rect width="100" height="120" fill="${bg}"/>
  <path d="M14 120 Q50 86 86 120 Z" fill="${hair}" opacity="0.55"/>
  <rect x="42" y="82" width="16" height="16" fill="${skin}"/>
  <ellipse cx="50" cy="60" rx="${faceW}" ry="30" fill="${skin}"/>
  ${hairShapes[style]}
  <path d="${brow}" stroke="#222" stroke-width="2" fill="none"/>
  ${cyber
    ? `<rect x="30" y="${eyeY - 5}" width="40" height="9" rx="4" fill="#0ff" opacity="0.85"/>`
    : `<circle cx="41" cy="${eyeY}" r="3" fill="#222"/><circle cx="59" cy="${eyeY}" r="3" fill="#222"/>`}
  <path d="${mouth}" stroke="#5a2a2a" stroke-width="2.5" fill="none" stroke-linecap="round"/>
</svg>`;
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
