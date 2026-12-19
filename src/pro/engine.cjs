// Pro mode: keeps up to ten destinations open and decides what each one shows.
// One picture of every view (slides, notes, next page) is shared by all of them.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const readline = require('node:readline');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { BrowserWindow, desktopCapturer, ipcMain, nativeImage, session, webContents, clipboard, screen, powerSaveBlocker } = require('electron');
const model = require('./model.cjs');
const { readNotes } = require('./notes.cjs');
const { qrSvg } = require('./qr.cjs');
const { DestinationServer, lanAddresses } = require('./server.cjs');
const { findWindowSource } = require('../window-source.cjs');
const { removeWindow, presentWindow } = require('../output-covers.cjs');
const { captureError } = require('../mirror-outputs.cjs');

const MAC = process.platform === 'darwin';
const FIRST_FRAME_MS = 15000, RESTARTS = 3, RESTART_WINDOW_MS = 20000, PREVIEW_MS = 500, MAX_IMAGE = 6 << 20, MAX_FONT = 5 << 20;
const REASONS = {
  locked: 'Operator je zaključao Stage.', 'not-allowed': 'Operator vodi ovu radnju.', 'no-presentation': 'Prezentacija još nije spremna.',
  'already-live': 'Prezentacija je već na ekranu.', 'not-speaking': 'Na ekranu je druga prezentacija.', busy: 'Operator već ima drugi zahtev.', failed: 'Pokretanje nije uspelo. Operator je obavešten.', denied: 'Operator je odbio zahtev. Sačekaj znak.'
};
const STRINGS = ['Izaberi svoje ime', 'Spremno', 'Bez prezentacije', 'Uživo', 'Nazad', 'Šta želiš da vidiš?', 'Beleške', 'Slajd', 'Beleške i sledeći slajd', 'Samo slajd, preko celog ekrana',
  'Počni', 'Zatraži početak', 'Čeka se odobrenje operatora', 'Otkaži', 'Prezentacija se otvara', 'Završi', 'Završi prezentaciju?', 'Da, završi', 'Govornici', 'Nema beležaka za ovaj slajd.',
  'Sledeći', 'Prethodni', 'Operator vodi slajdove', 'Operator je zaključao Stage.', 'Operator bira prezentaciju', 'Slajd {number} od {total}', 'Veća slova', 'Manja slova'];

class ProMode {
  // host: the parts of the app that Pro mode uses (see main.cjs).
  constructor(host) {
    this.host = host;
    this.windows = new Map();  // destination id -> {window, key}
    this.sinks = new Map();    // destination id -> {send, frame, roles, last}
    this.frames = new Map();   // role -> {data, generation}
    this.views = new Map();    // destination id -> 'notes' | 'slides'
    this.generation = 0; this.showing = false; this.locked = false; this.blackout = false;
    this.request = null; this.message = null; this.notes = { key: '', list: [] }; this.startedAt = 0; this.liveId = '';
    this.assets = path.join(host.userData, 'pro-assets');
    const owner = sender => [...this.windows].find(([, w]) => !w.window.isDestroyed() && w.window.webContents === sender)?.[0];
    ipcMain.on('destination:ready', event => {
      const id = owner(event.sender); if (!id) return;
      const contents = event.sender, safe = callback => { if (!contents.isDestroyed()) callback(); };
      this.attach(id, { send: (type, data) => safe(() => contents.send('destination:message', type, data)), frame: (role, data) => safe(() => contents.send('destination:frame', role, data)) });
    });
    ipcMain.on('destination:action', (event, action) => { const id = owner(event.sender); if (id && action && typeof action === 'object') this.speakerAction(id, action, true); });
    ipcMain.on('destination:controls', event => { if (owner(event.sender)) host.showControls(); });
    ipcMain.on('pro:frame', (event, role, data) => {
      if (event.sender !== this.source?.webContents && ![...host.pdfWindows].some(w => !w.isDestroyed() && w.webContents === event.sender)) return;
      if (['slides', 'notes', 'next'].includes(role) && data?.byteLength > 0) this.frame(role, Buffer.from(data));
      else if (role === 'next') this.dropFrame('next');
    });
    ipcMain.on('pro:capture-failed', (event, message, ended) => { if (event.sender === this.source?.webContents) this.failed(Error('PowerPoint izlaz je prekinut: ' + String(message).slice(0, 200)), ended); });
    const capture = session.fromPartition('stagedeck-pro-capture');
    capture.setDisplayMediaRequestHandler((request, callback) => {
      const sender = request.frame && webContents.fromFrame(request.frame), source = sender && sender === this.source?.webContents && this.captureQueue?.shift();
      callback(source ? { video: source } : {});
    }, { useSystemPicker: false });
    this.captureSession = capture;
  }

