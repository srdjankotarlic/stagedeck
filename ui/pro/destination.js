// One page for every destination: a monitor or window opened by StageDeck, a
// device on the local network, and the small previews in the operator's window.
import { bestGrid, initials, readable } from './grid.js';
const $ = id => document.getElementById(id);
const FONTS = { inter: 'Inter', system: 'system-ui', arial: 'Arial', georgia: 'Georgia', verdana: 'Verdana', trebuchet: '"Trebuchet MS"', custom: 'StageCustom' };
let model = null, send = () => {}, sheet = null, offset = 0, zoom = 1, showPeople = false, speakerLive = '', fontFile = '', messageId = 0, embedded = false;
const images = {}, decoding = {}, queued = {};
const s = (key, values = {}) => (model?.strings[key] || key).replace(/\{(\w+)\}/g, (token, name) => values[name] ?? token);
const make = (tag, className, text) => { const node = document.createElement(tag); if (className) node.className = className; if (text !== undefined) node.textContent = text; return node; };
const act = (type, extra = {}) => send({ type, ...extra });

// ---- Pictures: one for every screen refresh ----
// They arrive a little unevenly. Up to two wait for their turn, so video keeps
// its rhythm; older ones are dropped, so slides are never late.
const ready = {};
function nextPicture(role) {
  const line = ready[role]; line.timer = clearTimeout(line.timer);
  if (line.frame) cancelAnimationFrame(line.frame); line.frame = 0;
  const bitmap = line.shift(); if (!bitmap) return;
  images[role]?.close(); images[role] = bitmap; draw();
  if (line.length) schedule(role);
}
function schedule(role) {
  const line = ready[role]; if (line.frame) return;
  line.frame = requestAnimationFrame(() => { line.frame = 0; nextPicture(role); });
  line.timer = setTimeout(() => nextPicture(role), 120); // a hidden window has no refresh
}
async function frame(role, data) {
  if (decoding[role]) { (queued[role] ||= []).push(data); if (queued[role].length > 2) queued[role].shift(); return; }
  decoding[role] = true;
  try {
    const bitmap = await createImageBitmap(new Blob([data], { type: 'image/jpeg' }));
    const line = ready[role] ||= []; line.push(bitmap); if (line.length > 2) line.shift().close(); schedule(role);
  } catch { /* The next picture replaces a damaged one. */ }
  decoding[role] = false;
  if (queued[role]?.length) frame(role, queued[role].shift());
}
function paint(canvas, image) {
  if (!image) { canvas.width = 16; canvas.height = 9; return; }
  if (canvas.width !== image.width || canvas.height !== image.height) { canvas.width = image.width; canvas.height = image.height; }
  // A pixel of rounding must not leave a black line beside the slide.
  if (canvas.id === 'full') canvas.style.objectFit = Math.abs(image.width / image.height / (innerWidth / innerHeight) - 1) < .005 ? 'fill' : '';
  canvas.getContext('2d').drawImage(image, 0, 0);
}
function view() { return model.content === 'stage' ? model.stage.view : model.content; }
function presenter() { return view() === 'notes' && model.frames.notes && model.notes.style === 'presenter'; }
function draw() {
  if (!model) return;
  const screen = document.body.dataset.screen, role = presenter() ? 'notes' : 'slides';
  if (screen === 'output') paint($('full'), model.frames[role] && images[role]);
  if (screen === 'view') {
    paint($('main'), model.frames[role] && images[role]);
    const next = view() === 'notes' && !presenter() && model.frames.next && images.next;
    $('next-picture').hidden = !next; if (next) paint($('next'), next);
  }
}

