import { portraitSvg, avatarSvg } from './portrait.js';
import { AVATARS } from './avatars.js';
import { SEXES, SKIN_TONES, HAIR_COLORS, EYE_COLORS, LANGUAGES, DEFAULT_APPEARANCE, findLanguage } from './options.js';
import { loadSettings, saveSettings } from './settings.js';
import { voiceSupported, loadVoices, listVoices, voiceFor, speak, stopSpeaking } from './voice.js';

const $ = (id) => document.getElementById(id);
const LABELS = { forca: 'Força', agilidade: 'Agilidade', mente: 'Mente', carisma: 'Carisma' };
const LAST_KEY = 'mestre-ia:last-game';
const SCREENS = ['title-screen', 'settings-screen', 'create-screen', 'class-screen', 'game-screen'];
const TABS = {
  journal: 'Diário',
  inventory: 'Inventário',
  character: 'Personagem',
  people: 'Pessoas',
  world: 'Mundo',
  system: 'Sistema',
};

let game = null;
let busy = false;
let chosenAvatar = null;
let appearance = { ...DEFAULT_APPEARANCE };
let settings = loadSettings();
let settingsReturn = 'title-screen';
let sceneCtrl = null; // controla a leitura em voz alta do turno atual
let menuTab = null;
let journalCache = null; // { turn, entries }
let portraits = { ready: {}, pending: 0 }; // retratos realistas já gerados (nome -> url)
let portraitTimer = null;

// ---------- utilidades ----------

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

// Cria elemento com texto seguro (nunca innerHTML com texto da IA).
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function svgEl(svg, cls) {
  const e = el('div', cls);
  e.innerHTML = svg; // SVG gerado pelo nosso código, nomes escapados
  return e;
}

// Retrato de alguém: arte realista se já existir, senão a caricatura.
// key: nome do NPC, ou '@player' para o jogador.
function face(key, { mood, avatar } = {}) {
  const url = portraits.ready[key];
  if (url) {
    const img = el('img', 'real');
    img.src = url;
    img.alt = key === '@player' ? game.player.name : key;
    img.loading = 'lazy';
    return img;
  }
  const holder = el('div', 'svg-face');
  holder.innerHTML = key === '@player' ? avatarSvg(avatar ?? game.player.avatar, { mood, appearance: game.player.appearance }) : portraitSvg(key, { mood, genre: game?.genre });
  return holder;
}

function playerMood() {
  return game.player.hp <= game.player.hp_max / 3 ? 'assustado' : 'alegre';
}

async function refreshPortraits() {
  clearTimeout(portraitTimer);
  if (!game || $('game-screen').hidden) return;
  try {
    const data = await api('GET', `/api/games/${game.id}/portraits`);
    const changed = JSON.stringify(data) !== JSON.stringify(portraits);
    portraits = data;
    if (changed) redrawPortraits();
    if (data.pending > 0) portraitTimer = setTimeout(refreshPortraits, 8000);
  } catch {
    portraitTimer = setTimeout(refreshPortraits, 15000);
  }
}

// Atualiza só as imagens (sem reiniciar a digitação do texto).
function redrawPortraits() {
  if (!game?.current) return;
  drawSpeaker(false);
  $('hud-avatar').replaceChildren(face('@player', { mood: playerMood() }));
  if (menuTab && ['people', 'character', 'journal'].includes(menuTab)) openMenu(menuTab);
}

function drawSpeaker(animate) {
  const c = game.current;
  const slot = $('portrait');
  const card = el('div', 'portrait-card');
  card.append(c.speaker === 'Narrador' ? face('Narrador') : face(c.speaker, { mood: c.mood }));
  // aviso enquanto o retrato realista não chega (ou se deu erro)
  if (c.speaker !== 'Narrador' && portraits.enabled && !portraits.ready[c.speaker]) {
    const badge = el('span', 'painting', portraits.error ? '⚠ retrato indisponível' : '🎨 pintando retrato…');
    if (portraits.error) badge.title = portraits.error;
    card.append(badge);
  }
  card.append(el('span', 'nameplate', c.speaker === 'Narrador' ? narratorLabel() : c.speaker));
  slot.replaceChildren(card);
  if (animate) {
    slot.classList.remove('enter');
    void slot.offsetWidth;
    slot.classList.add('enter');
  }
}

function signed(v) {
  return `${v >= 0 ? '+' : '−'}${Math.abs(v)}`;
}