  get settings() { return model.proOf(this.host.library()); }
  get enabled() { return this.host.library().pro?.enabled === true; }
  change(update) { const settings = this.settings; const result = update(settings); this.host.library().pro = settings; this.host.persist(); return result; }
  changeStage(update) { const event = this.host.event(), stage = model.stageOf(event); const result = update(stage); event.stage = stage; this.host.persist(); return result; }

  // ---- Which monitors PowerPoint may use --------------------------------
  plan() { return model.planPro(this.settings, screen.getAllDisplays(), this.host.controlId(), MAC, MAC && this.settings.steady); }
  activePlan() { return this.showPlan || this.plan(); }
  hosts(displayId) { return !!this.showPlan && [...this.showPlan.notes, ...this.showPlan.slides].some(d => d.id === displayId); }
  // Output windows are in front of every monitor before PowerPoint opens.
  async prepare(kind) {
    const plan = this.plan(), settings = this.settings;
    if (kind === 'pdf' ? !settings.destinations.some(d => d.content !== 'off' && (d.kind !== 'display' || plan.matched.has(d.id))) : !plan.hasOutput)
      throw Error(kind === 'pdf' ? 'Dodaj bar jednu destinaciju za prikaz.' : 'PowerPoint prezentaciji treba bar jedan priključen izlazni monitor. Dodaj ga u Destinacijama.');
    // PowerPoint opens in front of everything; the operator's controls stay above it.
    if (kind !== 'pdf' && ![...plan.slides, ...plan.notes].some(d => d.id === plan.control.id)) this.host.raise(true);
    this.ended = false; this.noNotes = false; this.showing = true; this.showPlan = kind === 'pdf' ? { ...plan, notes: [], slides: [] } : plan;
    await this.sync();
  }
  // The show is over: destinations go straight to their idle view, without an
  // empty slide while the app finishes closing.
  release() {
    this.ended = true; this.showing = false; this.showPlan = null;
    // An output on the operator's own screen goes away with its last picture.
    for (const [id, entry] of [...this.windows]) if (entry.display && entry.display.id === this.host.controlId()) { this.windows.delete(id); this.sinks.delete(id); entry.closing = true; removeWindow(entry.window); }
    this.clearFrames(); return this.sync();
  }
  // The operator's own screen, while it carries an output of this show.
  ownScreen() { const plan = this.activePlan(); return plan.hosts.filter((d, i, all) => d.id === plan.control.id && all.indexOf(d) === i); }
  // The same, when the output is about to open.
  openingOnControls() {
    const plan = this.plan(), open = [...this.windows.values()].some(w => w.display?.id === plan.control.id && !w.window.isDestroyed());
    return open ? [] : plan.hosts.filter((d, i, all) => d.id === plan.control.id && all.indexOf(d) === i);
  }

  // ---- Picture rate -----------------------------------------------------
  // Video is smooth when the picture rate matches the monitor: 50 or 60 a second.
  rate() {
    if (this.settings.rate) return this.settings.rate;
    const shown = this.activePlan().slides[0]; return Math.round(screen.getAllDisplays().find(d => d.id === shown?.id)?.displayFrequency || 60) === 50 ? 50 : 60;
  }
  // macOS keeps the chosen rate only while this helper runs. Never changed during a show.
  holdRate(ids, rate) {
    if (!MAC || this.showing || this.host.show().live) return;
    const key = rate && ids.length ? `${[...ids].sort().join(',')}@${rate}` : ''; if (key === (this.rateKey || '')) return;
    this.rateHelper?.stdin.end(); this.rateHelper = null; this.rateKey = key; this.rateMissing = []; if (!key) return;
    const helper = path.join(__dirname, '../native/display-helper').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1'), child = this.rateHelper = spawn(helper, ['hold-rate', key.split('@')[0], String(rate)], { stdio: ['pipe', 'pipe', 'ignore'] });
    child.stdin.on('error', () => {}); child.on('error', error => this.host.warn(error));
    readline.createInterface({ input: child.stdout }).on('line', line => { if (child !== this.rateHelper) return; try { this.rateMissing = JSON.parse(line).missing || []; } catch {} this.host.trace('pro:rate', line); this.host.publish(); });
  }

