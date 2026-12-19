// Simulated desktop PowerPoint for the Windows transition test
// (scripts/check-windows-transitions.cjs). StageDeck loads it instead of
// src/powerpoint.cjs only in a development run with STAGEDECK_FAKE_POWERPOINT=1.
//
// Its windows act like Office's on Windows, at their worst for the audience:
// they are not topmost and jump to the front when they open, the slideshow is
// black until its first slide is drawn, and the editor appears on the audience
// screen while a deck opens and while it closes. A closed editor also stays on
// screen for a moment after the stop has returned, as Windows animates a closing
// window and PowerPoint for Mac fades it out. StageDeck has to keep all of that
// out of sight.
const { BrowserWindow, nativeImage, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const EDITOR = [255, 0, 255];
const STARTING = [0, 0, 0];
const PRESENTER = [70, 70, 70];
// Slide colors of each fixture deck, by the number its file name starts with.
const DECKS = {
  '01': [[200, 40, 40], [230, 110, 30], [235, 190, 40]],
  '02': [[40, 170, 70], [30, 190, 160], [120, 200, 60]],
  '03': [[50, 80, 210], [110, 60, 200], [40, 150, 230]]
};
const SLIDES = 3;
// How long a closed editor is still seen after Office reported it closed.
const CLOSE_ANIMATION = 200;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const hex = color => '#' + color.map(value => value.toString(16).padStart(2, '0')).join('');
const slideColor = (file, slide) => (DECKS[path.basename(file).slice(0, 2)] || DECKS['01'])[slide - 1];
// On a Mac the capture list names windows by their window number.
const handleOf = window => process.platform === 'darwin' ? window.getMediaSourceId().split(':')[1] : window.getNativeWindowHandle().readBigUInt64LE().toString();
// StageDeck routes PowerPoint in physical pixels on Windows.
const dip = rect => {
  const bounds = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  return process.platform === 'win32' ? screen.screenToDipRect(null, bounds) : bounds;
};

async function surface(bounds, color, title, fullscreen) {
  const window = new BrowserWindow({
    ...bounds, show: false, frame: false, fullscreen, backgroundColor: hex(color), title,
    webPreferences: { sandbox: true, contextIsolation: true }
  });
  window.on('page-title-updated', event => event.preventDefault());
  await window.loadURL('data:text/html,' + encodeURIComponent(`<!doctype html><title>${title}</title><body style="margin:0;background:${hex(color)}"></body>`));
  return window;
}
function front(window) { window.show(); window.moveTop(); }
function paint(window, color) {
  if (window.isDestroyed()) return;
  window.setBackgroundColor(hex(color));
  window.webContents.executeJavaScript(`document.body.style.background=${JSON.stringify(hex(color))}`).catch(() => {});
}
function close(window) { if (window && !window.isDestroyed()) window.destroy(); }
// Ends the simulated close animation. Moved off every screen first, the window
// leaves no animation of its own in the samples.
function vanish(window) {
  if (!window || window.isDestroyed()) return;
  window.setBounds({ x: -32000, y: -32000, width: 200, height: 200 });
  window.destroy();
}

class FakePowerPoint {
  constructor() { this.queue = Promise.resolve(); this.decks = new Map(); this.editor = null; this.running = false; }
  diagnostics() { return null; }
  warmup() {}
  dispose() { for (const deck of this.decks.values()) deck.windows.forEach(close); close(this.editor); close(this.closing); }
  execute(operation, file = '', output = '', options = {}) {
    const next = this.queue.then(() => this.run(operation, file, output, options));
    this.queue = next.catch(() => {});
    return next;
  }
  async run(operation, file, output, options) {
    const trace = this.trace || (() => {});
    trace('ppt:' + operation + ':begin');
    const result = await (async () => {
      switch (operation) {
        case 'status': return this.status();
        case 'layout': return { windows: [...this.decks.values()].flatMap(d => [['slides', d.show], ['notes', d.presenter]]).filter(([, w]) => w && !w.isDestroyed()).map(([role, w]) => ({ role, ...w.getBounds() })) };
        case 'thumbnail': return this.thumbnail(file, output);
        case 'start': return this.start(file, options);
        case 'next': case 'previous': return this.step(file, operation === 'next' ? 1 : -1);
        case 'stop': case 'close': return this.stop(file, options);
        default: return { ok: true, windows: [] };
      }
    })();
    trace('ppt:' + operation + ':end');
    return result;
  }
  status() {
    return {
      running: this.running, documentCount: this.decks.size, protectedDocumentCount: 0, officeVersion: 'simulated',
      windows: [...this.decks].map(([file, deck]) => ({ path: file, slide: deck.slide, total: SLIDES, state: '1' }))
    };
  }
  thumbnail(file, output) {
    const [red, green, blue] = slideColor(file, 1), width = 96, height = 54, pixels = Buffer.alloc(width * height * 4);
    for (let i = 0; i < pixels.length; i += 4) pixels.set([blue, green, red, 255], i);
    fs.writeFileSync(output, nativeImage.createFromBitmap(pixels, { width, height }).toPNG());
    return { ok: true, total: SLIDES };
  }
  async start(file, options) {
    if (this.decks.has(file)) throw Error('Simulated PowerPoint already shows this deck.');
    const trace = this.trace || (() => {});
    const audience = dip(options.audience), control = dip(options.control || options.audience);
    this.running = true;
    // Office opens the document: its editor comes to the front on the audience screen.
    if (!this.editor || this.editor.isDestroyed()) this.editor = await surface(audience, EDITOR, 'Simulated PowerPoint editor', false);
    front(this.editor);
    trace('fake:editor-shown');
    await sleep(250);
    this.editor.setBounds(control);
    // The slideshow opens in front of everything and stays black until the first slide is drawn.
    const show = await surface(audience, STARTING, 'Simulated PowerPoint Slide Show', true);
    front(show);
    trace('fake:slideshow-black');
    const deck = { slide: 1, show, windows: [show] };
    this.decks.set(file, deck);
    await sleep(300);
    paint(show, slideColor(file, 1));
    trace('fake:slide-drawn');
    if (options.showPresenter) {
      deck.presenter = await surface(control, PRESENTER, 'Simulated Presenter View', true);
      front(deck.presenter);
      deck.windows.push(deck.presenter);
    }
    // Routing and verification of the windows.
    await sleep(200);
    const handles = { slides: handleOf(show), ...(deck.presenter ? { notes: handleOf(deck.presenter) } : {}) };
    const nativeOutputs = [{ role: 'slides', handle: handles.slides, bounds: options.audience }, ...(handles.notes ? [{ role: 'notes', handle: handles.notes, bounds: options.control }] : [])];
    return { ok: true, handles, editorHandle: handleOf(this.editor), ...(options.nativeOutput ? { nativeOutputs } : {}) };
  }
  step(file, delta) {
    const deck = this.decks.get(file);
    if (deck) { deck.slide = Math.min(SLIDES, Math.max(1, deck.slide + delta)); paint(deck.show, slideColor(file, deck.slide)); }
    return { ok: true };
  }
  async stop(file, options = {}) {
    const trace = this.trace || (() => {});
    const deck = this.decks.get(file);
    if (deck) {
      // The slideshow ends; the editor stays on screen while the document closes.
      deck.windows.forEach(close);
      this.decks.delete(file);
      if (this.editor && !this.editor.isDestroyed()) { front(this.editor); trace('fake:editor-shown'); }
      await sleep(300);
    }
    // The document closes, but its editor is still seen until after the stop returns.
    const closing = this.decks.size ? null : this.editor;
    if (closing) this.editor = null;
    const officeClosed = options.keepOffice !== true && !this.decks.size;
    if (officeClosed) {
      // Office quits, and a fresh automation worker confirms that its windows are gone.
      this.running = false;
      await sleep(800);
    }
    if (closing) {
      this.closing = closing;
      setTimeout(() => { vanish(closing); if (this.closing === closing) this.closing = null; }, CLOSE_ANIMATION);
      trace('fake:editor-closing');
    }
    return { ok: true, officeClosed };
  }
}
module.exports = { PowerPoint: FakePowerPoint };