let slowTimer = null;
function setBusy(on, message = '') {
  busy = on;
  clearTimeout(slowTimer);
  if (on) {
    // o servidor tenta de novo sozinho quando a IA está sobrecarregada; avisa se demorar
    slowTimer = setTimeout(() => {
      for (const id of ['game-status', 'title-status', 'create-status', 'class-status']) {
        $(id).textContent = `${message} A IA está demorando, tentando de novo…`;
      }
    }, 9000);
  }
  document.body.classList.toggle('busy', on);
  for (const b of document.querySelectorAll('.screen:not([hidden]) button, .screen:not([hidden]) input')) b.disabled = on;
  for (const id of ['game-status', 'title-status', 'create-status', 'class-status']) $(id).textContent = message;
}

function showScreen(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
}

function genreClass(genre = '') {
  if (/cyber|neon|tecno/i.test(genre)) return 'cyber';
  if (/espacial|estrela|planeta|nave/i.test(genre)) return 'space';
  if (/horror|terror|sombri|amaldi/i.test(genre)) return 'dark';
  return 'fantasy';
}

const ITEM_ICONS = [
  [/espada|lâmina|faca|adaga|punhal/i, '🗡️'],
  [/chave/i, '🗝️'],
  [/mapa/i, '🗺️'],
  [/chip|disco|dado|drive|cartão/i, '💾'],
  [/moeda|ouro|joia|gema|anel/i, '🪙'],
  [/poção|frasco|elixir|remédio|veneno/i, '🧪'],
  [/livro|diário|carta|bilhete|papel|pergaminho/i, '📜'],
  [/arma|pistola|revólver|rifle/i, '🔫'],
  [/comida|pão|fruta|carne|sopa/i, '🍞'],
  [/lanterna|vela|tocha|lâmpada/i, '🕯️'],
  [/amuleto|colar|talismã|relíquia/i, '🧿'],
  [/ferramenta|chave inglesa|martelo|fita/i, '🔧'],
];
function itemIcon(name) {
  return ITEM_ICONS.find(([re]) => re.test(name))?.[1] ?? '📦';
}

// ---------- título ----------

function showTitle() {
  stopScene();
  clearTimeout(portraitTimer);
  closeMenu();
  showScreen('title-screen');
  document.body.dataset.genre = 'fantasy';
  $('btn-continue').hidden = !localStorage.getItem(LAST_KEY);
}

async function continueGame() {
  const id = localStorage.getItem(LAST_KEY);
  if (!id) return;
  setBusy(true, 'Carregando…');
  try {
    game = await api('GET', `/api/games/${id}`);
    journalCache = null;
    portraits = { ready: {}, pending: 0 };
    setBusy(false);
    route();
  } catch (err) {
    setBusy(false);
    localStorage.removeItem(LAST_KEY);
    $('btn-continue').hidden = true;
    $('title-status').textContent = `Não deu: ${err.message}`;
  }
}

// ---------- criação de personagem ----------

function showCreate() {
  stopScene();
  closeMenu();
  showScreen('create-screen');
  document.body.dataset.genre = 'fantasy';
  chosenAvatar ??= AVATARS[0].id;
  drawCreator();
}

function drawCreator() {
  const grid = $('avatar-grid');
  grid.replaceChildren(
    ...AVATARS.map((a) => {
      const b = el('button', 'avatar-option');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(a.id === chosenAvatar));
      b.title = a.label;
      b.append(svgEl(avatarSvg(a.id, { appearance })), el('span', null, a.label));
      b.addEventListener('click', () => {
        chosenAvatar = a.id;
        drawCreator();
      });
      return b;
    }),
  );
  chips($('pick-sex'), SEXES, appearance.sex, (id) => ((appearance.sex = id), drawCreator()));
  swatches($('pick-skin'), SKIN_TONES, appearance.skin, (id) => ((appearance.skin = id), drawCreator()));
  swatches($('pick-hair'), HAIR_COLORS, appearance.hair, (id) => ((appearance.hair = id), drawCreator()));
  swatches($('pick-eyes'), EYE_COLORS, appearance.eyes, (id) => ((appearance.eyes = id), drawCreator()));
  const name = $('hero-name').value.trim();
  $('hero-preview').replaceChildren(svgEl(avatarSvg(chosenAvatar, { appearance, label: name || 'Você' })), el('span', 'nameplate', name || 'Seu nome'));
}

function chips(box, list, current, onPick) {
  box.replaceChildren(
    ...list.map((o) => {
      const b = el('button', 'chip-btn', o.label);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(o.id === current));
      b.addEventListener('click', () => onPick(o.id));
      return b;
    }),
  );
}

