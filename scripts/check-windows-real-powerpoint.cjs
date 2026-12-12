// Measures the Windows transitions with real desktop PowerPoint, on every output
// screen. This is scripts/check-windows-transitions.cjs without the Office
// simulation: it needs a Windows computer with PowerPoint and the screens that
// are being tested, so it does not run in CI.
//
// While StageDeck plays the sequence, three helpers run beside it:
// - scripts/windows-screen-sampler.ps1 samples each output screen about 40
//   times a second and saves a small PNG whenever the picture changes;
// - scripts/windows-window-log.ps1 logs every visible top-level window in
//   z-order, so a PowerPoint window that the audience could see is caught even
//   when it shows nothing recognizable;
// - scripts/windows-backdrop.ps1 paints a plain purple desktop stand-in.
//
// For every step and every output screen the report gives: how long the screen
// was black, how long a PowerPoint window other than the slide show or
// Presenter View in its place was visible, when the new content appeared, and
// how long the command took. Frames and the window list of every problem are
// kept in the output folder.
//
//   node scripts/check-windows-real-powerpoint.cjs --slides external --notes internal
//   --slides internal|external|both  --notes internal|external|none
//   --exe "C:\Program Files\StageDeck\StageDeck.exe"   measure an installed app
//   --app <folder>      measure another source checkout, e.g. the previous release
//   --repeat 5          extra start/stop cycles of the same deck at the end
//   --sequence pdf       a PDF first in a fresh session, then PowerPoint and PDF again
//   --sequence short    only start, next, stop and the repeated cycles
//   --sequence live     a running show: clicker, keyboard and StageDeck
//                       commands, one press past the last slide, Esc, PDF keys,
//                       a video slide, and Esc and PowerPoint closed by hand
//                       after one deck replaced another. Black that
//                       PowerPoint paints itself when a show is ended or overrun
//                       in PowerPoint is listed apart and does not fail the run
//   --foreground other  before a show starts, another app's window on the
//                       Slides screen is the active window, as when a Stream
//                       Deck key is pressed while the operator works elsewhere
//                       (default); 'stagedeck' activates StageDeck's desk before
//                       every start, switch and stop, as a click on GO does
//   --out <folder>      default .test-output/real-powerpoint/<layout>
//   --streamdeck <exe>  press StageDeck's keys through the Elgato plugin
//                       (StageDeckPlugin.exe, or 'installed' for the copy the
//                       Stream Deck app uses) instead of StageDeck's own
//                       command; the plugin runs against a stand-in for the
//                       Stream Deck app and this test's StageDeck connection
//
// Close your own PowerPoint documents first: the check starts and quits Office.
const { _electron: electron } = require('@playwright/test');
const { PDFDocument, rgb } = require('pdf-lib');
const PptxGenJS = require('pptxgenjs');
const { spawn, execFileSync } = require('node:child_process');
const readline = require('node:readline');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const argument = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };

// Every slide and page is one plain color, so each frame can be named.
const COLORS = {
  desktop: [110, 90, 160],
  A1: [200, 40, 40], A2: [240, 150, 20],
  B1: [40, 170, 70], B2: [40, 90, 210],
  P1: [235, 215, 40], P2: [40, 200, 220],
  V: [150, 150, 150]
};
// The test video cycles through these colors, half a second each.
const VIDEO_COLORS = ['A1', 'B1', 'B2', 'P1'];
const NAMES = Object.keys(COLORS);
const hex = color => color.map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase();
const STAGEDECK_PROCESSES = new Set(['electron', 'stagedeck']);

