// The operator's Pro panels: destinations, Stage View setup and speaker requests.
let command, toast, t, state, tab = 'deck', stageBuilt = '', loaded = new Map();
const $ = id => document.getElementById(id);
const icon = name => `<img class="icon" src="../assets/icons/${name}.svg" alt="">`;
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const CONTENTS = [['stage', 'Stage View'], ['slides', 'Slajdovi'], ['notes', 'Notes'], ['logo', 'Logo'], ['black', 'Crno'], ['off', 'Isključeno']];
const STATUS = { ready: 'Spremno', opening: 'Otvara se', connected: 'Povezano', waiting: 'Čeka uređaj', missing: 'Nije priključen', off: 'Isključeno', own: 'Tvoj ekran, vidi se tokom prikaza' };
const PRESETS = [['#0b1020', '#1b2a4a', '#1a2338', '#f6f8fc', '#4c8dff'], ['#111214', '#2a2c31', '#24262b', '#f5f5f5', '#ff8a3d'], ['#f2f5fa', '#dbe4f2', '#ffffff', '#152033', '#2457d6'], ['#06231d', '#0f4a3c', '#123b31', '#f1fbf6', '#3ddc97'], ['#25070f', '#5a1226', '#43121f', '#fff3f4', '#ff5d73'], ['#170b2e', '#3b1d6b', '#2b1750', '#f8f3ff', '#c084fc']];
const COLORS = [['background', 'Pozadina'], ['background2', 'Pozadina 2'], ['card', 'Pločice'], ['text', 'Tekst'], ['accent', 'Akcenat']];
// A field being edited keeps the operator's text while the app updates.
const fill = (input, value) => { if (input && document.activeElement !== input && input.value !== String(value)) input.value = value; };
const run = async (name, payload) => { const result = await command(name, payload); if (result?.ok && result.message) toast(result.message); return result; };

// ---- Previews: the same page the audience or speaker sees, scaled down ----
function attachPreview(box, key) {
  const frame = document.createElement('iframe'); frame.src = 'pro/destination.html'; frame.tabIndex = -1; frame.title = ''; frame.setAttribute('aria-hidden', 'true'); box.append(frame);
  const entry = { frame, box, ready: false, last: '', model: null }; loaded.set(key, entry);
  new ResizeObserver(() => { frame.style.transform = `scale(${box.clientWidth / 1280})`; }).observe(box);
}
const pictures = {};
function show(key, model) {
  const entry = loaded.get(key); if (!entry) return;
  entry.model = model; const text = JSON.stringify(model);
  if (!entry.ready || entry.last === text) return;
  entry.last = text; entry.frame.contentWindow.postMessage({ type: 'model', data: model }, '*');
}
addEventListener('message', event => {
  if (event.data !== 'destination-ready') return;
  for (const entry of loaded.values()) if (entry.frame.contentWindow === event.source) {
    entry.ready = true; entry.last = '';
    for (const [role, data] of Object.entries(pictures)) event.source.postMessage({ type: 'frame', role, data }, '*');
    if (entry.model) { entry.last = JSON.stringify(entry.model); event.source.postMessage({ type: 'model', data: entry.model }, '*'); }
  }
});
function preview(role, data) {
  if (!data) { delete pictures[role]; return; }
  pictures[role] = data;
  for (const entry of loaded.values()) if (entry.ready) entry.frame.contentWindow.postMessage({ type: 'frame', role, data }, '*');
}