function swatches(box, list, current, onPick) {
  box.replaceChildren(
    ...list.map((o) => {
      const b = el('button', 'swatch');
      b.type = 'button';
      b.title = o.label;
      b.setAttribute('aria-label', o.label);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(o.id === current));
      b.style.background = o.hex;
      b.addEventListener('click', () => onPick(o.id));
      return b;
    }),
  );
}

async function createWorld(e) {
  e.preventDefault();
  const name = $('hero-name').value.trim();
  if (!chosenAvatar) return ($('create-status').textContent = 'Escolha um estilo primeiro.');
  if (!name) return ($('create-status').textContent = 'Dê um nome ao personagem.');
  setBusy(true, 'A mestre está criando um mundo…');
  try {
    game = await api('POST', '/api/games', { name, avatar: chosenAvatar, appearance, language: settings.language });
    localStorage.setItem(LAST_KEY, game.id);
    journalCache = null;
    portraits = { ready: {}, pending: 0 };
    setBusy(false);
    route();
  } catch (err) {
    setBusy(false);
    $('create-status').textContent = `Não deu: ${err.message}`;
  }
}

// ---------- configurações ----------

function showSettings(from) {
  stopScene();
  closeMenu();
  settingsReturn = from;
  showScreen('settings-screen');
  chips($('set-language'), LANGUAGES, settings.language, (id) => {
    settings.language = id;
    persistSettings();
    showSettings(settingsReturn);
  });
  $('set-voices').checked = settings.voices;
  $('set-narration').checked = settings.readNarration;
  $('set-actions').checked = settings.readActions;
  $('set-volume').value = settings.volume;
  $('set-speed').value = settings.speed;
  updateVoiceInfo();
}

function persistSettings() {
  saveSettings(settings);
  updateVoiceInfo();
}

async function updateVoiceInfo() {
  if (!voiceSupported()) {
    $('voice-info').textContent = 'Este navegador não tem vozes. Use o Microsoft Edge ou o Chrome.';
    return;
  }
  await loadVoices();
  const list = listVoices(settings.language);
  const natural = list.filter((v) => /natural|neural|online/i.test(v.name)).length;
  $('voice-info').textContent = list.length
    ? `${list.length} voz(es) para ${findLanguage(settings.language).label}${natural ? `, ${natural} neurais` : ''}.${natural ? '' : ' Dica: o Microsoft Edge tem vozes "Natural", bem mais realistas.'}`
    : `Nenhuma voz em ${findLanguage(settings.language).label} neste navegador. Tente o Microsoft Edge.`;
}

async function testVoices() {
  await loadVoices();
  stopSpeaking();
  const lang = settings.language;
  const samples = {
    'pt-BR': ['Bem-vindo, viajante. A história está só começando.', 'Você não deveria estar aqui. Mas já que está...'],
    en: ['Welcome, traveler. The story is only beginning.', 'You should not be here. But since you are...'],
    es: ['Bienvenido, viajero. La historia apenas comienza.', 'No deberías estar aquí. Pero ya que estás...'],
  }[lang] ?? [];
  const opts = { lang, volume: settings.volume, speed: settings.speed };
  const ok = await speak(samples[0], { gender: 'f', pitch: 1, rate: 1, slot: 0 }, opts);
  if (ok) await speak(samples[1], { gender: 'm', pitch: 1, rate: 0.95, slot: 0 }, opts);
  else $('voice-info').textContent = 'Não consegui tocar nenhuma voz neste idioma.';
}

// ---------- escolha de classe ----------

function showClasses() {
  showScreen('class-screen');
  document.body.dataset.genre = genreClass(game.genre);
  $('intro-title').textContent = game.title;
  $('intro-genre').textContent = game.genre;
  $('intro-premise').textContent = game.premise;
  $('intro-hero').textContent = game.player.name;
  $('class-grid').replaceChildren(
    ...game.classes.map((c, i) => {
      const b = el('button', 'class-card');
      b.append(el('strong', null, c.name), el('p', null, c.description), attributeBars(c.attributes, c.hp_max));
      b.addEventListener('click', () => pickClass({ choice: i }));
      return b;
    }),
  );
}

async function pickClass(input) {
  setBusy(true, input.custom ? 'A mestre está moldando sua classe e começando a história…' : 'A história vai começar…');
  try {
    game = await api('POST', `/api/games/${game.id}/class`, input);
    setBusy(false);
    route();
  } catch (err) {
    setBusy(false);
    $('class-status').textContent = `Não deu: ${err.message}`;
  }
}