// An uncompressed AVI, which PowerPoint 2010 plays without extra codecs.
function makeVideo(file, { width = 320, height = 180, fps = 4, seconds = 8 } = {}) {
  const frameBytes = width * height * 3, count = fps * seconds;
  const chunk = (id, body) => { const head = Buffer.alloc(8); head.write(id, 0, 'ascii'); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body, body.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]); };
  const list = (type, parts) => chunk('LIST', Buffer.concat([Buffer.from(type, 'ascii'), ...parts]));
  const u32 = values => { const b = Buffer.alloc(values.length * 4); values.forEach((v, i) => b.writeUInt32LE(v, i * 4)); return b; };
  const avih = chunk('avih', u32([Math.round(1e6 / fps), frameBytes * fps, 0, 0x10, count, 0, 1, frameBytes, width, height, 0, 0, 0, 0]));
  const strh = chunk('strh', Buffer.concat([Buffer.from('vidsDIB ', 'ascii'), u32([0, 0, 0, 1, fps, 0, count, frameBytes, 0xffffffff, 0, 0, 0])]));
  const strf = chunk('strf', Buffer.concat([u32([40, width, height]), Buffer.from([1, 0, 24, 0]), u32([0, frameBytes, 0, 0, 0, 0])]));
  const frames = [], index = [];
  let offset = 4;
  for (let i = 0; i < count; i++) {
    const [r, g, b] = COLORS[VIDEO_COLORS[Math.floor(i / (fps / 2)) % VIDEO_COLORS.length]];
    const pixels = Buffer.alloc(frameBytes);
    for (let p = 0; p < frameBytes; p += 3) { pixels[p] = b; pixels[p + 1] = g; pixels[p + 2] = r; }
    const data = chunk('00db', pixels);
    index.push(Buffer.concat([Buffer.from('00db', 'ascii'), u32([0x10, offset, frameBytes])]));
    offset += data.length; frames.push(data);
  }
  const body = Buffer.concat([Buffer.from('AVI ', 'ascii'), list('hdrl', [avih, list('strl', [strh, strf])]), list('movi', frames), chunk('idx1', Buffer.concat(index))]);
  fs.writeFileSync(file, chunk('RIFF', body));
}

async function makeFixtures(folder, video = false) {
  fs.mkdirSync(folder, { recursive: true });
  const decks = {};
  for (const [name, slides] of [['A', ['A1', 'A2']], ['B', ['B1', 'B2']]]) {
    const deck = new PptxGenJS();
    deck.layout = 'LAYOUT_WIDE';
    deck.author = 'StageDeck test';
    for (const key of slides) {
      const slide = deck.addSlide();
      slide.background = { color: hex(COLORS[key]) };
      slide.addNotes(`Presenter notes for slide ${key}.`);
    }
    decks[name] = path.join(folder, `Real ${name}.pptx`);
    await deck.writeFile({ fileName: decks[name] });
  }
  const pdf = await PDFDocument.create();
  for (const key of ['P1', 'P2']) pdf.addPage([1280, 720]).drawRectangle({ x: 0, y: 0, width: 1280, height: 720, color: rgb(...COLORS[key].map(v => v / 255)) });
  decks.P = path.join(folder, 'Real P.pdf');
  fs.writeFileSync(decks.P, await pdf.save());
  if (video) {
    const movie = path.join(folder, 'colors.avi');
    makeVideo(movie);
    decks.V = path.join(folder, 'Real V.pptx');
    execFileSync(powershell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'windows-video-deck.ps1'), '-Video', movie, '-Output', decks.V, '-Color', COLORS.V.join(',')], { stdio: 'inherit' });
  }
  return decks;
}

function lines(child, onLine) {
  readline.createInterface({ input: child.stdout }).on('line', onLine);
  let errors = '';
  child.stderr.on('data', chunk => { errors = (errors + chunk).slice(-4000); });
  return () => errors;
}
const script = name => path.join(__dirname, name);
const ps = (file, args, stdin = 'ignore') => spawn(powershell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script(file), ...args], { stdio: [stdin, 'pipe', 'pipe'], windowsHide: true });
const rectText = r => [r.x, r.y, r.width, r.height].join(',');
const intersect = (a, b) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
const covers = (w, d) => w.x <= d.x + 2 && w.y <= d.y + 2 && w.x + w.width >= d.x + d.width - 2 && w.y + w.height >= d.y + d.height - 2;
const same = (w, d) => Math.abs(w.x - d.x) <= 3 && Math.abs(w.y - d.y) <= 3 && Math.abs(w.width - d.width) <= 3 && Math.abs(w.height - d.height) <= 3;
// PowerPoint 2010's Presenter View keeps a sizing border, so its visible frame
// is a few pixels inside the monitor even when the window fills it.
const fills = (w, d) => intersect(w, d) >= d.width * d.height * 0.97 && w.x >= d.x - 3 && w.y >= d.y - 3 && w.x + w.width <= d.x + d.width + 3 && w.y + w.height <= d.y + d.height + 3;

// What one frame of a screen shows.
function classify(frame, role) {
  const share = name => frame.shares[NAMES.indexOf(name)];
  if (frame.black > 0.85) return 'black';
  // An empty window: Windows paints a new window in the theme's dark gray
  // (#202020) until its first frame arrives. To the audience it is black.
  if (Math.max(...frame.color) <= 50 && Math.max(...frame.color) - Math.min(...frame.color) <= 4) return 'black';
  for (const name of NAMES) if (share(name) > 0.8) return name;
  if (role === 'notes') {
    // Presenter View: the current slide is shown large, the next one smaller.
    const slides = ['A1', 'A2', 'B1', 'B2'].filter(name => share(name) > 0.04).sort((a, b) => share(b) - share(a));
    if (slides.length && share('desktop') < 0.2) return 'presenter:' + slides[0];
    if (['A1', 'A2', 'B1', 'B2', 'P1', 'P2'].every(name => share(name) < 0.03) && frame.black < 0.5) return 'desktop';
  }
  return 'mixed';
}

