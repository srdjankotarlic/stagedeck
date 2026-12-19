// Covers keep every audience screen showing a real picture while PowerPoint
// opens or closes behind them: the desktop as it looked before the show, or the
// last frame of the presentation that is being replaced. The screen never sits
// on black while Office works.
const path = require('node:path');
const { BrowserWindow, desktopCapturer, ipcMain, screen, systemPreferences } = require('electron');

const PAGE = path.join(__dirname, '../ui/cover.html');
const PRELOAD = path.join(__dirname, 'cover-preload.cjs');
const PAINT_TIMEOUT = 600;
const CAPTURE_TIMEOUT = 1500;
const CLOSE_DELAY = 80;

// Windows: a newly shown window is first shown almost invisible and made
// opaque once its page has drawn two animation frames and a picture of it has
// been taken, which makes Chromium composite the page. Shown fully transparent,
// or made opaque after the frames alone, its page was often not on screen yet
// on a real Windows 11 laptop, and the screen went black or gray for 30-90 ms.
// The longest wait is PRESENT_TIMEOUT.
const PRESENT_ALPHA = 0.01;
const PRESENT_FRAMES = 2;
const PRESENT_TIMEOUT = 250;

// macOS animates a closing window: it turns black and then fades out, which
// shows as a black blink on a full-screen output. A window made fully
// transparent first, and destroyed a moment later, disappears in one frame.
// Windows can draw a full-screen window in Chromium's dark frame color for a
// frame while it is destroyed, so it is made transparent first there too; the
// caller does not wait for the destroy.
function removeWindow(window) {
  if (!window || window.isDestroyed()) return Promise.resolve();
  if (process.platform === 'win32') {
    window.setOpacity(0);
    setTimeout(() => { if (!window.isDestroyed()) window.destroy(); }, CLOSE_DELAY);
    return Promise.resolve();
  }
  if (process.platform !== 'darwin') { window.destroy(); return Promise.resolve(); }
  window.setOpacity(0);
  return new Promise(resolve => setTimeout(() => { if (!window.isDestroyed()) window.destroy(); resolve(); }, CLOSE_DELAY));
}

// Windows: shows a full-screen output without taking focus. A newly shown
// window can appear for a frame or more in Chromium's window frame color (light
// blue, or dark gray in the dark theme) or its black background before its page
// is drawn. It is shown almost transparent and made opaque once its page has
// been composited (see PRESENT_FRAMES).
// beforeOpaque runs just before the window can be seen: a cover that has to stay
// in front of it comes forward there.
async function presentWindow(window, trace = () => {}, beforeOpaque = () => {}) {
  window.setOpacity(PRESENT_ALPHA);
  window.showInactive();
  window.moveTop();
  const started = Date.now();
  let timer;
  const drawn = await Promise.race([
    window.webContents.executeJavaScript(`new Promise(done => { let left = ${PRESENT_FRAMES}; const tick = () => --left ? requestAnimationFrame(tick) : done(true); requestAnimationFrame(tick); })`).catch(() => false),
    new Promise(resolve => { timer = setTimeout(() => resolve(false), PRESENT_TIMEOUT); })
  ]);
  clearTimeout(timer);
  const deadline = started + PRESENT_TIMEOUT;
  let composited = false;
  while (drawn && !composited && !window.isDestroyed() && Date.now() < deadline) {
    const image = await window.webContents.capturePage({ x: 0, y: 0, width: 4, height: 4 }).catch(() => null);
    composited = !!image && !image.isEmpty();
  }
  beforeOpaque();
  if (!window.isDestroyed()) window.setOpacity(1);
  trace('window:presented', `${Date.now() - started} ms${drawn && composited ? '' : ' timeout'}`);
}

class OutputCovers {
  constructor(trace = () => {}) {
    this.trace = trace;
    this.idle = new Map();    // display id -> picture of the screen before the show began
    this.covers = new Map();  // display id -> cover window
    this.held = new Map();    // display id -> frozen output windows of the previous presentation
    this.painted = new Map(); // webContents id -> callback
    this.removing = new Set(); // removals that are still in progress
    this.waits = new Set();    // Office windows that are still closing behind the covers
    ipcMain.on('cover:painted', event => this.painted.get(event.sender.id)?.());
  }

  canCapture() {
    return process.platform !== 'darwin' || systemPreferences.getMediaAccessStatus('screen') === 'granted';
  }

  covered(displayId) {
    return (this.held.get(displayId) || []).some(window => !window.isDestroyed()) ||
      !!this.covers.get(displayId) && !this.covers.get(displayId).isDestroyed();
  }