function route() {
  if (game.phase === 'class') showClasses();
  else showGame();
}

// ---------- jogo ----------

function showGame() {
  showScreen('game-screen');
  render(null);
  refreshPortraits();
}

async function act(input) {
  if (busy || !game || game.over) return;
  const before = game;
  stopScene();
  setBusy(true, 'A mestre está pensando…');
  try {
    game = await api('POST', `/api/games/${game.id}/act`, input);
    setBusy(false);
    render(before);
    refreshPortraits();
  } catch (err) {
    setBusy(false);
    $('game-status').textContent = `Não deu: ${err.message}`;
  }
}

function render(before) {
  const g = game;
  const c = g.current;
  const p = g.player;
  document.body.dataset.genre = genreClass(g.genre);

  // HUD
  $('hud-avatar').replaceChildren(face('@player', { mood: playerMood() }));
  $('hud-name').textContent = p.name;
  $('hud-class').textContent = p.className ?? '';
  $('hp-bar').style.width = `${(p.hp / p.hp_max) * 100}%`;
  $('hp-bar').classList.toggle('low', p.hp <= p.hp_max / 3);
  $('hp-text').textContent = `${p.hp}/${p.hp_max}`;
  $('gold').textContent = p.gold;
  $('world-title').textContent = g.title;
  $('world-genre').textContent = g.genre;
  $('location').textContent = g.location;
  document.querySelector('.hud-buttons [data-tab="inventory"] span').textContent = `Itens (${p.items.length})`;

  // Retrato sobe a cada fala nova
  drawSpeaker(true);

  $('speaker').textContent = c.speaker === 'Narrador' ? narratorLabel() : c.speaker;
  $('mood').textContent = c.speaker === 'Narrador' ? '' : c.mood;
  $('mood').hidden = c.speaker === 'Narrador';
  const did = c.lastAction;
  $('dialogue-text').scrollTop = 0;
  playScene();

  renderDice(did?.check);
  renderOptions();
  if (before) announceChanges(before, g);
}

function renderOptions() {
  const g = game;
  const opts = $('options');
  opts.replaceChildren();
  if (g.over) {
    opts.append(el('p', 'ending', g.ending === 'derrota' ? 'Sua história termina aqui.' : 'Fim desta história.'));
    const j = el('button', null, 'Reler o diário');
    j.addEventListener('click', () => openMenu('journal'));
    const n = el('button', 'primary', 'Nova história');
    n.addEventListener('click', showCreate);
    opts.append(j, n);
  } else {
    g.current.options.forEach((o, i) => {
      const b = el('button', 'option');
      b.append(el('span', 'key', String(i + 1)), el('span', 'text', o.text));
      if (o.check) b.append(el('span', 'check-tag', `${LABELS[o.check.attribute]} · CD ${o.check.dc}`));
      b.addEventListener('click', () => act({ choice: i }));
      opts.append(b);
    });
  }
  $('free-form').hidden = g.over;
}

function renderDice(check) {
  const d = $('dice');
  if (!check) {
    d.hidden = true;
    return;
  }
  d.hidden = false;
  d.className = `dice ${check.success ? 'ok' : 'fail'}`;
  d.replaceChildren(
    el('span', 'die', String(check.roll)),
    el('span', null, `${check.label} ${signed(check.bonus)} = ${check.total} vs CD ${check.dc}`),
    el('strong', null, check.success ? 'SUCESSO' : 'FALHA'),
  );
}

// Avisos rápidos: vida, ouro, itens ganhos ou perdidos.
function announceChanges(a, b) {
  const msgs = [];
  const dHp = b.player.hp - a.player.hp;
  const dGold = b.player.gold - a.player.gold;
  if (dHp) msgs.push([`${signed(dHp)} vida`, dHp > 0 ? 'good' : 'bad']);
  if (dGold) msgs.push([`${signed(dGold)} ouro`, dGold > 0 ? 'good' : 'bad']);
  const had = new Set(a.player.items.map((i) => i.name));
  const has = new Set(b.player.items.map((i) => i.name));
  for (const i of b.player.items) if (!had.has(i.name)) msgs.push([`${itemIcon(i.name)} ${i.name}`, 'good']);
  for (const n of had) if (!has.has(n)) msgs.push([`perdeu: ${n}`, 'bad']);
  const newPeople = b.npcs.filter((n) => !a.npcs.some((m) => m.name === n.name));
  for (const n of newPeople) msgs.push([`conheceu ${n.name}`, 'info']);
  $('toasts').replaceChildren(); // avisos do turno anterior saem
  msgs.slice(0, 5).forEach(([text, kind], i) => setTimeout(() => toast(text, kind), i * 250));
}