// The front-most window that decides what a screen shows: a PowerPoint window
// that is not an output in its place is a problem.
function windowProblem(list, display, allowed) {
  const area = display.physical.width * display.physical.height;
  for (const w of list) {
    if (w.minimized || w.transparent) continue;
    const overlap = intersect(w, display.physical);
    if (overlap < area * 0.01) continue;
    if (w.process === 'powerpnt') {
      if (allowed(w, display)) return null;
      return `${w.className} "${w.title}" ${w.x},${w.y} ${w.width}x${w.height}`;
    }
    if (covers(w, display.physical) && !w.clickThrough) return null;
  }
  return null;
}

// Another program's window in front of every test window on a screen (the
// operator's own apps, a pop-up): what the screen shows then is not StageDeck's
// doing.
const TEST_PROCESSES = ['electron', 'stagedeck', 'powerpnt', 'powershell'];
const SHELL_CLASSES = ['Shell_TrayWnd', 'Shell_SecondaryTrayWnd'];
function foreignWindow(list, display) {
  const area = display.physical.width * display.physical.height;
  for (const w of list) {
    if (w.minimized || w.clickThrough || w.transparent || SHELL_CLASSES.includes(w.className) || intersect(w, display.physical) < area * 0.05) continue;
    return TEST_PROCESSES.includes(w.process) ? null : w.process;
  }
  return null;
}