// ---- Destinations ----
function renderDestinations(pro) {
  const root = $('pro-destinations');
  if (!root.firstChild) {
    root.innerHTML = `<div class="pro-head"><p id="destination-hint"></p><button class="button secondary" id="pro-identify"></button><label id="rate-label" for="pro-rate"></label><select id="pro-rate"><option value="0"></option><option value="50">50 Hz</option><option value="60">60 Hz</option></select><label class="steady"><input type="checkbox" id="pro-steady"><span></span></label><label id="idle-label"></label><select id="pro-idle"><option value="black"></option><option value="logo"></option></select></div><div class="destinations" id="destination-list"><div class="destination-add" id="destination-add"></div></div>`;
    $('pro-identify').onclick = () => run('pro-identify'); $('pro-rate').onchange = event => run('pro-rate', { rate: event.target.value }); $('pro-steady').onchange = event => run('pro-steady', { steady: event.target.checked }); $('pro-idle').onchange = event => run('pro-idle', { idle: event.target.value });
    $('destination-list').onclick = event => {
      const button = event.target.closest('button'), id = event.target.closest('.destination')?.dataset.id; if (!button) return;
      if (button.dataset.add) { const display = state.displays.find(d => String(d.id) === button.dataset.display); run('pro-destination-add', { kind: button.dataset.add, displayId: display?.id, content: button.dataset.content, name: button.dataset.name }); }
      else if (button.dataset.content) run('pro-destination-update', { id, content: button.dataset.content });
      else if (button.dataset.view) run('pro-view', { id, view: button.dataset.view });
      else if (button.dataset.do) run('pro-' + button.dataset.do, { id });
    };
    $('destination-list').onchange = event => { if (event.target.matches('.name')) run('pro-destination-update', { id: event.target.closest('.destination').dataset.id, name: event.target.value }); };
  }
  $('destination-hint').textContent = pro.serverError || t('{count} od {max} destinacija. Klik na sadržaj menja sliku odmah, i tokom prikaza.', { count: pro.destinations.length, max: pro.max });
  $('pro-identify').textContent = t('Identifikuj ekrane'); $('idle-label').textContent = t('Bez prezentacije'); $('pro-idle').options[0].textContent = t('Crno'); $('pro-idle').options[1].textContent = t('Logo'); fill($('pro-idle'), pro.idle);
  const steady = $('pro-steady').parentElement; steady.hidden = state.platform !== 'darwin'; steady.lastChild.textContent = t('Video bez pauze'); steady.title = t('Video i animacije rade i dok koristiš druge programe. Govornik tada vidi beleške krupnim slovima umesto Presenter View-a.'); $('pro-steady').checked = pro.steady; $('pro-steady').disabled = !!state.live || !!state.busy;
  $('rate-label').textContent = t('Takt slike'); $('pro-rate').options[0].textContent = t('Kao na monitoru'); fill($('pro-rate'), String(pro.rate)); $('pro-rate').disabled = !!state.live || !!state.busy; $('pro-rate').title = t('Izaberi takt kojim radi ostatak video opreme: 50 ili 60 Hz.');
  if (pro.rateMissing) $('destination-hint').textContent = t('Jedan izlaz ne podržava {rate} Hz u ovoj rezoluciji i ostaje na svom taktu.', { rate: pro.rate });
  const list = $('destination-list');
  for (const card of [...list.querySelectorAll('.destination')]) if (!pro.destinations.some(d => d.id === card.dataset.id)) { loaded.delete(card.dataset.id); card.remove(); }
  for (const d of pro.destinations) {
    let card = list.querySelector(`[data-id="${d.id}"]`);
    if (!card) {
      card = document.createElement('article'); card.className = 'destination'; card.dataset.id = d.id;
      card.innerHTML = `<div class="screen"><span class="status"></span></div><div class="destination-body"><div class="destination-title"><input class="name" maxlength="40"><small></small><button class="icon-button" data-do="destination-remove">${icon('trash-2')}</button></div><div class="contents">${CONTENTS.map(([value]) => `<button data-content="${value}"></button>`).join('')}</div><div class="mini"><span></span><button data-view="notes"></button><button data-view="slides"></button></div>${d.kind === 'network' ? '<div class="pairing"><img class="qr" alt="QR"><div><p></p><code></code><button class="button secondary" data-do="copy-link"></button><button class="button secondary" data-do="destination-token"></button></div></div>' : ''}</div>`;
      $('destination-add').before(card); attachPreview(card.querySelector('.screen'), d.id);
    }
    card.dataset.status = d.status; card.querySelector('.status').textContent = t(STATUS[d.status]);
    const name = card.querySelector('.name'); fill(name, d.name); name.setAttribute('aria-label', t('Naziv destinacije'));
    card.querySelector('.destination-title small').textContent = d.kind === 'network' ? t('Uređaj na mreži') : d.kind === 'window' ? t('Prozor') : d.size;
    const remove = card.querySelector('[data-do=destination-remove]'); remove.title = t('Ukloni destinaciju'); remove.setAttribute('aria-label', remove.title);
    for (const [value, label] of CONTENTS) { const button = card.querySelector(`[data-content=${value}]`); button.textContent = t(label); button.setAttribute('aria-pressed', d.content === value); }
    const mini = card.querySelector('.mini'); mini.hidden = d.content !== 'stage'; mini.firstChild.textContent = t('Govornik vidi');
    for (const button of mini.querySelectorAll('button')) { button.textContent = t(button.dataset.view === 'notes' ? 'Beleške' : 'Slajd'); button.setAttribute('aria-pressed', d.view === button.dataset.view); }
    if (d.kind === 'network') {
      const qr = card.querySelector('.qr'); qr.hidden = !d.qr; const source = d.qr && 'data:image/svg+xml,' + encodeURIComponent(d.qr); if (d.qr && qr.src !== source) qr.src = source;
      card.querySelector('.pairing p').textContent = d.link ? t('Skeniraj QR ili otvori {address} na istoj mreži i upiši kod:', { address: d.link.split('/#')[0] }) : t('Računar nije povezan na mrežu.');
      card.querySelector('code').textContent = d.code; card.querySelector('[data-do=copy-link]').textContent = t('Kopiraj link'); card.querySelector('[data-do=destination-token]').textContent = t('Novi kod');
    }
    show(d.id, d.model);
  }
  const used = new Set(pro.destinations.map(d => d.displayId)), full = pro.destinations.length >= pro.max, first = kind => pro.destinations.some(d => d.content === 'slides') ? 'stage' : kind;
  const markup = full ? '' : `<strong>${t('Dodaj destinaciju')}</strong>` + state.displays.filter(d => !used.has(d.id)).map(d => `<button data-add="display" data-display="${d.id}" data-content="${first('slides')}">${icon('monitor')}<span>${escape(d.label)}<small>${d.width} × ${d.height}${d.id === state.routing.controlId ? ' · ' + t('ovde su kontrole') : ''}</small></span></button>`).join('')
    + `<button data-add="network" data-content="stage" data-name="Tablet">${icon('smartphone')}<span>${t('Tablet, telefon ili laptop')}<small>${t('Preko iste mreže, QR kodom')}</small></span></button><button data-add="window" data-content="stage" data-name="${t('Proba')}">${icon('app-window')}<span>${t('Prozor za probu')}<small>${t('Isprobaj Stage na ovom ekranu')}</small></span></button>`;
  $('destination-add').hidden = full; if ($('destination-add').dataset.markup !== markup) { $('destination-add').dataset.markup = markup; $('destination-add').innerHTML = markup; }
}