function toast(text, kind) {
  const t = el('div', `toast ${kind}`, text);
  $('toasts').append(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3200);
}

// ---------- voz ----------

function narratorLabel() {
  return findLanguage(game?.language)?.narrator ?? 'Narradora';
}

function voiceOn() {
  return settings.voices && voiceSupported();
}

function speakerVoice(name) {
  if (name === 'Narrador') return game.narratorVoice;
  return game.npcs.find((n) => n.name === name)?.voice ?? { gender: 'x', pitch: 1, rate: 1, slot: name.length };
}

// Partes do turno, na ordem em que são lidas: minha ação, narração, fala do NPC.
function sceneParts() {
  const c = game.current;
  const parts = [];
  if (c.lastAction) parts.push({ node: $('you-did'), prefix: 'Você: ', text: c.lastAction.text, voice: settings.readActions ? game.player.voice : null, instant: true });
  if (c.narration) parts.push({ node: $('narration'), text: c.narration, voice: settings.readNarration ? game.narratorVoice : null });
  if (c.line) parts.push({ node: $('line'), prefix: '“', suffix: '”', text: c.line, voice: speakerVoice(c.speaker) });
  return parts;
}

function stopScene() {
  sceneCtrl?.abort();
  sceneCtrl = null;
  stopSpeaking();
}

// Mostra o turno: o texto vai aparecendo junto com a voz de quem fala.
// Fala só uma vez; clicar no texto pula a leitura e mostra tudo.
async function playScene() {
  stopScene();
  const ctrl = new AbortController();
  sceneCtrl = ctrl;
  const parts = sceneParts();
  const full = (p) => `${p.prefix ?? ''}${p.text}${p.suffix ?? ''}`;
  for (const id of ['you-did', 'narration', 'line']) $(id).textContent = '';
  $('you-did').hidden = !game.current.lastAction;
  ctrl.signal.addEventListener('abort', () => {
    for (const p of parts) p.node.textContent = full(p);
    updateReadMore();
  });
  $('btn-replay').hidden = !voiceOn() || !parts.some((p) => p.voice);
  if (voiceOn()) await loadVoices();

  for (const p of parts) {
    if (ctrl.signal.aborted) return;
    const show = (n) => {
      if (ctrl.signal.aborted) return;
      p.node.textContent = (p.prefix ?? '') + p.text.slice(0, n) + (n >= p.text.length ? p.suffix ?? '' : '');
      updateReadMore();
    };
    if (p.instant) show(p.text.length);
    if (voiceOn() && p.voice && voiceFor(p.voice, game.language)) {
      await speakWithText(p, show, ctrl.signal);
    } else if (!p.instant) {
      await typeText(p, show, ctrl.signal, p.node === $('line') ? 4 : 14);
    }
    show(p.text.length);
  }
  if (sceneCtrl === ctrl) sceneCtrl = null;
}

// Usa os eventos de palavra da voz; se a voz não manda eventos, estima pelo tempo.
async function speakWithText(p, show, signal) {
  let byVoice = 0;
  let gotBoundary = false;
  const start = Date.now();
  const cps = 14 * (p.voice.rate ?? 1) * settings.speed; // letras por segundo, aproximado
  const timer = setInterval(() => show(gotBoundary ? byVoice : Math.floor(((Date.now() - start) / 1000) * cps)), 60);
  await speak(p.text, p.voice, {
    lang: game.language,
    volume: settings.volume,
    speed: settings.speed,
    signal,
    onProgress: (i) => {
      gotBoundary = true;
      byVoice = Math.max(byVoice, i);
    },
  });
  clearInterval(timer);
}

function typeText(p, show, signal, msPerChar) {
  return new Promise((resolve) => {
    let i = 0;
    const t = setInterval(() => {
      if (signal.aborted || i >= p.text.length) {
        clearInterval(t);
        return resolve();
      }
      show(++i);
    }, msPerChar);
  });
}

// 🔊 repete só o áudio, sem reescrever o texto.
async function replayVoice() {
  stopScene();
  const ctrl = new AbortController();
  sceneCtrl = ctrl;
  await loadVoices();
  for (const p of sceneParts()) {
    if (ctrl.signal.aborted) return;
    if (p.voice) await speak(p.text, p.voice, { lang: game.language, volume: settings.volume, speed: settings.speed, signal: ctrl.signal });
  }
}