  // ---- Frames ------------------------------------------------------------
  frame(role, data) {
    if (role === 'notes' && this.noNotes) return;
    if (this.held) { if (this.pending) { this.pending.set(role, data); if (role === 'slides') this.slidesAt = Date.now(); } return; }
    if (role === 'slides') { this.counted = (this.counted || 0) + 1; const now = Date.now(); if (now - (this.countedAt || 0) >= 1000) { this.host.trace('pro:pictures', String(this.counted)); this.counted = 0; this.countedAt = now; } }
    const before = this.frames.get(role);
    this.frames.set(role, { data, generation: this.generation });
    for (const sink of this.sinks.values()) if (sink.roles.has(role)) sink.frame(role, data);
    this.waiting?.(role);
    if (!before) this.push();
    this.preview(role);
  }
  // Keeps the last picture on every screen while something happens behind it;
  // unhold() then shows the newest one.
  hold() { this.held = true; this.pending = new Map(); }
  unhold() { if (!this.pending) return; const pending = this.pending; this.pending = null; this.held = false; for (const [role, data] of pending) this.frame(role, data); }
  // After a press past the end: waits for the last slide to be back and still.
  async settle() {
    if (!this.pending) return;
    this.pending.delete('slides'); this.slidesAt = 0;
    const deadline = Date.now() + 1500;
    while (Date.now() < deadline && !(this.slidesAt && Date.now() - this.slidesAt > 150)) await new Promise(resolve => setTimeout(resolve, 30));
  }
  lastSlide(total) { return this.notes.list.last || total; }
  dropFrame(role) { if (this.frames.delete(role)) this.push(); }
  clearFrames() { this.frames.clear(); this.push(); }
  // The operator's previews need only a couple of pictures a second.
  preview(role) {
    this.previews ||= new Set(); this.previews.add(role);
    this.previewTimer ||= setTimeout(() => {
      this.previewTimer = null;
      for (const name of this.previews) this.host.sendMain('pro:preview', name, this.frames.get(name)?.data || null);
      this.previews.clear();
    }, PREVIEW_MS);
  }
  failed(error, ended) {
    const waiting = this.rejectStart;
    if (waiting) return waiting(error);
    if (!this.capturing) return;
    if (this.recapture && !ended) {
      // The capture broke, not the show: the last picture stays while it starts again.
      const now = Date.now(); this.restarts = (this.restarts || []).filter(at => now - at < RESTART_WINDOW_MS);
      if (this.restarts.length < RESTARTS) {
        this.restarts.push(now); this.host.trace('pro:capture-restart', error.message);
        const recapture = this.recapture; this.stopCapture(); this.capturing = true; this.recapture = recapture;
        const generation = this.generation; setTimeout(() => { if (generation === this.generation) recapture(); }, 150);
        return;
      }
    }
    if (ended) error.ended = true;
    this.host.captureFailed(error);
  }
  stopCapture() {
    this.generation++; this.capturing = false; this.recapture = null; this.pending = null; this.rejectStart = null; this.waiting = null;
    this.child?.kill(); this.child = null;
    if (this.source && !this.source.isDestroyed()) this.source.destroy();
    this.source = null;
  }
  async start(file, handles = {}) {
    this.stopCapture(); this.held = false;
    const generation = this.generation, plan = this.activePlan();
    const roles = [...(plan.slides.length ? ['slides'] : []), ...(plan.notes.length ? ['notes'] : [])];
    const ready = new Promise((resolve, reject) => {
      const open = new Set(roles);
      this.waiting = role => { open.delete(role); if (!open.size) resolve(); };
      this.rejectStart = reject;
    });
    ready.catch(() => {});
    const timer = setTimeout(() => this.rejectStart?.(Error('PowerPoint izlaz nije poslao sliku na vreme.')), FIRST_FRAME_MS);
    try {
      if (MAC && !this.host.simulated) this.captureMac(file, roles, generation); else await this.captureWindows(roles, handles);
      await ready;
      for (const [role, frame] of this.frames) if (frame.generation !== generation) this.dropFrame(role);
      this.capturing = true;
      if (MAC && !this.host.simulated) this.recapture = () => this.captureMac(file, roles.filter(role => this.frames.has(role)), this.generation);
    } finally { clearTimeout(timer); this.rejectStart = null; this.waiting = null; }
  }
  captureMac(file, roles, generation) {
    const helper = path.join(__dirname, '../native/window-capture').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
    const child = this.child = spawn(helper, [path.basename(file, path.extname(file)), roles.join(','), String(this.rate()), ...(this.host.windowShow() || []).map(String)], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-300); });
    readline.createInterface({ input: child.stdout }).on('line', line => {
      if (generation !== this.generation) return;
      try {
        const frame = JSON.parse(line);
        if (frame.error) this.failed(captureError(frame.error));
        else if (frame.jpeg) this.frame(frame.role, Buffer.from(frame.jpeg, 'base64'));
      } catch (error) { this.failed(error); }
    });
    child.on('error', error => { if (generation === this.generation) this.failed(error); });
    child.on('exit', () => { if (generation === this.generation) this.failed(Error('PowerPoint capture veza je zatvorena. ' + stderr)); });
  }
  async captureWindows(roles, handles) {
    const deadline = Date.now() + 6000; let found = [];
    do {
      const sources = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: { width: 0, height: 0 }, fetchWindowIcons: false });
      found = roles.map(role => findWindowSource(sources, handles[role]));
      if (found.every(Boolean)) break;
      await new Promise(resolve => setTimeout(resolve, 150));
    } while (Date.now() < deadline);
    if (!found.every(Boolean)) throw Error('PowerPoint prozor nije dostupan za prikaz. Zatvori otvorene Office dijaloge i ponovi GO.');
    this.captureQueue = found;
    this.source = this.hiddenWindow(this.captureSession);
    await this.source.loadFile(path.join(__dirname, '../../ui/pro/capture.html'), { query: { roles: roles.join(','), rate: String(this.rate()) } });
  }
  hiddenWindow(partition) {
    const window = new BrowserWindow({ show: false, width: 640, height: 360, skipTaskbar: true, webPreferences: { preload: path.join(__dirname, 'source-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, ...(partition ? { session: partition } : {}) } });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', event => event.preventDefault());
    return window;
  }
  // PowerPoint's show ended by itself: hold the last picture, not its black end.
  showEnded() { this.held = true; }
  freeze() { this.stopCapture(); this.held = true; return []; }
  // Presenter View cannot be used for this show.
  dropNotes() { this.noNotes = true; this.dropFrame('notes'); }
  async stop() { this.stopCapture(); }
  beginPdf() { this.stopCapture(); this.held = false; this.frames.delete('notes'); this.frames.delete('next'); }

  // ---- Destinations ------------------------------------------------------
  model(destination) {
    const { live: current, loading } = this.host.show(), live = this.ended ? null : current, event = this.host.event(), stage = model.stageOf(event);
    const t = this.host.translate;
    const host = destination.content === 'off' && destination.kind === 'display' && this.hosts(this.showPlan?.matched.get(destination.id)?.id);
    const value = model.destinationModel(host ? { ...destination, content: 'black' } : destination, {
      stage, event, slots: this.host.slots(), live, loading, locked: this.locked, request: this.request, view: this.views.get(destination.id),
      message: this.message, blackout: this.blackout, idle: this.settings.idle, notesText: live ? this.notes.list[(live.slide || 1) - 1] : '',
      language: this.host.language(), strings: Object.fromEntries(STRINGS.map(key => [key, t(key)])),
      frames: { slides: this.frames.has('slides'), notes: this.frames.has('notes'), next: this.frames.has('next') }
    });
    value.assets = destination.kind === 'network' ? '/asset/' : pathToFileURL(this.assets).href + '/';
    value.elapsed = live && this.startedAt ? this.startedAt : 0; value.now = 0;
    value.local = destination.kind !== 'network';
    value.controls = destination.kind === 'display' && this.plan().matched.get(destination.id)?.id === this.host.controlId();
    return value;
  }
  roles(value) {
    const view = value.content === 'stage' ? value.stage.view : value.content;
    if (view === 'slides') return ['slides'];
    if (view !== 'notes') return [];
    return value.frames.notes && value.notes.style === 'presenter' ? ['notes'] : ['slides', 'next'];
  }
  attach(id, { send, frame }) { this.sinks.set(id, { send, frame, roles: new Set(), last: '' }); this.push(); this.host.publish(); }
  detach(id) { this.sinks.delete(id); this.host.publish(); }
  // Sends each destination its model when something changed. A newly needed
  // picture goes first, so a view never opens on an old slide.
  push() {
    for (const destination of this.settings.destinations) {
      const sink = this.sinks.get(destination.id); if (!sink) continue;
      const value = this.model(destination), roles = new Set(this.roles(value));
      for (const role of roles) if (!sink.roles.has(role) && this.frames.has(role)) sink.frame(role, this.frames.get(role).data, true);
      sink.roles = roles;
      const text = JSON.stringify(value);
      if (text !== sink.last) { sink.last = text; value.now = Date.now(); sink.send('model', value); }
    }
  }
  sync() { return this.syncing = (this.syncing || Promise.resolve()).then(() => this.syncNow()).catch(error => this.host.warn(error)); }
  async syncNow() {
    const settings = this.settings, enabled = settings.enabled && !this.closed, control = this.host.controlId();
    const plan = this.showPlan || this.plan(), matched = model.matchDisplays(settings.destinations, screen.getAllDisplays()), wanted = new Map();
    if (enabled) for (const d of settings.destinations) {
      if (d.kind === 'window' && d.content !== 'off') wanted.set(d.id, { destination: d, key: 'window' });
      const display = d.kind === 'display' && matched.get(d.id);
      // On the operator's own screen an output appears only during a show.
      if (display && (d.content !== 'off' || this.hosts(display.id)) && (display.id !== (this.showPlan ? plan.control.id : control) || this.showing))
        wanted.set(d.id, { destination: d, display, key: display.id + JSON.stringify(display.bounds) });
    }
    const opening = [];
    for (const [id, want] of wanted) if (this.windows.get(id)?.key !== want.key || this.windows.get(id).window.isDestroyed()) opening.push(this.open(id, want));
    await Promise.all(opening);
    for (const [id, entry] of [...this.windows]) if (!wanted.has(id)) { this.windows.delete(id); this.sinks.delete(id); entry.closing = true; removeWindow(entry.window); }
    for (const id of [...this.sinks.keys()]) if (!settings.destinations.some(d => d.id === id)) this.sinks.delete(id);
    // Screens must not sleep while anything is shown.
    const awake = enabled && settings.destinations.some(d => d.content !== 'off');
    if (awake && this.blocker === undefined) this.blocker = powerSaveBlocker.start('prevent-display-sleep');
    if (!awake && this.blocker !== undefined) { powerSaveBlocker.stop(this.blocker); this.blocker = undefined; }
    this.holdRate(enabled && settings.rate ? [...matched].filter(([id, display]) => display.id !== control && settings.destinations.some(d => d.id === id && d.content !== 'off')).map(([, display]) => display.id) : [], settings.rate);
    await this.syncServer(enabled && settings.destinations.some(d => d.kind === 'network'));
    this.push();
  }
  async open(id, { destination, display, key }) {
    const old = this.windows.get(id);
    const window = new BrowserWindow({
      ...(display ? { ...display.bounds, frame: false, alwaysOnTop: true, skipTaskbar: true, hasShadow: false, ...(MAC ? { type: 'panel' } : {}) } : { width: 1120, height: 660, minWidth: 420, minHeight: 300, ...(MAC ? { type: 'panel' } : {}) }),
      show: false, backgroundColor: '#000000', autoHideMenuBar: true, title: `StageDeck · ${destination.name}`,
      webPreferences: { preload: path.join(__dirname, 'destination-preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
    });
    const entry = { window, key, display };
    this.windows.set(id, entry); this.sinks.delete(id);
    if (display) {
      if (MAC) { window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }); window.setSimpleFullScreen(true); } else window.setFullScreen(true);
      window.setAlwaysOnTop(true, 'screen-saver');
      // macOS slows down an app whose windows are fully covered, and PowerPoint's
      // videos with it. Behind a window that is not quite opaque it is not covered.
      if (MAC) window.setOpacity(.999);
    }
    window.on('page-title-updated', event => event.preventDefault());
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', event => event.preventDefault());
    window.on('closed', () => {
      if (this.windows.get(id) !== entry) return;
      this.windows.delete(id); this.sinks.delete(id);
      if (entry.closing || this.closed) return;
      // A rehearsal window closed by hand is switched off, not reopened.
      if (!display) { try { this.change(s => { const d = s.destinations.find(x => x.id === id); if (d) d.content = 'off'; }); } catch {} }
      setImmediate(() => { this.sync(); this.host.publish(); });
    });
    // A crashed output page comes back by itself.
    window.webContents.on('render-process-gone', () => { if (!entry.closing && !this.closed && !window.isDestroyed()) window.webContents.reload(); });
    try { await window.loadFile(path.join(__dirname, '../../ui/pro/destination.html')); } catch (error) { if (!window.isDestroyed()) throw error; return; }
    if (window.isDestroyed()) return;
    if (process.platform === 'win32' && display) await presentWindow(window, undefined, () => this.host.coverFirst(display.id)); else { window.showInactive(); if (display) { window.moveTop(); this.host.coverFirst(display.id); } }
    if (old) { old.closing = true; removeWindow(old.window); }
  }
  async syncServer(wanted) {
    if (!wanted) { if (this.server) { this.server.stop(); this.server = null; } this.serverError = ''; return; }
    if (this.server) return;
    const server = new DestinationServer({
      port: this.host.port, host: this.host.bind, assets: this.assets,
      find: matches => this.settings.destinations.find(d => d.kind === 'network' && matches(d.token)),
      attach: (id, sink) => this.attach(id, sink), detach: id => this.detach(id), action: (id, action) => this.speakerAction(id, action, false)
    });
    this.server = server;
    try { await server.start(); this.serverError = ''; } catch (error) { this.server = null; this.serverError = 'Mrežna veza nije dostupna: ' + error.message; }
    this.host.publish();
  }
  link(destination) { const address = this.host.address || lanAddresses()[0]; return address && this.server?.port ? `http://${address}:${this.server.port}/#${destination.token}` : ''; }

  // Called after every change in the app.
  update() {
    const { live } = this.host.show(), liveId = live?.id || '';
    if (!live) this.ended = false;
    if (liveId !== this.liveId) {
      const before = this.liveId;
      this.liveId = liveId; this.startedAt = liveId ? Date.now() : 0;
      // What was set for one speaker never reaches the next one.
      if (before) { this.message = null; this.views.clear(); if (this.chosen && liveId) this.views.set(this.chosen.id, this.chosen.view); }
      if (liveId) this.chosen = null;
      if (liveId) { if (this.request?.slotId === liveId) this.request = null; this.readNotes(live); }
    }
    if (this.request && !this.host.slots().some(s => s?.id === this.request.slotId)) this.request = null;
    this.push();
  }
  readNotes(live) {
    let key = '', list = [];
    try { key = live.path + fs.statSync(live.path).mtimeMs; if (key === this.notes.key) return; if (/\.(pptx|pptm|ppsx)$/i.test(live.path)) list = readNotes(live.path); } catch { list = []; }
    this.notes = { key, list };
  }

  // ---- The speaker's taps --------------------------------------------------
  async speakerAction(id, action, local) {
    const destination = this.settings.destinations.find(d => d.id === id), sink = this.sinks.get(id);
    if (!this.enabled || !destination) return;
    const notice = reason => sink?.send('notice', this.host.translate(REASONS[reason] || reason));
    // A clicker or keyboard on this computer also turns slides from a plain output.
    if (local && destination.content !== 'stage') { if (['next', 'previous'].includes(action.type)) await this.host.command(action.type); return; }
    if (destination.content !== 'stage') return;
    const { live, busy } = this.host.show(), stage = model.stageOf(this.host.event());
    const decision = model.decideSpeakerAction(action.type, { stage, slots: this.host.slots(), live, busy, locked: this.locked, speakerId: action.speakerId, view: action.view });
    if (!decision.ok) { if (decision.reason !== 'invalid') notice(decision.reason); return; }
    switch (decision.kind) {
      case 'view': this.views.set(id, decision.view); break;
      case 'cancel': if (this.request?.destinationId === id) this.request = null; break;
      case 'navigate': await this.host.command(decision.direction); return;
      case 'finish': await this.host.command('stop'); return;
      case 'request': case 'launch': {
        if (stage.viewChoice && ['notes', 'slides'].includes(action.view)) { this.views.set(id, action.view); this.chosen = { id, view: action.view }; }
        if (decision.kind === 'launch') {
          const result = await this.host.command('play', { id: decision.slot.id, eventId: this.host.event().id });
          if (!result?.ok) notice('failed');
          return;
        }
        if (this.request && this.request.destinationId !== id) return notice('busy');
        this.request = { id: crypto.randomUUID(), destinationId: id, speakerId: decision.speaker.id, slotId: decision.slot.id, at: Date.now() };
        this.host.attention();
      }
    }
    this.host.publish();
  }

  // ---- The operator's commands ---------------------------------------------
  async command(name, payload = {}) {
    const { live, busy } = this.host.show();
    const find = (list, id, message) => { const item = list.find(x => x.id === id); if (!item) throw Error(message); return item; };
    const destination = (settings, id) => find(settings.destinations, id, 'Ta destinacija više ne postoji.');
    if (name === 'pro-enable') {
      if (live || busy) throw Error('Zatvori prezentaciju pre promene Pro moda.');
      const first = !this.host.library().pro, roles = this.host.roles();
      this.change(settings => {
        settings.enabled = payload.enabled === true;
        // The first time, Pro mode starts from the current display layout.
        if (first && settings.enabled) for (const display of screen.getAllDisplays()) if (display.id !== this.host.controlId() && ['notes', 'slides'].includes(roles[display.id]))
          model.addDestination(settings, { kind: 'display', display, content: roles[display.id] });
      });
      this.request = null; this.message = null; this.locked = this.blackout = false; this.clearFrames();
      await this.sync(); this.host.publish(); return { ok: true };
    }
    if (!this.enabled) throw Error('Pro mod je isključen.');
    let result = { ok: true };
    switch (name) {
      case 'pro-destination-add': {
        const display = payload.kind === 'display' ? screen.getAllDisplays().find(d => d.id === payload.displayId) : null;
        this.change(settings => {
          if (display && [...model.matchDisplays(settings.destinations, screen.getAllDisplays()).values()].some(d => d.id === display.id)) throw Error('Taj ekran je već dodat.');
          result.id = model.addDestination(settings, { kind: payload.kind, name: payload.name, content: payload.content, display }).id;
        });
        await this.sync(); break;
      }
      case 'pro-destination-update':
        this.change(settings => {
          const d = destination(settings, payload.id);
          if (payload.content !== undefined) { if (!model.CONTENTS.includes(payload.content)) throw Error('Nepoznat sadržaj.'); d.content = payload.content; }
          if (payload.name !== undefined) d.name = model.clean(payload.name, 40) || d.name;
        });
        await this.sync(); break;
      case 'pro-destination-remove':
        this.change(settings => {
          const d = destination(settings, payload.id);
          if (d.kind === 'display' && this.hosts(this.showPlan?.matched.get(d.id)?.id)) throw Error('PowerPoint koristi taj ekran. Prvo zatvori prezentaciju ili izaberi Crno.');
          settings.destinations = settings.destinations.filter(x => x !== d);
        });
        this.server?.disconnect(payload.id); this.views.delete(payload.id);
        if (this.request?.destinationId === payload.id) this.request = null;
        await this.sync(); break;
      case 'pro-destination-token': this.change(settings => { const d = destination(settings, payload.id); if (d.kind === 'network') d.token = model.newToken(); }); this.server?.disconnect(payload.id); break;
      case 'pro-copy-link': { const link = this.link(destination(this.settings, payload.id)); if (!link) throw Error('Računar nije povezan na mrežu.'); clipboard.writeText(link); result.message = 'Link je kopiran.'; break; }
      case 'pro-identify': return this.host.command('identify-displays');
      case 'pro-rate': {
        if (this.host.show().live || this.host.show().busy) throw Error('Zatvori prezentaciju pre promene takta slike.');
        this.change(settings => { settings.rate = [50, 60].includes(Number(payload.rate)) ? Number(payload.rate) : 0; }); await this.sync(); break;
      }
      case 'pro-steady':
        if (this.host.show().live || this.host.show().busy) throw Error('Zatvori prezentaciju pre ove promene.');
        this.change(settings => { settings.steady = payload.steady === true; }); await this.sync(); break;
      case 'pro-idle': this.change(settings => { settings.idle = payload.idle === 'logo' ? 'logo' : 'black'; }); break;
      case 'pro-stage': this.changeStage(stage => Object.assign(stage, model.cleanStage(payload.patch || {}, stage))); break;
      case 'pro-speaker-add': this.changeStage(stage => {
        if (stage.speakers.length >= model.MAX_SPEAKERS) throw Error('Najviše 12 govornika.');
        const speaker = model.cleanSpeaker(payload.speaker); if (!speaker.name) throw Error('Upiši ime govornika.');
        stage.speakers.push(speaker); result.id = speaker.id;
      }); break;
      case 'pro-speakers-from-slots': this.changeStage(stage => {
        for (const slot of this.host.slots()) if (slot && stage.speakers.length < model.MAX_SPEAKERS && !stage.speakers.some(s => s.slotId === slot.id))
          stage.speakers.push(model.cleanSpeaker({ name: slot.name.replace(/^\d+[\s._-]+/, '') || slot.name, slotId: slot.id }));
      }); break;
      case 'pro-speaker-update': this.changeStage(stage => {
        const speaker = find(stage.speakers, payload.id, 'Taj govornik više ne postoji.'), next = model.cleanSpeaker(payload.patch || {}, speaker);
        if (!next.name) throw Error('Upiši ime govornika.'); Object.assign(speaker, next);
      }); this.cleanAssets(); break;
      case 'pro-speaker-remove': this.changeStage(stage => { stage.speakers = stage.speakers.filter(s => s.id !== payload.id); }); if (this.request?.speakerId === payload.id) this.request = null; this.cleanAssets(); break;
      case 'pro-speaker-move': this.changeStage(stage => {
        const from = stage.speakers.findIndex(s => s.id === payload.id), to = Math.max(0, Math.min(stage.speakers.length - 1, Number(payload.to)));
        if (from >= 0 && Number.isInteger(to)) stage.speakers.splice(to, 0, stage.speakers.splice(from, 1)[0]);
      }); break;
      case 'pro-asset': {
        const file = payload.data ? this.saveAsset(payload.field, payload.data) : payload.path ? await this.saveImageFile(payload.path) : '';
        this.changeStage(stage => {
          if (payload.field === 'photo') find(stage.speakers, payload.id, 'Taj govornik više ne postoji.').photo = file;
          else if (model.ASSET_FIELDS.includes(payload.field)) { stage.theme[payload.field] = file; if (payload.field === 'fontFile') stage.theme.font = file ? 'custom' : 'inter'; }
          else throw Error('Nepoznata slika.');
        });
        this.cleanAssets(); break;
      }
      case 'pro-lock': this.locked = typeof payload.locked === 'boolean' ? payload.locked : !this.locked; break;
      case 'pro-blackout': this.blackout = typeof payload.on === 'boolean' ? payload.on : !this.blackout; break;
      case 'pro-message': { const text = model.clean(payload.text, 200); this.message = text ? { text, id: Date.now() } : null; break; }
      case 'pro-view': if (['notes', 'slides'].includes(payload.view)) this.views.set(destination(this.settings, payload.id).id, payload.view); break;
      case 'pro-deny': if (this.request) { this.sinks.get(this.request.destinationId)?.send('notice', this.host.translate(REASONS.denied)); this.request = null; } break;
      case 'pro-approve': {
        const request = this.request;
        if (!request || request.id !== payload.id) throw Error('Taj zahtev više nije aktivan.');
        const played = await this.host.command('play', { id: request.slotId, eventId: this.host.event().id });
        if (this.request === request) this.request = null;
        if (!played?.ok) this.sinks.get(request.destinationId)?.send('notice', this.host.translate(REASONS.failed));
        this.host.publish(); return played;
      }
      default: throw Error('Nepoznata komanda.');
    }
    this.host.publish();
    return result;
  }
  // A replaced file gets a new key; its speaker keeps the presentation.
  relink(from, to) { for (const event of this.host.library().events) for (const speaker of event.stage?.speakers || []) if (speaker.slotId === from) speaker.slotId = to; }
  eventChanged() { this.request = null; this.message = null; this.views.clear(); }

  // ---- Photos, logo, background, font --------------------------------------
  writeAsset(data, extension) {
    const name = `${crypto.randomUUID()}.${extension}`;
    fs.mkdirSync(this.assets, { recursive: true }); fs.writeFileSync(path.join(this.assets, name), data);
    return name;
  }
  saveAsset(field, data) {
    const match = typeof data === 'string' && /^data:([\w/+.-]*);base64,([A-Za-z0-9+/=]+)$/.exec(data);
    if (!match) throw Error('Fajl nije moguće pročitati.');
    const bytes = Buffer.from(match[2], 'base64');
    if (field === 'fontFile') {
      if (bytes.length > MAX_FONT || !['\x00\x01\x00\x00', 'OTTO', 'true', 'wOFF', 'wOF2'].includes(bytes.subarray(0, 4).toString('latin1'))) throw Error('Izaberi TTF, OTF, WOFF ili WOFF2 font do 5 MB.');
      return this.writeAsset(bytes, 'font');
    }
    const png = bytes.subarray(0, 4).toString('latin1') === '\x89PNG', jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    if (bytes.length > MAX_IMAGE || !(png || jpeg)) throw Error('Izaberi sliku (JPG, PNG, WebP ili HEIC).');
    return this.writeAsset(bytes, png ? 'png' : 'jpg');
  }
  // Formats the page cannot decode, such as HEIC, go through the system.
  async saveImageFile(file) {
    const image = typeof file === 'string' && fs.existsSync(file) ? await nativeImage.createThumbnailFromPath(file, { width: 1600, height: 1600 }).catch(() => null) : null;
    if (!image || image.isEmpty()) throw Error('Izaberi sliku (JPG, PNG, WebP ili HEIC).');
    return this.writeAsset(image.toJPEG(88), 'jpg');
  }
  cleanAssets() {
    const used = model.assetsIn(this.host.library());
    let files = []; try { files = fs.readdirSync(this.assets); } catch { return; }
    for (const name of files) if (model.assetId(name) && !used.has(name)) fs.rmSync(path.join(this.assets, name), { force: true });
  }

  // What the operator's window needs to draw the Pro panels.
  state() {
    const settings = this.settings;
    if (!settings.enabled) return { enabled: false };
    const matched = model.matchDisplays(settings.destinations, screen.getAllDisplays()), control = this.host.controlId(), stage = model.stageOf(this.host.event());
    const speaker = stage.speakers.find(s => s.id === this.request?.speakerId), slot = this.request && this.host.slots().find(s => s?.id === this.request.slotId);
    return {
      enabled: true, max: model.MAX_DESTINATIONS, maxSpeakers: model.MAX_SPEAKERS, idle: settings.idle, steady: settings.steady, rate: settings.rate, rateMissing: (this.rateMissing || []).length > 0, locked: this.locked, blackout: this.blackout, message: this.message?.text || '',
      serverError: this.host.present(this.serverError || ''), stage, assets: pathToFileURL(this.assets).href + '/', fonts: model.DEFAULT_THEME,
      preview: { ...this.model({ id: 'preview', kind: 'window', content: 'stage' }), live: null },
      request: this.request && slot ? { id: this.request.id, name: speaker?.name || '', deck: slot.name } : null,
      destinations: settings.destinations.map(d => {
        const display = matched.get(d.id), link = d.kind === 'network' ? this.link(d) : '';
        const status = d.kind === 'network' ? this.sinks.has(d.id) ? 'connected' : 'waiting' : d.kind === 'display' && !display ? 'missing' : d.content === 'off' ? 'off' : display?.id === control && !this.showing ? 'own' : this.sinks.has(d.id) ? 'ready' : 'opening';
        return { id: d.id, kind: d.kind, name: d.name, content: d.content, status, displayId: display?.id ?? null, size: display ? `${display.size.width} × ${display.size.height}${display.displayFrequency ? ` · ${Math.round(display.displayFrequency * 100) / 100} Hz` : ''}` : '',
          link, qr: link ? qrSvg(link) : '', code: d.token ? d.token.match(/.{4}/g).join(' ') : '', view: this.views.get(d.id) || stage.defaultView, model: { ...this.model(d), assets: pathToFileURL(this.assets).href + '/' } };
      })
    };
  }
  close() {
    this.closed = true; this.stopCapture(); this.rateHelper?.stdin.end(); this.rateHelper = null; if (this.blocker !== undefined) powerSaveBlocker.stop(this.blocker); this.server?.stop(); this.server = null;
    for (const entry of this.windows.values()) { entry.closing = true; if (!entry.window.isDestroyed()) entry.window.destroy(); }
    this.windows.clear(); this.sinks.clear();
  }
}
module.exports = { ProMode };