(async () => {
  if (process.platform !== 'win32') { console.log('Real PowerPoint check: Windows required'); return; }
  const slidesOn = argument('slides', 'external'), notesOn = argument('notes', 'internal');
  const executable = argument('exe', process.env.STAGEDECK_TEST_EXE || '');
  const source = path.resolve(argument('app', root));
  const repeat = Number(argument('repeat', '5'));
  const short = argument('sequence', 'full') === 'short';
  const live = argument('sequence', 'full') === 'live';
  const foreground = argument('foreground', 'other');
  const layout = `slides-${slidesOn}_notes-${notesOn}_${foreground}${executable ? '_installed' : ''}`;
  const out = path.resolve(argument('out', path.join(root, '.test-output/real-powerpoint', layout)));
  fs.rmSync(out, { recursive: true, force: true });
  const framesDir = path.join(out, 'frames');
  fs.mkdirSync(framesDir, { recursive: true });
  if (execFileSync('tasklist', ['/FI', 'IMAGENAME eq POWERPNT.EXE']).toString().includes('POWERPNT')) throw Error('PowerPoint is running. Save and close your documents first.');
  const files = await makeFixtures(path.join(out, 'fixtures'), live);

  const helpers = [];
  const frames = {}, windowLog = [];
  const report = { started: new Date().toISOString(), layout, executable: executable || source, steps: [] };
  let app;
  try {
    app = await electron.launch({
      ...(executable ? { executablePath: executable } : { args: [source] }),
      env: { ...process.env, STAGEDECK_TEST_DATA: path.join(out, 'data'), STAGEDECK_TEST_PORT: '49364', STAGEDECK_TRACE: path.join(out, 'trace.log') }
    });
    const page = await app.firstWindow();
    const state = () => page.evaluate(() => window.stage.getState());
    const command = (name, payload = {}) => page.evaluate(([name, payload]) => window.stage.command(name, payload), [name, payload]);
    const until = async (check, timeout, message) => { const deadline = Date.now() + timeout; while (Date.now() < deadline) { const v = await check(); if (v) return v; await sleep(50); } throw Error(message); };
    await until(async () => (await state()).current, 30000, 'StageDeck did not start.');

    const displays = await app.evaluate(({ screen }) => screen.getAllDisplays().map(d => ({ id: d.id, label: d.label, internal: d.internal, bounds: d.bounds, scaleFactor: d.scaleFactor, physical: screen.dipToScreenRect(null, d.bounds) })));
    const pick = where => displays.filter(d => where === 'both' || (where === 'internal') === !!d.internal);
    const slides = slidesOn === 'none' ? [] : pick(slidesOn), notes = notesOn === 'none' ? [] : pick(notesOn);
    if (!slides.length) throw Error('Pick at least one Slides screen.');
    if (notes.some(d => slides.includes(d))) throw Error('A screen cannot be Slides and Notes at once.');
    for (const d of displays) d.role = slides.includes(d) ? 'slides' : notes.includes(d) ? 'notes' : 'none';
    report.displays = displays;
    const outputs = displays.filter(d => d.role !== 'none');
    const nativeOutput = slides.length === 1 && notes.length <= 1;
    report.nativeOutput = nativeOutput;
    console.log(`Layout ${layout}: ${displays.map(d => `${d.label || d.id} (${d.internal ? 'laptop' : 'external'}, ${d.physical.width}x${d.physical.height} @${Math.round(d.scaleFactor * 100)}%) = ${d.role}`).join(', ')}; ${nativeOutput ? 'PowerPoint full-screen windows' : 'captured outputs'}`);

    const paths = Object.values(files);
    assert((await command('import', { paths })).count === paths.length, 'Import failed.');
    await until(async () => !(await state()).busy, 90000, 'Import did not finish.');
    // Windows previews come from PowerPoint, which quits again afterwards.
    await until(() => !execFileSync('tasklist', ['/FI', 'IMAGENAME eq POWERPNT.EXE']).toString().includes('POWERPNT'), 20000, 'PowerPoint did not quit after the previews.');
    assert((await command('display-roles', { roles: Object.fromEntries(displays.map(d => [d.id, d.role])) })).ok, 'Roles were refused.');
    // The desk sits where an operator would have it: on the Notes screen, or on
    // a screen without a role.
    const desk = displays.find(d => d.role === 'none') || notes[0] || displays.find(d => d.internal) || displays[0];
    await app.evaluate(({ BrowserWindow }, bounds) => {
      const main = BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('index.html'));
      main.setBounds({ x: bounds.x + 40, y: bounds.y + 40, width: Math.min(1430, bounds.width - 80), height: Math.min(940, bounds.height - 80) });
    }, desk.bounds);
    const slot = name => (state().then(s => s.current.slots.findIndex(x => x?.name === name)));
    const index = { A: await slot('Real A'), B: await slot('Real B'), P: await slot('Real P'), ...(live ? { V: await slot('Real V') } : {}) };

    // Helpers: desktop stand-in, one sampler per screen, the window log.
    const backdrop = ps('windows-backdrop.ps1', ['-Bounds', displays.map(d => rectText(d.physical)).join(';'), '-Color', COLORS.desktop.join(',')], 'pipe');
    helpers.push(backdrop);
    const replies = [];
    const backdropErrors = lines(backdrop, line => replies.push(line.trim()));
    const deskHandle = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find(w => w.webContents.getURL().includes('index.html')).getNativeWindowHandle().readBigUInt64LE().toString());
    // The active window before each step: another app's window on the Slides screen, or the desk.
    const activate = async () => {
      const count = replies.length;
      backdrop.stdin.write(foreground === 'stagedeck' ? `focus ${deskHandle}\n` : `front ${displays.indexOf(slides[0])}\n`);
      const reply = await until(() => replies.slice(count).find(r => /focused/.test(r)), 3000, 'The test window did not answer.');
      return reply.startsWith('focused');
    };
    // A clicker's key into the active window, and PowerPoint's close button.
    const ask = async (line, pattern) => {
      const count = replies.length;
      backdrop.stdin.write(line + '\n');
      return until(() => replies.slice(count).find(r => pattern.test(r)), 5000, `No answer to ${line}.`);
    };
    const key = keys => async () => { const reply = await ask(`key ${keys}`, /sent/); return reply.startsWith('sent') ? { ok: true } : { ok: false, error: `${keys} not typed: ${reply}` }; };
    const closeOffice = async () => {
      const editor = windowLog.at(-1).windows.find(w => w.process === 'powerpnt' && w.className === 'PPTFrameClass');
      if (!editor) return { ok: false, error: 'No PowerPoint window to close.' };
      const reply = await ask(`close ${editor.handle}`, /closed/);
      return { ok: reply.startsWith('closed'), error: reply.startsWith('closed') ? '' : reply };
    };
    for (const display of displays) {
      const label = display.internal ? 'laptop' : 'external';
      display.name = label;
      frames[label] = [];
      const sampler = ps('windows-screen-sampler.ps1', ['-Output', framesDir, '-Bounds', rectText(display.physical), '-Colors', NAMES.map(n => COLORS[n].join(',')).join(';'), '-Label', label, '-SaveChanges']);
      helpers.push(sampler);
      lines(sampler, line => {
        const [time, black, editor, red, green, blue, ...shares] = line.trim().split(' ').map(Number);
        if (Number.isFinite(time) && shares.length === NAMES.length) frames[label].push({ time, black, color: [red, green, blue], shares });
      });
    }
    const logger = ps('windows-window-log.ps1', []);
    helpers.push(logger);
    lines(logger, line => {
      try {
        const entry = JSON.parse(line);
        windowLog.push({ time: entry.t, foreground: entry.f, windows: entry.w.map(([handle, pid, processName, className, title, x, y, width, height, flags]) => ({ handle, pid, process: processName.toLowerCase(), className, title, x, y, width, height, topmost: !!(flags & 1), minimized: !!(flags & 2), clickThrough: !!(flags & 4), transparent: !!(flags & 8) })) });
      } catch {}
    });
    // Windows opens a background process's new windows behind the active app,
    // so the operator's own windows may cover the stand-in: it comes to the
    // front on every screen.
    for (let i = 0; i < displays.length; i++) await ask(`front ${i}`, /focused/);
    await until(() => displays.every(d => frames[d.name].length && frames[d.name].at(-1).shares[0] > 0.8) && windowLog.length, 30000, 'The samplers never saw the test desktop on every screen. ' + backdropErrors());
    for (const d of displays) {
      const recent = frames[d.name].slice(-40);
      d.samplesPerSecond = Math.round((recent.length - 1) / ((recent.at(-1).time - recent[0].time) / 1000));
    }
    console.log('Samples per second: ' + displays.map(d => `${d.name} ${d.samplesPerSecond}`).join(', '));

    // --streamdeck: the real Elgato plugin reads this test's StageDeck
    // connection (STAGEDECK_TEST_DATA), never the owner's library, and talks
    // to a stand-in for the Stream Deck app that presses its keys.
    let press = null;
    const pluginExe = argument('streamdeck', '');
    if (pluginExe) {
      const exe = pluginExe === 'installed' ? path.join(process.env.APPDATA, 'Elgato/StreamDeck/Plugins/com.stagedeck.presentations.sdPlugin/windows/StageDeckPlugin.exe') : path.resolve(pluginExe);
      const { WebSocketServer } = require('ws');
      const host = new WebSocketServer({ port: 0, host: '127.0.0.1' });
      await new Promise(resolve => host.on('listening', resolve));
      let deck = null; const painted = new Set();
      host.on('connection', socket => socket.on('message', raw => { const m = JSON.parse(raw); if (m.event === 'registerPlugin') deck = socket; if (m.event === 'setImage') painted.add(m.context); }));
      const plugin = spawn(exe, ['-port', String(host.address().port), '-pluginUUID', 'stagedeck-check', '-registerEvent', 'registerPlugin', '-info', JSON.stringify({ application: { language: 'en' }, devices: [{ id: 'check', type: 2, name: 'Stream Deck XL', size: { columns: 8, rows: 4 } }] })], { env: { ...process.env, STAGEDECK_TEST_DATA: path.join(out, 'data') }, stdio: 'ignore' });
      helpers.push({ kill: () => { plugin.kill(); host.close(); } });
      await until(() => deck, 15000, 'The Elgato plugin did not register.');
      for (let i = 0; i < 32; i++) deck.send(JSON.stringify({ event: 'willAppear', context: 'key-' + i, payload: { coordinates: { row: Math.floor(i / 8), column: i % 8 }, settings: {} } }));
      await until(async () => painted.size === 32 && (await state()).bridge.connected, 15000, 'The Elgato plugin did not reach StageDeck.');
      report.streamDeck = exe;
      console.log('Keys are pressed through ' + exe);
      press = slot => async () => {
        const before = await state();
        deck.send(JSON.stringify({ event: 'keyDown', context: 'key-' + slot, payload: {} }));
        deck.send(JSON.stringify({ event: 'keyUp', context: 'key-' + slot, payload: {} }));
        await until(async () => { const s = await state(); return s.busy || (s.live?.id || null) !== (before.live?.id || null); }, 10000, 'The key press never reached StageDeck.');
        await until(async () => !(await state()).busy, 60000, 'StageDeck stayed busy.');
        return { ok: true };
      };
    }
    const P = { slides: 'P1', notes: 'desktop' };
    const ppt = (slide) => ({ slides: slide, notes: 'presenter:' + slide });
    const off = { slides: 'desktop', notes: 'desktop' };
    const toggle = key => press ? press(index[key]) : () => command('toggle', { index: index[key] });
    const next = () => command('next');
    const wait = ms => async () => { await sleep(ms); return { ok: true }; };
    const pdfFirst = argument('sequence', 'full') === 'pdf';
    const steps = (pdfFirst ? [
      ['Start PDF first', toggle('P'), P, 'pdf'],
      ['Stop PDF', toggle('P'), off, null],
      ['Start PowerPoint', toggle('A'), ppt('A1'), 'pptx'],
      ['Stop PowerPoint', toggle('A'), off, null],
      ['Start PDF again', toggle('P'), P, 'pdf'],
      ['Stop PDF again', toggle('P'), off, null]
    ] : live ? [
      ['Start PowerPoint', toggle('A'), ppt('A1'), 'pptx'],
      ['Clicker Page Down', key('{PGDN}'), ppt('A2'), 'pptx'],
      ['Clicker Page Up', key('{PGUP}'), ppt('A1'), 'pptx'],
      ['Keyboard Right arrow', key('{RIGHT}'), ppt('A2'), 'pptx'],
      ['StageDeck previous', () => command('previous'), ppt('A1'), 'pptx'],
      ['StageDeck next', next, ppt('A2'), 'pptx'],
      // A2 is the last slide: one press too many must not end the show.
      ['StageDeck next on the last slide', next, ppt('A2'), 'pptx'],
      ['Clicker Page Down on the last slide', key('{PGDN}'), ppt('A2'), 'pptx', 'PowerPoint draws its black end-of-show screen until StageDeck takes the show back to the last slide.'],
      ['Esc in the slide show', key('{ESC}'), off, null, 'PowerPoint draws its show black before it closes it.'],
      ['Start PDF', toggle('P'), P, 'pdf'],
      ['PDF Page Down', key('{PGDN}'), { slides: 'P2', notes: 'desktop' }, 'pdf'],
      ['PDF Page Up', key('{PGUP}'), P, 'pdf'],
      ['Stop PDF', toggle('P'), off, null],
      ['Start video slide', toggle('V'), { slides: null, notes: null }, 'pptx'],
      ['Video plays', wait(4000), { slides: null, notes: null }, 'pptx'],
      ['Stop video slide', toggle('V'), off, null],
      ['Start PowerPoint again', toggle('A'), ppt('A1'), 'pptx'],
      // After a switch PowerPoint stays open: no editor may be left to show.
      ['PowerPoint → PowerPoint', toggle('B'), ppt('B1'), 'pptx'],
      ['Esc after a switch', key('{ESC}'), off, null, 'PowerPoint draws its show black before it closes it.'],
      ['Start PowerPoint a third time', toggle('A'), ppt('A1'), 'pptx'],
      ['PowerPoint → PowerPoint again', toggle('B'), ppt('B1'), 'pptx'],
      ['Close PowerPoint by hand', closeOffice, off, null, 'PowerPoint draws its show black before it closes it.']
    ] : [
      ['First PowerPoint start', toggle('A'), ppt('A1'), 'pptx'],
      ['Next slide', next, ppt('A2'), 'pptx'],
      ...(short ? [['Stop PowerPoint', toggle('A'), off, null]] : [
        ['PowerPoint → PowerPoint', toggle('B'), ppt('B1'), 'pptx'],
        ['PowerPoint → PDF', toggle('P'), P, 'pdf'],
        ['PDF → PowerPoint', toggle('A'), ppt('A1'), 'pptx'],
        ['Stop PowerPoint', toggle('A'), off, null],
        ['Start PDF', toggle('P'), P, 'pdf'],
        ['Stop PDF', toggle('P'), off, null],
        ['Start PDF again', toggle('P'), P, 'pdf'],
        ['Stop PDF again', toggle('P'), off, null],
        ['Start PDF a third time', toggle('P'), P, 'pdf'],
        ['PDF → PowerPoint again', toggle('B'), ppt('B1'), 'pptx'],
        ['Stop PowerPoint again', toggle('B'), off, null]
      ]),
      ...Array.from({ length: live ? 0 : repeat }, (_, i) => [[`Start PowerPoint, cycle ${i + 1}`, toggle('A'), ppt('A1'), 'pptx'], [`Stop PowerPoint, cycle ${i + 1}`, toggle('A'), off, null]]).flat()
    ]).map(([name, run, expect, live, own]) => ({ name, run, expect, live, own }));
    // In captured mode every screen shows the slides; PDF pages go to Slides screens only.
    // With no free screen the desk shares an output screen and is what that
    // screen shows once the show has ended.
    const expected = (step, display) => {
      const want = display.role === 'notes' && !nativeOutput ? null : nativeOutput || display.role === 'slides' ? step.expect[display.role] : null;
      return want === 'desktop' && display === desk && display.role === 'slides' ? null : want;
    };

    for (const step of steps) {
      await sleep(1500);
      const before = await state();
      // Next, and any key while a show runs, leaves the active window alone.
      if (step.run !== next && !/^(Clicker|Keyboard|PDF Page|Esc|Video plays|Close PowerPoint|StageDeck (next|previous))/.test(step.name) && (foreground === 'stagedeck' || !before.live)) {
        step.foreground = await activate() ? foreground : 'unchanged';
        await sleep(100);
      }
      step.started = Date.now();
      const result = await step.run();
      step.finished = Date.now();
      step.command = step.finished - step.started;
      step.ok = result?.ok === true;
      step.error = result?.error || '';
      // StageDeck learns of a key typed into PowerPoint by polling it.
      const after = await until(async () => { const s = await state(); return s.busy || ((s.live?.kind || null) !== step.live && Date.now() - step.finished < 10000) ? false : s; }, 30000, `${step.name}: StageDeck stayed busy.`);
      step.slide = after.live?.slide ?? null;
      if (live) step.powerpoint = execFileSync('tasklist', ['/FI', 'IMAGENAME eq POWERPNT.EXE']).toString().includes('POWERPNT') ? 'running' : 'not running';
      step.nativeOutputs = after.routing.nativeOutputs;
      step.liveKind = after.live?.kind || null;
      if (step.liveKind !== step.live) step.error ||= `live is ${step.liveKind}, expected ${step.live}`;
      if (after.lastError) step.error ||= after.lastError;
      step.previousNative = before.routing.nativeOutputs;
      // Wait for every screen to show what it should, then a moment longer.
      await until(() => outputs.every(d => { const want = expected(step, d); return !want || frames[d.name].some(f => f.time >= step.started && classify(f, d.role) === want); }), 15000, `${step.name}: the new content never appeared.`).catch(error => { step.error ||= error.message; });
      await sleep(900);
      step.settled = Date.now();
      const line = outputs.map(d => { const want = expected(step, d); const seen = want && frames[d.name].find(f => f.time >= step.started && classify(f, d.role) === want); return `${d.name} ${seen ? seen.time - step.started + ' ms' : '-'}`; }).join(', ');
      console.log(`${step.name}: command ${step.command} ms, visible ${line}${live ? `, live ${step.liveKind} slide ${step.slide}, PowerPoint ${step.powerpoint}` : ''}${step.error ? ' ERROR ' + step.error : ''}`);
    }
    await sleep(3000);
    report.ended = Date.now();
    report.powerpointAfter = execFileSync('tasklist', ['/FI', 'IMAGENAME eq POWERPNT.EXE']).toString().includes('POWERPNT') ? 'running' : 'not running';

    // A PowerPoint window may stay visible when it is the slide show on its
    // Slides screen or the Presenter View on its Notes screen.
    const allowed = (w, display) => nativeOutput &&
      (display.role === 'slides' ? same(w, display.physical) && w.className === 'screenClass' && !/Presenter/i.test(w.title)
        : display.role === 'notes' ? fills(w, display.physical) && /Presenter/i.test(w.title) : false);
    const problems = [], powerpointOwn = [];
    steps.forEach((step, i) => {
      // A step is judged until the next one begins, the last one until it settled.
      const end = steps[i + 1]?.started || step.settled || report.ended;
      step.screens = {};
      for (const display of outputs) {
        const own = frames[display.name].filter(f => f.time >= step.started && f.time < end);
        const span = (k) => (own[k + 1]?.time || end) - own[k].time;
        const labels = own.map(f => classify(f, display.role));
        const entryAt = time => { let found = null; for (const e of windowLog) { if (e.time > time) break; found = e; } return found; };
        const foreign = own.map(f => { const e = entryAt(f.time); return e ? foreignWindow(e.windows, display) : null; });
        const black = labels.reduce((sum, label, k) => sum + (label === 'black' && !foreign[k] ? span(k) : 0), 0);
        const disturbed = [...new Set(foreign.filter(Boolean))];
        // Runs of the same picture, for the report: e.g. A1 120 ms → desktop 900 ms → B1.
        const runs = [];
        labels.forEach((label, k) => { if (runs.at(-1)?.label === label) runs.at(-1).ms += span(k); else runs.push({ label, ms: span(k), from: own[k].time }); });
        const want = expected(step, display);
        const seen = want ? own.find(f => classify(f, display.role) === want) : null;
        // The window log: entries in force during this step.
        let office = 0; const offenders = new Map();
        const entries = windowLog.filter((e, k) => e.time < end && (windowLog[k + 1]?.time || end) > step.started);
        entries.forEach((entry, k) => {
          const from = Math.max(entry.time, step.started), to = Math.min(entries[k + 1]?.time || end, end);
          const problem = windowProblem(entry.windows, display, allowed);
          if (problem && to > from) { office += to - from; if (!offenders.has(problem)) offenders.set(problem, from); }
        });
        const screen = step.screens[display.name] = { role: display.role, black, office, visible: seen ? seen.time - step.started : null, sequence: runs.map(r => `${r.label} ${r.ms}`).join(' → '), offenders: [...offenders].map(([w, t]) => `${t - step.started} ms: ${w}`), ...(disturbed.length ? { disturbed } : {}) };
        const mixed = runs.filter(r => r.label === 'mixed' && !(display.role === 'notes' && !want));
        // Black that PowerPoint draws itself when a show is ended or overrun
        // from its own window is listed apart; Office windows still fail.
        const theirs = step.own && black && !office && !(want && !seen) && !step.error;
        if (theirs) powerpointOwn.push(`${step.name} [${display.name} ${display.role}]: ${black} ms black. ${step.own}`);
        if (black || office || (want && !seen) || step.error) {
          if (!theirs) problems.push(`${step.name} [${display.name} ${display.role}]: ${black} ms black, ${office} ms PowerPoint window${want && !seen ? ', new content not seen' : ''}${step.error ? ', error ' + step.error : ''}`);
          // Keep the frames and windows of the problem together.
          const folder = path.join(out, 'problems', `${String(i + 1).padStart(2, '0')} ${step.name.replace(/[^\w ,-]+/g, '-')}`);
          fs.mkdirSync(folder, { recursive: true });
          for (const file of fs.readdirSync(framesDir).filter(f => f.startsWith(display.name + '-'))) {
            const time = Number(file.match(/-(\d+)\.png$/)?.[1]);
            if (time >= step.started - 200 && time < end) fs.copyFileSync(path.join(framesDir, file), path.join(folder, `${time - step.started} ms ${file}`));
          }
          fs.writeFileSync(path.join(folder, 'windows.json'), JSON.stringify(entries.map(e => ({ at: e.time - step.started, windows: e.windows.filter(w => intersect(w, display.physical) > 0).map(w => `${w.process} ${w.className} "${w.title}" ${w.x},${w.y} ${w.width}x${w.height}${w.topmost ? ' topmost' : ''}${w.transparent ? ' transparent' : ''}`) })), null, 1));
        }
        if (mixed.length) screen.mixed = mixed.map(r => `${r.from - step.started} ms for ${r.ms} ms`);
      }
    });
    report.steps = steps.map(({ run, ...rest }) => rest);
    report.problems = problems;
    report.powerpointOwn = powerpointOwn;
    console.log('');
    console.log(`Step                              ${outputs.map(d => `${(d.name + ' ' + d.role).padEnd(35)}`).join('')}Command`);
    console.log(`                                  ${outputs.map(() => 'Black   Office  Visible'.padEnd(35)).join('')}`);
    for (const step of steps) console.log(step.name.padEnd(34) + outputs.map(d => { const s = step.screens[d.name]; return `${String(s.black).padStart(5)} ${String(s.office).padStart(7)} ${String(s.visible ?? '-').padStart(8)}`.padEnd(35); }).join('') + `${String(step.command).padStart(6)} ms`);
    console.log(`PowerPoint after the last stop: ${report.powerpointAfter}`);
    const disturbed = steps.flatMap(step => Object.entries(step.screens).filter(([, v]) => v.disturbed).map(([name, v]) => `${step.name} [${name}]: ${v.disturbed.join(', ')} in front, those frames not judged`));
    if (disturbed.length) console.log('\nOTHER PROGRAMS\n' + disturbed.join('\n'));
    if (powerpointOwn.length) console.log("\nPOWERPOINT'S OWN BLACK (the show was ended or overrun in PowerPoint, not by StageDeck)\n" + powerpointOwn.join('\n'));
    if (problems.length) { console.log('\nPROBLEMS\n' + problems.join('\n')); process.exitCode = 1; }
    else console.log(`\nPASS 0 ms black${powerpointOwn.length ? ' from StageDeck' : ''} and 0 ms PowerPoint windows on every output screen`);
  } catch (error) {
    report.error = error.stack;
    console.error(error);
    process.exitCode = 1;
  } finally {
    report.frames = frames;
    report.windowLog = windowLog;
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report));
    fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify({ ...report, frames: undefined, windowLog: undefined }, null, 1));
    if (app) await app.close().catch(() => {});
    for (const helper of helpers) helper.kill();
    console.log('Results: ' + out);
  }
})();

function assert(value, message) { if (!value) throw Error(message); }
