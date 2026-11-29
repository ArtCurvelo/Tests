import { portraitSvg } from './portrait.js';

const $ = (id) => document.getElementById(id);
const LABELS = { forca: 'Força', agilidade: 'Agilidade', mente: 'Mente', carisma: 'Carisma' };
const LAST_KEY = 'mestre-ia:last-game';

let game = null;
let busy = false;

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `erro ${res.status}`);
  return data;
}

function setBusy(on, message = '') {
  busy = on;
  document.body.classList.toggle('busy', on);
  for (const b of document.querySelectorAll('#options button, #free-form button, #btn-new')) b.disabled = on;
  $('game-status').textContent = message;
  $('title-status').textContent = message;
}

async function newGame() {
  setBusy(true, 'A mestre está criando um mundo…');
  try {
    game = await api('POST', '/api/games');
    localStorage.setItem(LAST_KEY, game.id);
    showGame();
  } catch (err) {
    $('title-status').textContent = `Não deu: ${err.message}`;
  } finally {
    setBusy(false);
  }
}

async function continueGame() {
  const id = localStorage.getItem(LAST_KEY);
  if (!id) return;
  setBusy(true, 'Carregando…');
  try {
    game = await api('GET', `/api/games/${id}`);
    showGame();
  } catch (err) {
    localStorage.removeItem(LAST_KEY);
    $('btn-continue').hidden = true;
    $('title-status').textContent = `Não deu: ${err.message}`;
  } finally {
    setBusy(false);
  }
}

async function act(input) {
  if (busy || !game || game.over) return;
  setBusy(true, 'A mestre está pensando…');
  try {
    game = await api('POST', `/api/games/${game.id}/act`, input);
    render();
  } catch (err) {
    $('game-status').textContent = `Não deu: ${err.message}`;
  } finally {
    setBusy(false);
  }
}

function showGame() {
  $('title-screen').hidden = true;
  $('game-screen').hidden = false;
  render();
}

function showTitle() {
  $('game-screen').hidden = true;
  $('title-screen').hidden = false;
  $('btn-continue').hidden = !localStorage.getItem(LAST_KEY);
}

function render() {
  const g = game;
  const c = g.current;
  document.body.dataset.genre = genreClass(g.genre);
  $('world-title').textContent = g.title;
  $('world-genre').textContent = g.genre;
  $('location').textContent = g.location;

  // Retrato sobe a cada fala nova
  const slot = $('portrait');
  slot.innerHTML = portraitSvg(c.speaker, { mood: c.mood, genre: g.genre });
  slot.classList.remove('enter');
  void slot.offsetWidth;
  slot.classList.add('enter');

  $('speaker').textContent = c.speaker;
  $('mood').textContent = c.speaker === 'Narrador' ? '' : `(${c.mood})`;
  typewrite($('narration'), c.narration);
  $('line').textContent = c.line ? `“${c.line}”` : '';

  renderDice(c.lastAction?.check);

  const opts = $('options');
  opts.replaceChildren();
  if (g.over) {
    const p = document.createElement('p');
    p.className = 'ending';
    p.textContent = g.ending === 'derrota' ? 'Sua história termina aqui.' : 'Fim desta história.';
    const b = document.createElement('button');
    b.textContent = 'Nova história';
    b.addEventListener('click', newGame);
    opts.append(p, b);
  } else {
    c.options.forEach((o, i) => {
      const b = document.createElement('button');
      b.textContent = o.text;
      if (o.check) {
        const tag = document.createElement('span');
        tag.className = 'check';
        tag.textContent = `${LABELS[o.check.attribute]} · CD ${o.check.dc}`;
        b.append(tag);
      }
      b.addEventListener('click', () => act({ choice: i }));
      opts.append(b);
    });
  }
  $('free-form').hidden = g.over;

  const p = g.player;
  $('player-name').textContent = p.name;
  $('player-concept').textContent = p.concept;
  $('hp-bar').style.width = `${(p.hp / p.hp_max) * 100}%`;
  $('hp-text').textContent = `Vida ${p.hp}/${p.hp_max}`;
  $('gold').textContent = p.gold;
  $('attributes').replaceChildren(
    ...Object.entries(p.attributes).map(([k, v]) => li(`${LABELS[k]} ${v >= 0 ? '+' : ''}${v}`)),
  );
  $('items').replaceChildren(...(p.items.length ? p.items.map((i) => li(i)) : [li('nada', 'muted')]));
  $('npcs').replaceChildren(
    ...g.npcs.map((n) => {
      const el = li('');
      el.innerHTML = portraitSvg(n.name, { genre: g.genre });
      const text = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = n.name;
      text.append(strong, document.createTextNode(` — ${n.role}`));
      el.append(text);
      return el;
    }),
  );
  $('chronicle').replaceChildren(...g.chronicle.map((t) => li(t)));
}

function renderDice(check) {
  const el = $('dice');
  if (!check) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.className = `dice ${check.success ? 'ok' : 'fail'}`;
  el.textContent = `🎲 ${check.label}: ${check.roll} ${check.bonus >= 0 ? '+' : '−'} ${Math.abs(check.bonus)} = ${check.total} vs ${check.dc} — ${check.success ? 'SUCESSO' : 'FALHA'}`;
}

let typeTimer = null;
function typewrite(el, text) {
  clearInterval(typeTimer);
  el.textContent = '';
  let i = 0;
  typeTimer = setInterval(() => {
    el.textContent = text.slice(0, ++i);
    if (i >= text.length) clearInterval(typeTimer);
  }, 14);
  el.onclick = () => {
    clearInterval(typeTimer);
    el.textContent = text;
  };
}

function li(text, cls) {
  const el = document.createElement('li');
  el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

function genreClass(genre) {
  if (/cyber|neon|tecno/i.test(genre)) return 'cyber';
  if (/espacial|estrela|planeta|nave/i.test(genre)) return 'space';
  if (/horror|terror|sombri|amaldi/i.test(genre)) return 'dark';
  return 'fantasy';
}

$('btn-new').addEventListener('click', newGame);
$('btn-continue').addEventListener('click', continueGame);
$('btn-menu').addEventListener('click', showTitle);
$('free-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('free-text').value.trim();
  if (!text) return;
  $('free-text').value = '';
  act({ text });
});
showTitle();