// ---- Look ----
function applyTheme() {
  const theme = model.theme, root = document.documentElement.style;
  const set = { '--bg': theme.background, '--bg2': theme.background2, '--card': theme.card, '--text': theme.text, '--accent': theme.accent, '--on-accent': readable(theme.accent), '--on-card': readable(theme.card), '--radius': theme.radius + 'px', '--font': FONTS[theme.font] };
  for (const [key, value] of Object.entries(set)) root.setProperty(key, value);
  if (theme.font === 'custom' && theme.fontFile !== fontFile) {
    fontFile = theme.fontFile;
    new FontFace('StageCustom', `url("${model.assets}${fontFile}")`).load().then(font => { document.fonts.add(font); layout(); }).catch(() => {});
  }
  $('backdrop').classList.toggle('image', !!theme.backgroundImage);
  $('backdrop').style.backgroundImage = theme.backgroundImage ? `url("${model.assets}${theme.backgroundImage}")` : '';
  for (const id of ['logo', 'standby-logo']) { const url = theme.logo && model.assets + theme.logo; $(id).hidden = !url; if (url && $(id).getAttribute('src') !== url) $(id).src = url; }
}

// ---- Screens ----
function screenFor() {
  if (['slides', 'notes'].includes(model.content)) return !model.live && !model.frames.slides && !model.frames.notes ? 'standby' : model.content === 'notes' && !presenter() ? 'view' : 'output';
  if (model.content !== 'stage') return 'standby';
  return model.live && !showPeople ? 'view' : 'people';
}
function render(next) {
  // An old notice must not stay over a new situation.
  if (model && ((model.live?.name !== next.live?.name) || model.stage?.pendingId !== next.stage?.pendingId && next.stage?.pendingId)) $('toast').hidden = true;
  model = next;
  if (next.now) offset = next.now - Date.now();
  document.documentElement.lang = model.language === 'sr' ? 'sr-Latn' : 'en';
  const stage = model.stage;
  if (!model.live || stage?.speakerId !== speakerLive) showPeople = false;
  speakerLive = stage?.speakerId || '';
  if (sheet?.type === 'choose' && (stage?.locked || !stage?.speakers.some(x => x.id === sheet.id && x.ready) || stage.speakerId === sheet.id || stage.loadingId === sheet.id)) sheet = null;
  if (sheet?.type === 'finish' && !stage?.canFinish) sheet = null;
  applyTheme();
  document.body.classList.toggle('dark', !!model.dark); requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('started')));
  if (stage && !stage.speakerId) { zoom = 1; $('notes').style.setProperty('--zoom', 1); }
  const screen = screenFor();
  document.body.dataset.screen = screen;
  $('stage').hidden = !['view', 'people'].includes(screen); $('output').hidden = screen !== 'output'; $('standby').hidden = screen !== 'standby';
  $('standby-logo').style.visibility = model.content === 'logo' || model.idle === 'logo' && ['slides', 'notes'].includes(model.content) ? '' : 'hidden';
  $('controls').hidden = !model.controls;
  $('title').textContent = model.title; $('subtitle').textContent = stage?.locked ? s('Operator je zaključao Stage.') : model.subtitle || (screen === 'people' && stage?.speakers.length ? s(stage.access === 'view' ? 'Operator bira prezentaciju' : 'Izaberi svoje ime') : '');
  $('stage').classList.toggle('presenter', screen === 'view' && (presenter() || view() === 'slides'));
  $('message').hidden = !stage?.message; if (stage?.message) { $('message').textContent = stage.message.text; if (stage.message.id !== messageId) { messageId = stage.message.id; $('message').style.animation = 'none'; void $('message').offsetWidth; $('message').style.animation = ''; } }
  renderPeople(screen); renderView(screen); renderSheet(); draw(); layout(); tick();
}
function renderPeople(screen) {
  $('grid').hidden = screen !== 'people'; if (screen !== 'people') return;
  const stage = model.stage;
  $('grid').replaceChildren(...stage.speakers.map(speaker => {
    const live = stage.speakerId === speaker.id, pending = stage.pendingId === speaker.id;
    const tile = make('button', ['tile', speaker.photo ? 'photo' : 'plain', live && 'live', pending && 'pending', !speaker.ready && 'unready'].filter(Boolean).join(' '));
    tile.dataset.speaker = speaker.id;
    if (speaker.color) { tile.style.setProperty('--tile', speaker.color); tile.style.setProperty('--on-card', readable(speaker.color)); }
    if (speaker.photo) { const face = make('span', 'face'); face.style.backgroundImage = `url("${model.assets}${speaker.photo}")`; tile.append(face); }
    const text = make('span', 'text'); text.append(make('span', 'name', speaker.name)); if (speaker.role) text.append(make('span', 'role', speaker.role)); tile.append(text);
    if (live) tile.append(make('span', 'badge', s('Uživo'))); else if (!speaker.ready) tile.append(make('span', 'badge', s('Bez prezentacije')));
    tile.disabled = !speaker.ready || stage.locked || stage.access === 'view' && !live;
    tile.onclick = () => { if (live) { showPeople = false; render(model); } else { sheet = { type: 'choose', id: speaker.id, view: stage.view }; renderSheet(); } };
    return tile;
  }));
}
function layout() {
  if (document.body.dataset.screen !== 'people' || !model.stage.speakers.length) return;
  const gap = Math.max(10, Math.min(innerWidth, innerHeight) * .026), box = $('grid').getBoundingClientRect();
  const grid = bestGrid(model.stage.speakers.length, box.width, box.height, gap);
  $('grid').style.gap = gap + 'px'; $('grid').style.padding = `0 ${Math.max(0, (box.width - grid.columns * grid.width - (grid.columns - 1) * gap) / 2 - 1)}px`;
  for (const tile of $('grid').children) { tile.style.width = grid.width + 'px'; tile.style.height = grid.height + 'px'; tile.style.setProperty('--size', Math.min(grid.width, grid.height * .95) + 'px'); }
}
function renderView(screen) {
  $('view').hidden = screen !== 'view'; $('bar').hidden = screen !== 'view' || model.content !== 'stage';
  if (screen !== 'view') return;
  // A PDF has no notes: its current and next page use the whole screen.
  const pages = view() === 'notes' && model.live?.kind === 'pdf', text = view() === 'notes' && !presenter() && !pages, stage = model.stage;
  $('view').classList.toggle('pages', pages);
  $('notes').hidden = !text; $('text-size').hidden = !text;
  const notes = model.notes.text || s('Nema beležaka za ovaj slajd.');
  if ($('notes').textContent !== notes) { $('notes').textContent = notes; $('notes').scrollTop = 0; }
  $('notes').classList.toggle('empty', !model.notes.text);
  $('next-label').textContent = s('Sledeći');
  if (!stage) return;
  $('switch').hidden = !stage.viewChoice;
  for (const button of $('switch').children) { button.textContent = s(button.dataset.view === 'notes' ? 'Beleške' : 'Slajd'); button.setAttribute('aria-pressed', button.dataset.view === stage.view); }
  $('text-size').children[0].ariaLabel = s('Manja slova'); $('text-size').children[1].ariaLabel = s('Veća slova');
  $('counter').textContent = model.live?.slide ? model.live.total ? `${model.live.slide} / ${model.live.total}` : model.live.slide : '';
  $('people').textContent = s('Govornici'); $('people').hidden = !stage.speakers.length || stage.access === 'view';
  $('finish').textContent = s('Završi'); $('finish').hidden = !stage.canFinish;
  $('previous').hidden = $('next-slide').hidden = !stage.canNavigate; $('previous').ariaLabel = s('Prethodni'); $('next-slide').ariaLabel = s('Sledeći');
  $('led').hidden = stage.canNavigate; $('led').textContent = s('Operator vodi slajdove');
}
function renderSheet() {
  const stage = model?.stage, box = $('sheet').firstElementChild;
  const type = stage?.loadingId ? 'loading' : stage?.pendingId ? 'pending' : sheet?.type;
  $('sheet').hidden = !type; if (!type) { box.dataset.key = ''; return; }
  const key = JSON.stringify([type, sheet, stage.pendingId, stage.loadingId, model.language]); if (box.dataset.key === key) return; box.dataset.key = key;
  const speaker = stage.speakers.find(x => x.id === (type === 'loading' ? stage.loadingId : type === 'pending' ? stage.pendingId : type === 'finish' ? stage.speakerId : sheet.id));
  const actions = make('div', 'actions'), button = (text, primary, run) => { const b = make('button', primary ? 'primary' : '', text); b.onclick = run; actions.append(b); return b; };
  const close = () => { sheet = null; renderSheet(); };
  if (type === 'loading' || type === 'pending') {
    const wait = make('div', 'wait'); wait.append(make('div', 'spinner'), make('h2', '', s(type === 'loading' ? 'Prezentacija se otvara' : 'Čeka se odobrenje operatora')), make('p', '', speaker?.name || ''));
    if (type === 'pending') button(s('Otkaži'), false, () => act('cancel'));
    box.replaceChildren(wait, ...(type === 'pending' ? [actions] : [])); return;
  }
  if (type === 'finish') { button(s('Nazad'), false, close); button(s('Da, završi'), true, () => { close(); act('finish'); }); box.replaceChildren(make('h2', '', s('Završi prezentaciju?')), actions); return; }
  const person = make('div', 'person'), avatar = make('div', 'avatar', speaker.photo ? '' : initials(speaker.name)), words = make('div');
  if (speaker.photo) avatar.style.backgroundImage = `url("${model.assets}${speaker.photo}")`;
  words.append(make('h2', '', speaker.name), make('p', '', speaker.deck)); person.append(avatar, words);
  const parts = [person];
  if (stage.viewChoice) {
    const choices = make('div', 'choices');
    for (const [value, title, detail] of [['notes', 'Beleške', 'Beleške i sledeći slajd'], ['slides', 'Slajd', 'Samo slajd, preko celog ekrana']]) {
      const choice = make('button', 'choice'); choice.dataset.choice = value; choice.setAttribute('aria-pressed', sheet.view === value);
      choice.append(make('i'), make('strong', '', s(title)), make('span', '', s(detail))); choice.onclick = () => { sheet.view = value; renderSheet(); }; choices.append(choice);
    }
    parts.push(make('h3', '', s('Šta želiš da vidiš?')), choices);
  }
  button(s('Nazad'), false, close);
  button(s(stage.access === 'direct' && !model.live ? 'Počni' : 'Zatraži početak'), true, () => { const { id, view } = sheet; close(); act('choose', { speakerId: id, view }); }).dataset.start = '';
  box.replaceChildren(...parts, actions);
}
function tick() {
  const now = Date.now() + offset;
  $('clock').hidden = !model?.theme.showClock; $('clock').textContent = new Date(now).toLocaleTimeString(model?.language === 'sr' ? 'sr-RS' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  const seconds = model?.elapsed ? Math.max(0, Math.floor((now - model.elapsed) / 1000)) : 0;
  $('elapsed').textContent = model?.elapsed ? `${seconds >= 3600 ? Math.floor(seconds / 3600) + ':' : ''}${String(Math.floor(seconds % 3600 / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}` : '';
}
let toastTimer;
function toast(text) { $('toast').textContent = text; $('toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4500); }
function receive(type, data) { if (type === 'model') render(data); if (type === 'notice') toast(data); }

setInterval(tick, 1000); addEventListener('resize', layout); $('logo').onload = layout;
$('switch').onclick = event => { const view = event.target.closest('[data-view]')?.dataset.view; if (view) act('view', { view }); };
$('text-size').onclick = event => { const size = Number(event.target.closest('[data-size]')?.dataset.size); if (size) { zoom = Math.max(.6, Math.min(2.2, zoom + size * .15)); $('notes').style.setProperty('--zoom', zoom); } };
$('previous').onclick = () => act('previous'); $('next-slide').onclick = () => act('next');
$('people').onclick = () => { showPeople = true; render(model); }; $('finish').onclick = () => { sheet = { type: 'finish' }; renderSheet(); };
$('sheet').onclick = event => { if (event.target === $('sheet') && sheet) { sheet = null; renderSheet(); } };
$('controls').onclick = () => window.destination?.controls();
document.addEventListener('contextmenu', event => event.preventDefault());
let pointerTimer; document.addEventListener('mousemove', () => { document.body.classList.add('pointer'); clearTimeout(pointerTimer); pointerTimer = setTimeout(() => document.body.classList.remove('pointer'), 2200); });
// Clickers send page keys.
document.addEventListener('keydown', event => {
  if (embedded || !model || event.target.tagName === 'INPUT') return;
  const forward = ['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(event.key), back = ['ArrowLeft', 'ArrowUp', 'PageUp'].includes(event.key);
  if (event.key === 'Escape' && sheet) { sheet = null; renderSheet(); return; }
  if (event.target.closest?.('button') && event.key === ' ') return;
  if ((forward || back) && model.live && !sheet) { event.preventDefault(); act(forward ? 'next' : 'previous'); }
});

// ---- Connection ----
if (window.destination) {
  send = action => window.destination.action(action);
  window.destination.onMessage(receive); window.destination.onFrame(frame); window.destination.ready();
} else if (parent !== window) {
  embedded = true; document.body.classList.add('embedded');
  addEventListener('message', event => { if (event.source !== parent) return; if (event.data?.type === 'frame') frame(event.data.role, event.data.data); else receive(event.data?.type, event.data?.data); });
  parent.postMessage('destination-ready', '*');
} else {
  let token = location.hash.slice(1) || sessionStorage.getItem('stagedeck-code') || '', retry = 500, socket;
  const pair = text => { $('pair').hidden = false; $('offline').hidden = true; if (text) $('pair-text').textContent = text; $('pair-code').focus(); };
  const serbian = navigator.language?.toLowerCase().startsWith('sr');
  const words = serbian ? { enter: 'Upiši kod koji ti je dao StageDeck operator.', wrong: 'Kod više ne važi. Zatraži novi od operatora.', other: 'Ovaj link je otvoren na drugom uređaju. Poveži se ponovo da ga koristiš ovde.', connect: 'Poveži', lost: 'Veza je prekinuta, povezujem…' }
    : { enter: 'Enter the code from the StageDeck operator.', wrong: 'This code no longer works. Ask the operator for a new one.', other: 'This link is open on another device. Connect again to use it here.', connect: 'Connect', lost: 'Connection lost, reconnecting…' };
  $('pair-text').textContent = words.enter; $('pair-form').querySelector('button').textContent = words.connect; $('offline').lastElementChild.textContent = words.lost;
  const connect = () => {
    if (!token) return pair();
    $('pair').hidden = true;
    socket = new WebSocket(`ws://${location.host}/live`); socket.binaryType = 'arraybuffer';
    let known = false;
    socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', token }));
    socket.onmessage = event => {
      if (!known) { known = true; retry = 500; sessionStorage.setItem('stagedeck-code', token); $('offline').hidden = true; }
      if (typeof event.data === 'string') { const message = JSON.parse(event.data); receive(message.type, message.data); }
      else frame(['', 'slides', 'notes', 'next'][new Uint8Array(event.data, 0, 1)[0]], event.data.slice(1));
    };
    socket.onclose = event => {
      if (event.code === 4401) { token = ''; sessionStorage.removeItem('stagedeck-code'); return pair(words.wrong); }
      if (event.code === 4409) return pair(words.other);
      $('offline').hidden = false; setTimeout(connect, retry); retry = Math.min(5000, retry * 1.6);
    };
  };
  send = action => { if (socket?.readyState === 1) socket.send(JSON.stringify({ type: 'action', action })); };
  $('pair-form').onsubmit = event => { event.preventDefault(); token = $('pair-code').value.toUpperCase().replace(/[^2-9A-Z]/g, '') || token; connect(); };
  // Tablets hide browser bars only after a tap.
  document.addEventListener('click', () => { if (matchMedia('(pointer:coarse)').matches && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); }, { once: true });
  addEventListener('hashchange', () => { token = location.hash.slice(1); socket?.close(); });
  connect();
}