  // Screenshots keyed by display id. A display without a picture gets a black
  // cover, which is how every cover looked before.
  async capture(displays) {
    const images = new Map();
    if (!displays.length || !this.canCapture()) return images;
    const width = Math.max(...displays.map(d => Math.round(d.bounds.width * d.scaleFactor)));
    const height = Math.max(...displays.map(d => Math.round(d.bounds.height * d.scaleFactor)));
    let timer;
    try {
      const sources = await Promise.race([
        desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width, height }, fetchWindowIcons: false }),
        new Promise((_, reject) => { timer = setTimeout(() => reject(Error('screen capture timed out')), CAPTURE_TIMEOUT); })
      ]);
      // Some Windows display drivers report no display id; with a single
      // screen the picture can only belong to it.
      const only = screen.getAllDisplays().length === 1 && sources.length === 1 ? sources[0] : null;
      for (const display of displays) {
        const source = sources.find(s => s.display_id === String(display.id)) || only;
        if (source && !source.thumbnail.isEmpty()) {
          images.set(display.id, 'data:image/jpeg;base64,' + source.thumbnail.toJPEG(90).toString('base64'));
        }
      }
    } catch (error) {
      this.trace('cover:capture-failed', error.message);
    } finally { clearTimeout(timer); }
    this.trace('cover:captured', [...images.keys()].join(','));
    return images;
  }

  // Puts a cover in front of every given display that is not already covered.
  // With remember, displays that still show their normal desktop are
  // photographed first and the pictures are kept for the end of the show.
  // With pictureOnly, a display without a picture gets no cover instead of a
  // black one.
  async cover(displays, { images, remember = false, pictureOnly = false } = {}) {
    let pictures = images || this.idle;
    if (remember) {
      const fresh = displays.filter(d => !this.idle.has(d.id) && !this.covered(d.id));
      pictures = this.capture(fresh).then(found => {
        for (const [id, image] of found) this.idle.set(id, image);
        return this.idle;
      });
    }
    await Promise.all(displays.map(async display => {
      const held = (this.held.get(display.id) || []).filter(window => !window.isDestroyed());
      if (held.length) { for (const window of held) window.moveTop(); return; }
      const existing = this.covers.get(display.id);
      if (existing && !existing.isDestroyed()) { existing.moveTop(); return; }
      await this.open(display, pictures, pictureOnly);
    }));
  }

  raise(displayId) { const window = this.covers.get(displayId); if (window && !window.isDestroyed()) window.moveTop(); }

  async open(display, pictures, pictureOnly = false) {
    // On macOS a panel stays above other apps' full-screen Spaces without
    // hiding StageDeck from the Dock.
    const window = new BrowserWindow({
      ...display.bounds, frame: false, show: false, alwaysOnTop: true, backgroundColor: '#000000',
      focusable: false, skipTaskbar: true, hasShadow: false, ...(process.platform === 'darwin' ? { type: 'panel' } : {}),
      webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
    });
    this.covers.set(display.id, window);
    if (process.platform === 'darwin') {
      window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
      window.setSimpleFullScreen(true);
    } else window.setFullScreen(true);
    window.setAlwaysOnTop(true, 'screen-saver');
    try { await window.loadFile(PAGE); } catch (error) { if (window.isDestroyed()) return; throw error; }
    const image = (await pictures).get(display.id) || '';
    if (window.isDestroyed()) return;
    if (!image && pictureOnly) {
      if (this.covers.get(display.id) === window) this.covers.delete(display.id);
      window.destroy();
      this.trace('cover:skipped', `${display.id} no picture`);
      return;
    }
    const id = window.webContents.id;
    await new Promise(resolve => {
      const timer = setTimeout(resolve, PAINT_TIMEOUT);
      this.painted.set(id, () => { clearTimeout(timer); resolve(); });
      window.webContents.send('cover:image', image);
    });
    this.painted.delete(id);
    if (window.isDestroyed()) return;
    if (process.platform === 'win32') {
      await presentWindow(window, this.trace);
      if (window.isDestroyed()) return;
    } else {
      window.showInactive();
      window.moveTop();
    }
    this.trace('cover:shown', `${display.id}${image ? '' : ' black'}`);
  }

  // Frozen output windows stay in front of their monitors until release(). A
  // Windows PDF output is an ordinary window, and PowerPoint's editor and
  // slideshow would open above it while the next deck starts.
  hold(entries) {
    for (const { displayId, window } of entries) {
      if (!window || window.isDestroyed()) continue;
      window.setAlwaysOnTop(true, 'screen-saver');
      window.moveTop();
      this.held.set(displayId, [...(this.held.get(displayId) || []), window]);
    }
  }

  // PowerPoint is still closing windows behind the covers: release() keeps the
  // covers and frozen frames until the given promise settles.
  after(promise) {
    const wait = Promise.resolve(promise).catch(() => {});
    this.waits.add(wait);
    wait.then(() => this.waits.delete(wait));
  }

  // The next output is visible: remove frozen frames and covers, keep the
  // desktop pictures for the end of the show. A delay keeps the old windows a
  // moment longer, until the output that was just shown is surely on screen.
  // Resolves once every window released so far is gone.
  release(delay = 0) {
    const windows = [...[...this.held.values()].flat(), ...this.covers.values()];
    this.held.clear();
    this.covers.clear();
    if (windows.length) {
      const wait = Promise.all([delay ? new Promise(resolve => setTimeout(resolve, delay)) : null, ...this.waits]);
      const done = wait.then(() => Promise.all(windows.map(removeWindow)));
      this.removing.add(done);
      done.finally(() => this.removing.delete(done));
    }
    return Promise.all([...this.removing]).then(() => {});
  }

  // The show is over.
  end() {
    this.idle.clear();
    return this.release();
  }
}

module.exports = { OutputCovers, removeWindow, presentWindow };