// Quando o texto não cabe, mostra "continuar lendo" (para quem não tem rodinha no mouse).
function updateReadMore() {
  const t = $('dialogue-text');
  const more = t.scrollTop + t.clientHeight < t.scrollHeight - 4;
  t.classList.toggle('more', more);
  $('read-more').hidden = !more;
}

// ---------- menu ----------

function openMenu(tab) {
  if (!game || game.phase !== 'playing' || $('game-screen').hidden) return;
  menuTab = tab;
  $('menu').hidden = false;
  for (const b of document.querySelectorAll('.book-tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  $('menu-title').textContent = TABS[tab];
  const body = $('menu-body');
  body.replaceChildren();
  body.scrollTop = 0;
  ({ journal: pageJournal, inventory: pageInventory, character: pageCharacter, people: pagePeople, world: pageWorld, system: pageSystem })[tab](body);
}

function closeMenu() {
  $('menu').hidden = true;
  menuTab = null;
}

async function pageJournal(body) {
  if (!journalCache || journalCache.turn !== game.turn) {
    body.append(el('p', 'muted', 'Abrindo o diário…'));
    try {
      const data = await api('GET', `/api/games/${game.id}/journal`);
      journalCache = { turn: game.turn, entries: data.entries };
    } catch (err) {
      body.replaceChildren(el('p', 'muted', `Não deu: ${err.message}`));
      return;
    }
    if (menuTab !== 'journal') return;
    body.replaceChildren();
  }
  const entries = journalCache.entries;
  if (!entries.length) return body.append(el('p', 'muted', 'Nada aconteceu ainda.'));

  const search = el('input', 'journal-search');
  search.placeholder = 'Buscar no diário (nome, lugar, item…)';
  const list = el('ol', 'journal');
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    list.replaceChildren(
      ...entries
        .filter((e) => !q || JSON.stringify(e).toLowerCase().includes(q))
        .reverse()
        .map(journalEntry),
    );
    if (!list.children.length) list.append(el('li', 'muted', 'Nada encontrado.'));
  };
  search.addEventListener('input', draw);
  body.append(search, list);
  draw();
}

function journalEntry(e) {
  const li = el('li', 'entry');
  const head = el('div', 'entry-head');
  head.append(el('span', 'turn', `Turno ${e.turn}`), el('span', 'place', e.location));
  li.append(head);
  if (e.action) {
    const a = el('p', 'entry-action', `Você: ${e.action.text}`);
    if (e.action.check) {
      const c = e.action.check;
      a.append(el('span', `roll ${c.success ? 'ok' : 'fail'}`, `🎲 ${c.label} ${c.total} vs ${c.dc} · ${c.success ? 'sucesso' : 'falha'}`));
    }
    li.append(a);
  }
  if (e.narration) li.append(el('p', 'entry-narration', e.narration));
  if (e.line) {
    const q = el('div', 'entry-line');
    const f = el('div', 'entry-face');
    f.append(face(e.speaker, { mood: e.mood }));
    q.append(f);
    const t = el('p');
    t.append(el('strong', null, `${e.speaker}: `), document.createTextNode(`“${e.line}”`));
    q.append(t);
    li.append(q);
  }
  const ch = e.changes ?? {};
  const badges = [];
  if (ch.hp) badges.push([`${signed(ch.hp)} vida`, ch.hp > 0 ? 'good' : 'bad']);
  if (ch.gold) badges.push([`${signed(ch.gold)} ouro`, ch.gold > 0 ? 'good' : 'bad']);
  for (const n of ch.gained ?? []) badges.push([`+ ${n}`, 'good']);
  for (const n of ch.lost ?? []) badges.push([`− ${n}`, 'bad']);
  if (badges.length) {
    const row = el('div', 'badges');
    for (const [t, k] of badges) row.append(el('span', `badge ${k}`, t));
    li.append(row);
  }
  return li;
}

function pageInventory(body) {
  const p = game.player;
  const top = el('div', 'purse');
  top.append(el('span', 'coin', '◉'), el('strong', null, `${p.gold} de ouro`), el('span', 'muted', `${p.items.length}/12 espaços`));
  const detail = el('div', 'item-detail');
  detail.append(el('p', 'muted', p.items.length ? 'Toque num item para ver os detalhes.' : 'Sua mochila está vazia. Por enquanto.'));
  const grid = el('div', 'slots');
  for (let i = 0; i < 12; i++) {
    const item = p.items[i];
    const slot = el('button', `slot${item ? '' : ' empty'}`);
    slot.disabled = !item;
    if (item) {
      slot.append(el('span', 'slot-icon', itemIcon(item.name)), el('span', 'slot-name', item.name));
      slot.addEventListener('click', () => {
        for (const s of grid.children) s.classList.remove('selected');
        slot.classList.add('selected');
        detail.replaceChildren(
          el('span', 'detail-icon', itemIcon(item.name)),
          el('h3', null, item.name),
          el('p', null, item.description || 'Ninguém te explicou para que serve.'),
          el('p', 'muted', item.turn ? `Conseguido no turno ${item.turn}.` : ''),
        );
      });
    }
    grid.append(slot);
  }
  body.append(top, grid, detail);
}

function attributeBars(attrs, hp) {
  const wrap = el('div', 'attr-bars');
  for (const [k, v] of Object.entries(attrs)) {
    const row = el('div', 'attr');
    const pips = el('span', 'pips');
    pips.append(el('i', v < 0 ? 'neg on' : 'neg'));
    for (let i = 1; i <= 3; i++) pips.append(el('i', v >= i ? 'on' : ''));
    row.append(el('span', 'attr-name', LABELS[k]), pips, el('span', 'attr-val', signed(v)));
    wrap.append(row);
  }
  if (hp != null) {
    const row = el('div', 'attr');
    row.append(el('span', 'attr-name', 'Vida'), el('span', 'pips'), el('span', 'attr-val', String(hp)));
    wrap.append(row);
  }
  return wrap;
}

function pageCharacter(body) {
  const p = game.player;
  const sheet = el('div', 'sheet');
  const sf = el('div', 'sheet-face');
  sf.append(face('@player', { mood: playerMood() }));
  sheet.append(sf);
  const info = el('div', 'sheet-info');
  info.append(el('h3', null, p.name), el('p', 'sheet-class', p.className ?? ''), el('p', null, p.concept ?? ''));
  const hp = el('div', 'hp big');
  const bar = el('div', p.hp <= p.hp_max / 3 ? 'low' : '');
  bar.style.width = `${(p.hp / p.hp_max) * 100}%`;
  hp.append(bar, el('span', null, `Vida ${p.hp}/${p.hp_max}`));
  info.append(hp, el('p', null, `Ouro: ${p.gold}  ·  Itens: ${p.items.length}`));
  sheet.append(info);
  body.append(sheet, el('h3', 'section', 'Atributos'), attributeBars(p.attributes),
    el('p', 'muted small', 'Nos testes você rola um d20 e soma o atributo. Se igualar ou passar a CD, deu certo.'));
}

function pagePeople(body) {
  if (!game.npcs.length) return body.append(el('p', 'muted', 'Você ainda não conheceu ninguém.'));
  if (portraits.pending) body.append(el('p', 'muted small', `Pintando ${portraits.pending} retrato(s)… eles aparecem sozinhos quando ficarem prontos.`));
  const list = el('div', 'people');
  for (const n of [...game.npcs].sort((a, b) => (b.lastSeenTurn ?? 0) - (a.lastSeenTurn ?? 0))) {
    const card = el('article', 'person');
    const pf = el('div', 'person-face');
    pf.append(face(n.name));
    card.append(pf);
    const info = el('div');
    info.append(el('h3', null, n.name), el('p', 'role', n.role));
    if (n.appearance) info.append(el('p', null, `Aparência: ${n.appearance}`));
    if (n.personality) info.append(el('p', null, `Jeito: ${n.personality}`));
    if (n.lastLine) info.append(el('blockquote', null, `“${n.lastLine}”`));
    if (n.lastSeenTurn) info.append(el('p', 'muted small', `Visto pela última vez no turno ${n.lastSeenTurn}.`));
    card.append(info);
    list.append(card);
  }
  body.append(list);
}

function pageWorld(body) {
  const g = game;
  body.append(
    el('h3', 'world-name', g.title),
    el('p', 'muted', [g.genre, g.tone].filter(Boolean).join(' · ')),
    el('p', 'premise', g.premise),
    el('h3', 'section', 'Onde você está'),
    el('p', null, g.location),
    el('h3', 'section', 'Até agora'),
  );
  const ol = el('ol', 'chronicle');
  for (const t of g.chronicle) ol.append(el('li', null, t));
  body.append(ol, el('p', 'muted small', `Turno ${g.turn}. O diário guarda a história completa.`));
}

function pageSystem(body) {
  const list = el('div', 'system');
  const back = el('button', 'primary', 'Voltar ao jogo');
  back.addEventListener('click', closeMenu);
  const fresh = el('button', null, 'Nova história');
  fresh.addEventListener('click', () => {
    if (confirm('Começar outra história? Esta continua salva, mas "Continuar" passará a abrir a nova.')) showCreate();
  });
  const title = el('button', null, 'Tela inicial');
  title.addEventListener('click', showTitle);
  const conf = el('button', null, '⚙️ Configurações');
  conf.addEventListener('click', () => showSettings('game-screen'));
  list.append(back, conf, fresh, title);
  const keys = el('div', 'keys');
  keys.append(el('h3', 'section', 'Atalhos'));
  for (const [k, d] of [['Esc', 'abrir/fechar menu'], ['J', 'diário'], ['I', 'inventário'], ['C', 'personagem'], ['P', 'pessoas'], ['M', 'mundo'], ['1–4', 'escolher opção']]) {
    const row = el('p');
    row.append(el('kbd', null, k), document.createTextNode(` ${d}`));
    keys.append(row);
  }
  const art = el('p', 'muted small');
  const ready = Object.keys(portraits.ready).length;
  art.textContent = !portraits.enabled
    ? 'Retratos realistas: desligados (IMAGES=off no .env).'
    : `Retratos realistas: ${ready} pronto(s), ${portraits.pending} na fila.${portraits.error ? ` Último erro: ${portraits.error}` : ''}`;
  body.append(list, keys, art, el('p', 'muted small', 'O jogo salva sozinho a cada turno.'));
}

// ---------- eventos ----------

$('btn-new').addEventListener('click', showCreate);
$('btn-settings').addEventListener('click', () => showSettings('title-screen'));
$('btn-settings-back').addEventListener('click', () => {
  if (settingsReturn === 'game-screen' && game) showScreen('game-screen');
  else showTitle();
});
$('set-voices').addEventListener('change', (e) => ((settings.voices = e.target.checked), persistSettings()));
$('set-narration').addEventListener('change', (e) => ((settings.readNarration = e.target.checked), persistSettings()));
$('set-actions').addEventListener('change', (e) => ((settings.readActions = e.target.checked), persistSettings()));
$('set-volume').addEventListener('input', (e) => ((settings.volume = Number(e.target.value)), persistSettings()));
$('set-speed').addEventListener('input', (e) => ((settings.speed = Number(e.target.value)), persistSettings()));
$('btn-test-voice').addEventListener('click', testVoices);
$('btn-replay').addEventListener('click', replayVoice);
$('dialogue-text').addEventListener('click', () => sceneCtrl?.abort());
$('hero-name').addEventListener('input', () => drawCreator());
$('btn-continue').addEventListener('click', continueGame);
$('btn-howto').addEventListener('click', () => ($('howto').hidden = !$('howto').hidden));
$('btn-back').addEventListener('click', showTitle);
$('create-form').addEventListener('submit', createWorld);
$('custom-class-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const custom = $('custom-class').value.trim();
  if (custom) pickClass({ custom });
});
$('free-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const text = $('free-text').value.trim();
  if (!text) return;
  $('free-text').value = '';
  act({ text });
});
$('dialogue-text').addEventListener('scroll', updateReadMore);
window.addEventListener('resize', updateReadMore);
$('read-more').addEventListener('click', () => {
  const t = $('dialogue-text');
  t.scrollBy({ top: t.clientHeight * 0.8, behavior: 'smooth' });
});
$('hud-hero').addEventListener('click', () => openMenu('character'));
for (const b of document.querySelectorAll('[data-tab]')) b.addEventListener('click', () => openMenu(b.dataset.tab));
$('menu-close').addEventListener('click', closeMenu);
$('menu').addEventListener('click', (e) => {
  if (e.target === $('menu')) closeMenu();
});

document.addEventListener('keydown', (e) => {
  if ($('game-screen').hidden) return;
  const typing = e.target instanceof HTMLInputElement;
  if (e.key === 'Escape') {
    e.preventDefault();
    if (menuTab) closeMenu();
    else openMenu('system');
    return;
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  const tab = { j: 'journal', i: 'inventory', c: 'character', p: 'people', m: 'world' }[e.key.toLowerCase()];
  if (tab) {
    if (menuTab === tab) closeMenu();
    else openMenu(tab);
    return;
  }
  if (!menuTab && /^[1-4]$/.test(e.key)) {
    const b = document.querySelectorAll('#options .option')[Number(e.key) - 1];
    if (b && !b.disabled) b.click();
  }
});

showTitle();
