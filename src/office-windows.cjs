// PowerPoint fades its windows out after the command that closed them has
// returned, the document window last. On macOS StageDeck follows those windows
// in the window server and keeps its covers in front of the output monitors
// until they are gone; otherwise the document window blinks on the notes screen
// right after a show ends.
const path = require('node:path');
const readline = require('node:readline');
const { spawn, execFile } = require('node:child_process');
const { intersection } = require('./source-placement.cjs');

const helper = () => path.join(__dirname, 'native/display-helper').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
const comparable = text => String(text || '').normalize('NFC').toLowerCase();

// Every PowerPoint window there is right now, on screen or not.
function officeWindows() {
  if (process.platform !== 'darwin') return Promise.resolve([]);
  return new Promise(resolve => execFile(helper(), ['windows', '-'], { timeout: 3000 }, (error, stdout) => {
    try { resolve(error ? [] : JSON.parse(stdout).windows || []); } catch { resolve([]); }
  }));
}

// Streams PowerPoint's windows while a show closes. Started before the close
// command, it is running by the time that command returns.
function watchOffice() {
  if (process.platform !== 'darwin') return null;
  const child = spawn(helper(), ['watch-office', '-'], { stdio: ['ignore', 'pipe', 'ignore'] });
  let waiting = [];
  const settle = value => { const ready = waiting; waiting = []; for (const resolve of ready) resolve(value); };
  child.on('error', () => settle(null));
  child.on('exit', () => { child.exited = true; settle(null); });
  readline.createInterface({ input: child.stdout }).on('line', line => {
    try { settle(JSON.parse(line)); } catch {}
  });
  return {
    // The next window list the helper prints, or null once it has stopped.
    next: () => child.exited ? Promise.resolve(null) : new Promise(resolve => waiting.push(resolve)),
    stop: () => { if (!child.exited) child.kill(); }
  };
}

// The windows that belong to the show that is closing: every window that was
// not there before the show began, and any window of the same deck.
function closingWindows(windows, before, file) {
  const name = comparable(path.basename(file || '', path.extname(file || '')));
  return new Set(windows.filter(w => !before.has(w.id) || (name && comparable(w.name).includes(name))).map(w => w.id));
}

// Below this opacity a fading window can no longer be told from the desktop.
const FADED = 0.02;

// A closing window can still be seen on one of the given monitor rectangles.
function stillShowing(windows, closing, outputs) {
  return windows.some(w => closing.has(w.id) && w.onscreen && w.alpha > FADED && outputs.some(bounds => intersection(w, bounds) > 0));
}

// Resolves once no window of the closed show is left on an output monitor, or
// after the timeout. The first list taken after the close names the windows to
// wait for, so the next deck's windows never hold the covers.
async function officeGone(watch, { before = new Set(), file = '', outputs = () => [], timeout = 2000 } = {}) {
  if (!watch) return 'not-watched';
  const deadline = Date.now() + timeout;
  try {
    let windows = await watch.next();
    if (!windows) return 'no-helper';
    const closing = closingWindows(windows, before, file);
    for (; windows; windows = await watch.next()) {
      if (!stillShowing(windows, closing, outputs())) return 'gone';
      if (Date.now() > deadline) return 'timeout';
    }
    return 'helper-ended';
  } finally {
    watch.stop();
  }
}

module.exports = { officeWindows, watchOffice, officeGone, closingWindows, stillShowing };
