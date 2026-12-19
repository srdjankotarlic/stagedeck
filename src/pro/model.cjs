// Pro mode rules and data. No Electron here, so every decision is unit tested.
const crypto = require('node:crypto');

const MAX_DESTINATIONS = 10;
const MAX_SPEAKERS = 12;
const CONTENTS = ['stage', 'slides', 'notes', 'logo', 'black', 'off'];
const KINDS = ['display', 'network', 'window'];
const ACCESS = ['request', 'direct', 'view'];
const VIEWS = ['notes', 'slides'];
const FONTS = ['inter', 'system', 'arial', 'georgia', 'verdana', 'trebuchet', 'custom'];
const ASSET_FIELDS = ['logo', 'backgroundImage', 'fontFile'];
const DEFAULT_THEME = {
  background: '#0b1020', background2: '#1b2a4a', card: '#1a2338', text: '#f6f8fc', accent: '#4c8dff',
  font: 'inter', radius: 18, showClock: true, logo: '', backgroundImage: '', fontFile: ''
};
const COLORS = ['background', 'background2', 'card', 'text', 'accent'];

const clean = (value, length) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, length) : '';
const assetId = value => typeof value === 'string' && /^[0-9a-f-]{36}\.(jpg|png|font)$/.test(value) ? value : '';
const color = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
// Easy to read aloud and type: no 0/O, 1/I/L. 12 characters carry about 59 bits.
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newToken = () => Array.from({ length: 12 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');

function cleanTheme(value = {}, base = DEFAULT_THEME) {
  const theme = { ...base };
  for (const key of COLORS) if (value[key] !== undefined) theme[key] = color(value[key], theme[key]);
  if (FONTS.includes(value.font)) theme.font = value.font;
  if (Number.isFinite(value.radius)) theme.radius = Math.max(0, Math.min(40, Math.round(value.radius)));
  if (typeof value.showClock === 'boolean') theme.showClock = value.showClock;
  for (const key of ASSET_FIELDS) if (value[key] !== undefined) theme[key] = assetId(value[key]);
  if (theme.font === 'custom' && !theme.fontFile) theme.font = 'inter';
  return theme;
}

function cleanSpeaker(value = {}, base = {}) {
  const speaker = { id: base.id || crypto.randomUUID(), name: '', role: '', photo: '', slotId: '', color: '', ...base };
  if (value.name !== undefined) speaker.name = clean(value.name, 60);
  if (value.role !== undefined) speaker.role = clean(value.role, 80);
  if (value.photo !== undefined) speaker.photo = assetId(value.photo);
  if (value.slotId !== undefined) speaker.slotId = typeof value.slotId === 'string' ? value.slotId.slice(0, 60) : '';
  if (value.color !== undefined) speaker.color = color(value.color, '');
  return speaker;
}

const STAGE_DEFAULTS = { title: '', subtitle: '', access: 'request', navigation: true, finish: true, viewChoice: true, defaultView: 'notes', notesStyle: 'presenter' };
function cleanStage(value = {}, base = {}) {
  const stage = { ...STAGE_DEFAULTS, speakers: [], theme: { ...DEFAULT_THEME }, ...base };
  if (value.title !== undefined) stage.title = clean(value.title, 80);
  if (value.subtitle !== undefined) stage.subtitle = clean(value.subtitle, 120);
  if (ACCESS.includes(value.access)) stage.access = value.access;
  for (const key of ['navigation', 'finish', 'viewChoice']) if (typeof value[key] === 'boolean') stage[key] = value[key];
  if (VIEWS.includes(value.defaultView)) stage.defaultView = value.defaultView;
  if (['presenter', 'text'].includes(value.notesStyle)) stage.notesStyle = value.notesStyle;
  if (value.theme) stage.theme = cleanTheme(value.theme, stage.theme);
  return stage;
}
// Reads an event's stage; a damaged or older library never breaks the app.
function stageOf(event) {
  const saved = event.stage && typeof event.stage === 'object' ? event.stage : {};
  const stage = cleanStage(saved);
  stage.theme = cleanTheme(saved.theme || {});
  stage.speakers = (Array.isArray(saved.speakers) ? saved.speakers : []).slice(0, MAX_SPEAKERS)
    .filter(s => s && typeof s.id === 'string').map(s => cleanSpeaker(s, { id: s.id.slice(0, 60) }));
  return stage;
}
function proOf(library) {
  const saved = library.pro && typeof library.pro === 'object' ? library.pro : {};
  const destinations = (Array.isArray(saved.destinations) ? saved.destinations : []).slice(0, MAX_DESTINATIONS)
    .filter(d => d && typeof d.id === 'string' && KINDS.includes(d.kind))
    .map(d => ({
      id: d.id, kind: d.kind, name: clean(d.name, 40), content: CONTENTS.includes(d.content) ? d.content : 'off',
      ...(d.kind === 'display' ? { displayId: Number(d.displayId), label: clean(d.label, 80) } : {}),
      ...(d.kind === 'network' ? { token: /^[2-9A-Z]{12}$/.test(d.token) ? d.token : newToken() } : {})
    }));
  return { enabled: saved.enabled === true, idle: saved.idle === 'logo' ? 'logo' : 'black', rate: [50, 60].includes(saved.rate) ? saved.rate : 0, steady: saved.steady !== false, destinations };
}

const sameLabel = (a, b) => String(a || '').normalize('NFC').trim().toLowerCase() === String(b || '').normalize('NFC').trim().toLowerCase();
// Matches saved monitors to connected ones. The operating system can give a
// monitor a new id after it is plugged in again; then a unique name decides.
function matchDisplays(destinations, displays) {
  const found = new Map(), claimed = new Set();
  const wanted = destinations.filter(d => d.kind === 'display');
  for (const d of wanted) {
    const exact = displays.find(x => x.id === d.displayId && (!d.label || sameLabel(x.label, d.label)));
    if (exact && !claimed.has(exact.id)) { found.set(d.id, exact); claimed.add(exact.id); }
  }
  for (const d of wanted) {
    if (found.has(d.id) || !d.label) continue;
    const same = displays.filter(x => !claimed.has(x.id) && sameLabel(x.label, d.label));
    if (same.length === 1) { found.set(d.id, same[0]); claimed.add(same[0].id); }
  }
  return found;
}

function addDestination(pro, { kind, name, content = 'off', display }) {
  if (!KINDS.includes(kind)) throw Error('Nepoznata vrsta destinacije.');
  if (pro.destinations.length >= MAX_DESTINATIONS) throw Error('Najviše 10 destinacija.');
  if (kind === 'display' && !display) throw Error('Taj ekran nije priključen.');
  if (!CONTENTS.includes(content)) throw Error('Nepoznat sadržaj.');
  const destination = {
    id: crypto.randomUUID(), kind, content, name: clean(name, 40) || clean(display?.label, 40) || 'Stage',
    ...(kind === 'display' ? { displayId: display.id, label: clean(display.label, 80) } : {}),
    ...(kind === 'network' ? { token: newToken() } : {})
  };
  pro.destinations.push(destination);
  return destination;
}

// Where PowerPoint's own windows may live: behind a StageDeck output, never on
// the operator's screen. With one output screen only one native view is used,
// because PowerPoint would otherwise put its second window on the controls.
// A Mac keeps drawing a covered window, so there Presenter View can share the
// slides' monitor behind the output (shareHost).
// With steady, PowerPoint shows the deck in a window of its own: one picture, no Presenter View.
function planPro(pro, displays, controlId, shareHost = false, steady = false) {
  const matched = matchDisplays(pro.destinations, displays);
  const active = pro.destinations.filter(d => d.content !== 'off' && matched.has(d.id));
  const missing = pro.destinations.filter(d => d.kind === 'display' && d.content !== 'off' && !matched.has(d.id)).map(d => d.id);
  const control = displays.find(d => d.id === controlId) || displays[0];
  const entry = d => ({ destination: d, display: matched.get(d.id) });
  const outside = active.map(entry).filter(x => x.display.id !== control.id);
  // The operator's own screen carries an output only when it is the only screen used.
  const usable = outside.length ? outside : active.map(entry);
  const prefer = contents => contents.map(c => usable.find(x => x.destination.content === c)).find(Boolean);
  const single = steady && prefer(['slides', 'black', 'logo', 'stage', 'notes']);
  if (single) return { matched, missing, control, hosts: usable.map(x => x.display), slides: [single.display], notes: [], notesRoot: null, slidesRoot: single.display, hasOutput: true, shared: false, steady: true,
    assignments: Object.fromEntries(displays.map(d => [d.id, d === single.display ? 'slides' : 'none'])) };
  const slidesHost = prefer(['slides', 'black', 'logo', 'stage', 'notes']);
  const others = usable.filter(x => x !== slidesHost);
  const notesHost = others.find(x => x.destination.content === 'notes') || others.find(x => x.destination.content === 'stage') || others[0];
  const wantsSlides = pro.destinations.some(d => ['slides', 'stage'].includes(d.content));
  const onlyNotes = !notesHost && !wantsSlides && usable[0]?.destination.content === 'notes';
  const slides = slidesHost && !onlyNotes ? [slidesHost.display] : [];
  const shared = shareHost && displays.length > 1 && slidesHost && slidesHost.display.id !== control.id ? [slidesHost.display] : [];
  const notes = onlyNotes ? [usable[0].display] : notesHost ? [notesHost.display] : shared;
  return {
    matched, missing, control, hosts: usable.map(x => x.display), slides, notes,
    notesRoot: notes[0] || null, slidesRoot: slides[0] || null, hasOutput: slides.length + notes.length > 0, shared: !notesHost && shared.length > 0 && !onlyNotes,
    assignments: Object.fromEntries(displays.map(d => [d.id, slides.includes(d) ? 'slides' : notes.includes(d) ? 'notes' : 'none']))
  };
}

// The one place that decides what a speaker's tap may do. Operator commands
// never pass through here and are never limited by it.
function decideSpeakerAction(action, { stage, slots, live, busy, locked, speakerId, view }) {
  const deny = reason => ({ ok: false, reason });
  const speaking = live && stage.speakers.find(s => s.slotId === live.id);
  if (action === 'view') return !VIEWS.includes(view) ? deny('invalid') : !stage.viewChoice ? deny('not-allowed') : { ok: true, kind: 'view', view };
  if (action === 'cancel') return { ok: true, kind: 'cancel' };
  if (locked) return deny('locked');
  if (action === 'choose') {
    if (stage.access === 'view') return deny('not-allowed');
    const speaker = stage.speakers.find(s => s.id === speakerId);
    if (!speaker) return deny('invalid');
    const slot = slots.find(s => s?.id === speaker.slotId);
    if (!slot || slot.missing) return deny('no-presentation');
    if (live?.id === slot.id) return deny('already-live');
    // A speaker never replaces what is on air without the operator.
    const direct = stage.access === 'direct' && !live && !busy;
    return { ok: true, kind: direct ? 'launch' : 'request', speaker, slot };
  }
  if (action === 'next' || action === 'previous') {
    if (!stage.navigation || stage.access === 'view') return deny('not-allowed');
    return speaking ? { ok: true, kind: 'navigate', direction: action } : deny('not-speaking');
  }
  if (action === 'finish') {
    if (!stage.finish || stage.access === 'view') return deny('not-allowed');
    return speaking ? { ok: true, kind: 'finish' } : deny('not-speaking');
  }
  return deny('invalid');
}

// Everything a destination page may know. File paths, tokens, other events and
// other destinations stay in the app.
function destinationModel(destination, context) {
  const { stage, event, slots, live, loading, locked, request, view, message, blackout, idle, notesText, language, strings, frames } = context;
  const speaking = live && stage.speakers.find(s => s.slotId === live.id);
  // Fade to black covers the audience's picture; the show keeps running under it.
  const content = destination.content, dark = !!blackout && ['slides', 'logo'].includes(content);
  const model = {
    content, dark, idle, language, strings, theme: stage.theme, eventName: event.name,
    title: stage.title || event.name, subtitle: stage.subtitle,
    live: live ? { name: live.name, slide: live.slide || 0, total: live.total || 0, kind: live.kind === 'pdf' ? 'pdf' : 'ppt' } : null,
    frames
  };
  if (content === 'notes' || content === 'stage') model.notes = { text: notesText || '', style: stage.notesStyle };
  if (content === 'stage') model.stage = {
    locked: !!locked, access: stage.access, view: VIEWS.includes(view) ? view : stage.defaultView, viewChoice: stage.viewChoice,
    speakers: stage.speakers.map(s => {
      const slot = slots.find(x => x?.id === s.slotId);
      return { id: s.id, name: s.name, role: s.role, photo: s.photo, color: s.color, ready: !!slot && !slot.missing, deck: slot?.name || '' };
    }),
    speakerId: speaking?.id || '', loadingId: loading ? stage.speakers.find(s => s.slotId === loading)?.id || 'other' : '',
    pendingId: request?.speakerId || '', message: message || null,
    canNavigate: !locked && stage.navigation && stage.access !== 'view' && !!speaking,
    canFinish: !locked && stage.finish && stage.access !== 'view' && !!speaking
  };
  return model;
}
const assetsIn = library => {
  const used = new Set();
  for (const event of library.events) {
    const stage = stageOf(event);
    for (const key of ASSET_FIELDS) if (stage.theme[key]) used.add(stage.theme[key]);
    for (const speaker of stage.speakers) if (speaker.photo) used.add(speaker.photo);
  }
  return used;
};

module.exports = {
  MAX_DESTINATIONS, MAX_SPEAKERS, CONTENTS, DEFAULT_THEME, ASSET_FIELDS, newToken, clean, assetId, cleanTheme, cleanSpeaker, cleanStage,
  stageOf, proOf, matchDisplays, addDestination, planPro, decideSpeakerAction, destinationModel, assetsIn
};