// ---- Stage View setup ----
function pickFile(accept) { return new Promise(resolve => { const input = document.createElement('input'); input.type = 'file'; input.accept = accept; input.onchange = () => resolve(input.files[0]); input.click(); }); }
const readData = blob => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(reader.error); reader.readAsDataURL(blob); });
async function importImage(file, field, id) {
  if (!file) return;
  const limit = { photo: 1000, logo: 1200, backgroundImage: 2560 }[field];
  const image = new Image(), url = URL.createObjectURL(file);
  try {
    image.src = url; await image.decode();
    const width = image.naturalWidth || 800, height = image.naturalHeight || 800, scale = Math.min(1, limit / Math.max(width, height));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    await run('pro-asset', { field, id, data: field === 'logo' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', .88) });
  } catch { await run('pro-asset', { field, id, path: window.stage.filePath(file) }); }
  finally { URL.revokeObjectURL(url); }
}
const stagePatch = patch => run('pro-stage', { patch });
const field = (label, control, hint = '') => `<label class="field"><span>${t(label)}${hint ? `<small>${t(hint)}</small>` : ''}</span>${control}</label>`;
const options = list => list.map(([value, label]) => `<option value="${value}">${t(label)}</option>`).join('');
function buildStage() {
  loaded.delete('stage');
  $('pro-stage').innerHTML = `<div class="stage-layout"><div>
    <div class="box"><h3>${t('Govornici')} <span id="speaker-count"></span><button class="button secondary" id="speakers-import">${t('Dodaj iz prezentacija')}</button><button class="button primary" id="speaker-add">${icon('plus')}${t('Dodaj govornika')}</button></h3><div id="speakers"></div></div>
    <div class="box"><h3>${t('Šta govornik sme')}</h3>
      ${field('Pokretanje prezentacije', `<select data-stage="access">${options([['request', 'Uz moje odobrenje'], ['direct', 'Samostalno'], ['view', 'Samo ja puštam']])}</select>`, 'Ti uvek možeš da prekineš, zameniš ili zaključaš.')}
      ${field('Sam menja slajdove', '<input type="checkbox" data-stage="navigation">')}${field('Sam završava prezentaciju', '<input type="checkbox" data-stage="finish">')}${field('Bira beleške ili slajd', '<input type="checkbox" data-stage="viewChoice">')}
      ${field('Početni prikaz', `<select data-stage="defaultView">${options([['notes', 'Beleške'], ['slides', 'Slajd']])}</select>`)}
      ${field('Izgled beleški', `<select data-stage="notesStyle">${options([['presenter', 'PowerPoint Presenter View'], ['text', 'Krupan tekst']])}</select>`, 'Presenter View na Macu traži isključen „Video bez pauze“ u Destinacijama, a na Windowsu dva izlazna monitora. Inače se prikazuje krupan tekst.')}
    </div></div>
    <div class="side"><div class="screen" id="stage-preview"></div>
    <div class="box"><h3>${t('Izgled')}</h3><div class="presets">${PRESETS.map((p, i) => `<button data-preset="${i}" aria-label="${t('Tema {number}', { number: i + 1 })}"></button>`).join('')}</div>
      <div class="colors">${COLORS.map(([key, label]) => `<label><input type="color" data-theme-field="${key}">${t(label)}</label>`).join('')}</div>
      ${field('Naslov', '<input data-stage="title" maxlength="80">')}${field('Podnaslov', '<input data-stage="subtitle" maxlength="120">')}
      ${field('Font', `<select data-theme-field="font"><option value="inter">Inter</option><option value="system">System</option><option value="arial">Arial</option><option value="georgia">Georgia</option><option value="verdana">Verdana</option><option value="trebuchet">Trebuchet</option><option value="custom">${t('Moj font')}</option></select>`)}
      ${field('Zaobljenost', '<input type="range" min="0" max="40" data-theme-field="radius">')}${field('Prikaži sat', '<input type="checkbox" data-theme-field="showClock">')}
      ${['logo', 'backgroundImage', 'fontFile'].map((key, i) => `<div class="field"><span>${t(['Logo', 'Slika pozadine', 'Moj font'][i])}</span><div class="files"><button class="button secondary" data-pick="${key}">${icon('upload')}${t('Izaberi')}</button><button class="button secondary" data-clear="${key}" aria-label="${t('Ukloni')}">${icon('x')}</button></div></div>`).join('')}
    </div></div></div>`;
  for (const button of $('pro-stage').querySelectorAll('[data-preset]')) { const p = PRESETS[button.dataset.preset]; button.style.background = `linear-gradient(145deg,${p[0]},${p[1]})`; button.style.setProperty('--dot', p[4]); }
  attachPreview($('stage-preview'), 'stage');
  $('speaker-add').onclick = async () => { const result = await run('pro-speaker-add', { speaker: { name: t('Govornik {number}', { number: state.pro.stage.speakers.length + 1 }) } }); if (result?.ok) { const input = document.querySelector(`[data-speaker="${result.id}"] [data-field=name]`); input?.focus(); input?.select(); } };
  $('speakers-import').onclick = () => run('pro-speakers-from-slots');
  const people = $('speakers'), owner = event => event.target.closest('[data-speaker]')?.dataset.speaker;
  people.onchange = event => { if (event.target.dataset.field) run('pro-speaker-update', { id: owner(event), patch: { [event.target.dataset.field]: event.target.value } }); };
  people.onkeydown = event => { if (event.key === 'Enter' && event.target.matches('input')) event.target.blur(); };
  people.onclick = async event => {
    const action = event.target.closest('[data-do]')?.dataset.do, id = owner(event); if (!action) return;
    const index = state.pro.stage.speakers.findIndex(s => s.id === id);
    if (action === 'photo') importImage(await pickFile('image/*,.heic,.heif'), 'photo', id);
    if (action === 'clear') run('pro-asset', { field: 'photo', id }); if (action === 'remove') run('pro-speaker-remove', { id });
    if (action === 'up' || action === 'down') run('pro-speaker-move', { id, to: index + (action === 'up' ? -1 : 1) });
  };
  people.ondragover = event => { if (owner(event)) { event.preventDefault(); event.stopPropagation(); } };
  people.ondrop = event => { const id = owner(event), file = event.dataTransfer.files[0]; event.preventDefault(); event.stopPropagation(); if (id && file) importImage(file, 'photo', id); };
  $('pro-stage').onchange = event => {
    const input = event.target, value = input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value;
    if (input.dataset.stage) stagePatch({ [input.dataset.stage]: value });
    if (input.dataset.themeField === 'font' && value === 'custom' && !state.pro.stage.theme.fontFile) return pickFont();
    if (input.dataset.themeField) stagePatch({ theme: { [input.dataset.themeField]: value } });
  };
  const pickFont = async () => { const file = await pickFile('.ttf,.otf,.woff,.woff2'); if (file) await run('pro-asset', { field: 'fontFile', data: await readData(new Blob([file], { type: 'font/any' })) }); };
  $('pro-stage').addEventListener('click', async event => {
    const button = event.target.closest('[data-preset],[data-pick],[data-clear]'); if (!button) return;
    const { preset, pick, clear } = button.dataset;
    if (preset) stagePatch({ theme: Object.fromEntries(COLORS.map(([key], i) => [key, PRESETS[preset][i]])) });
    if (pick) pick === 'fontFile' ? pickFont() : importImage(await pickFile('image/*,.heic,.heif,.svg'), pick);
    if (clear) run('pro-asset', { field: clear });
  });
}
function renderStage(pro) {
  if (stageBuilt !== state.language) { stageBuilt = state.language; buildStage(); }
  const { stage } = pro, slots = state.current.slots.filter(Boolean);
  $('speaker-count').textContent = `${stage.speakers.length} / ${pro.maxSpeakers}`; $('speaker-add').disabled = stage.speakers.length >= pro.maxSpeakers;
  $('speakers-import').disabled = stage.speakers.length >= pro.maxSpeakers || !slots.some(slot => !stage.speakers.some(s => s.slotId === slot.id));
  const people = $('speakers');
  if (!stage.speakers.length) people.innerHTML = `<div class="empty-people">${t('Dodaj od 1 do 12 ljudi. Svako dobija svoju pločicu na Stage ekranu i bira svoju prezentaciju.')}</div>`; else people.querySelector('.empty-people')?.remove();
  for (const row of [...people.querySelectorAll('[data-speaker]')]) if (!stage.speakers.some(s => s.id === row.dataset.speaker)) row.remove();
  const choices = `<option value="">${t('Izaberi prezentaciju')}</option>` + slots.map(slot => `<option value="${slot.id}">${escape(slot.name)}</option>`).join('');
  stage.speakers.forEach((speaker, index) => {
    let row = people.querySelector(`[data-speaker="${speaker.id}"]`);
    if (!row) {
      row = document.createElement('div'); row.className = 'speaker'; row.dataset.speaker = speaker.id;
      row.innerHTML = `<button class="photo" data-do="photo">${icon('image')}</button><input data-field="name" maxlength="60"><input data-field="role" maxlength="80"><div class="tools"><button class="icon-button" data-do="up">${icon('chevron-left')}</button><input type="color" data-field="color"><button class="icon-button" data-do="down">${icon('chevron-right')}</button><button class="icon-button" data-do="remove">${icon('trash-2')}</button></div><select data-field="slotId"></select><button class="button secondary" data-do="clear"></button>`;
      people.append(row);
    }
    if (people.children[index] !== row) people.insertBefore(row, people.children[index]);
    const q = selector => row.querySelector(selector), photo = q('.photo');
    photo.classList.toggle('set', !!speaker.photo); photo.style.backgroundImage = speaker.photo ? `url("${pro.assets}${speaker.photo}")` : ''; photo.title = t('Dodaj sliku (klik ili prevuci)'); photo.setAttribute('aria-label', photo.title);
    fill(q('[data-field=name]'), speaker.name); q('[data-field=name]').placeholder = t('Ime i prezime'); fill(q('[data-field=role]'), speaker.role); q('[data-field=role]').placeholder = t('Funkcija ili tema (opciono)');
    const select = q('select'); if (select.dataset.choices !== choices) { select.dataset.choices = choices; select.innerHTML = choices; }
    const slot = slots.some(x => x.id === speaker.slotId) ? speaker.slotId : ''; select.value = slot; select.classList.toggle('unset', !slot); select.setAttribute('aria-label', t('Prezentacija'));
    fill(q('[type=color]'), speaker.color || stage.theme.card); q('[type=color]').title = t('Boja pločice');
    for (const [action, label] of [['up', 'Pomeri ranije'], ['down', 'Pomeri kasnije'], ['remove', 'Ukloni govornika']]) { q(`[data-do=${action}]`).title = t(label); q(`[data-do=${action}]`).setAttribute('aria-label', t(label)); }
    q('[data-do=up]').disabled = index === 0; q('[data-do=down]').disabled = index === stage.speakers.length - 1;
    const clear = q('[data-do=clear]'); clear.textContent = t(speaker.photo ? 'Ukloni sliku' : 'Bez slike, samo ime'); clear.disabled = !speaker.photo;
  });
  for (const input of $('pro-stage').querySelectorAll('[data-stage]')) if (input.type === 'checkbox') input.checked = stage[input.dataset.stage]; else fill(input, stage[input.dataset.stage]);
  $('pro-stage').querySelector('[data-stage=title]').placeholder = state.current.name;
  for (const input of $('pro-stage').querySelectorAll('[data-theme-field]')) if (input.type === 'checkbox') input.checked = stage.theme[input.dataset.themeField]; else fill(input, stage.theme[input.dataset.themeField]);
  for (const button of $('pro-stage').querySelectorAll('[data-preset]')) button.setAttribute('aria-pressed', COLORS.every(([key], i) => stage.theme[key] === PRESETS[button.dataset.preset][i]));
  for (const button of $('pro-stage').querySelectorAll('[data-clear]')) button.disabled = !stage.theme[button.dataset.clear];
  show('stage', pro.preview);
}

function open(next) { tab = next; document.body.dataset.tab = tab; if (state) renderPro(state); }
export function renderPro(next) {
  state = next; const pro = state.pro || { enabled: false };
  document.body.classList.toggle('pro', pro.enabled); document.body.dataset.tab = pro.enabled ? tab : 'deck';
  $('pro-toggle').checked = pro.enabled; $('pro-toggle').disabled = !!state.live || state.busy;
  $('pro-bar').hidden = !pro.enabled; $('pro-request').hidden = !pro.request; $('pro-destinations').hidden = !pro.enabled || tab !== 'destinations'; $('pro-stage').hidden = !pro.enabled || tab !== 'stage';
  if (!pro.enabled) return;
  for (const button of $('pro-tabs').children) button.setAttribute('aria-pressed', button.dataset.tab === tab);
  $('destination-count').textContent = `${pro.destinations.length}/${pro.max}`;
  for (const [id, on] of [['pro-lock', pro.locked], ['pro-blackout', pro.blackout]]) { $(id).classList.toggle('on', on); $(id).setAttribute('aria-pressed', on); }
  $('pro-lock').lastElementChild.textContent = t(pro.locked ? 'Otključaj Stage' : 'Zaključaj Stage'); $('pro-blackout').lastElementChild.textContent = t(pro.blackout ? 'Vrati sliku publici' : 'Zatamni publiku');
  for (const id of ['pro-lock', 'pro-blackout']) $(id).title = $(id).lastElementChild.textContent;
  fill($('pro-message-text'), pro.message); $('pro-message').classList.toggle('on', !!pro.message); $('pro-message-clear').hidden = !pro.message;
  if (pro.request) { $('pro-request-name').textContent = t('{name} želi da počne', { name: pro.request.name }); $('pro-request-deck').textContent = pro.request.deck + (state.live ? ' · ' + t('zamenjuje: {name}', { name: state.live.name }) : ''); $('pro-approve').disabled = state.busy; }
  if (tab === 'destinations') renderDestinations(pro);
  if (tab === 'stage') renderStage(pro);
}
export function initPro(api) {
  ({ command, toast } = api); t = api.translate; document.body.dataset.tab = 'deck';
  $('pro-toggle').onchange = async event => { const enabled = event.target.checked, result = await run('pro-enable', { enabled }); if (!result.ok) event.target.checked = !enabled; else open(enabled ? 'destinations' : 'deck'); };
  $('pro-tabs').onclick = event => { const next = event.target.closest('[data-tab]')?.dataset.tab; if (next) open(next); };
  $('pro-lock').onclick = () => run('pro-lock'); $('pro-blackout').onclick = () => run('pro-blackout');
  $('pro-message').onsubmit = event => { event.preventDefault(); $('pro-message-text').blur(); run('pro-message', { text: $('pro-message-text').value }); };
  $('pro-message-clear').onclick = () => { $('pro-message-text').value = ''; run('pro-message', { text: '' }); };
  $('pro-approve').onclick = () => run('pro-approve', { id: state.pro.request.id }); $('pro-deny').onclick = () => run('pro-deny');
  window.stage.onProPreview(preview);
}
initPro.open = open;
