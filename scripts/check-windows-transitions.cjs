// Plays the transitions measured in docs/VERIFICATION.md on a Windows desktop,
// with simulated PowerPoint windows (scripts/fake-powerpoint.cjs), while
// scripts/windows-screen-sampler.ps1 samples the audience screen about 60
// times a second. The screen must never turn black or show PowerPoint's
// editor, and every step must end on its new output with no cover or frozen
// frame left behind. Run scripts/create-fixtures.cjs first. With --pro the same
// steps run in Pro mode, with the screen as an audience destination.
const { _electron: electron } = require('@playwright/test');
const { PDFDocument, rgb } = require('pdf-lib');
const { spawn } = require('node:child_process');
const readline = require('node:readline');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const pro = process.argv.includes('--pro');
const out = path.join(root, pro ? '.test-output/transitions-pro' : '.test-output/transitions');
const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// Colors drawn by scripts/fake-powerpoint.cjs, the PDF made here, and a backdrop
// that stands in for the desktop, so a black frame cannot pass for it.
const SLIDES = { deck1: [200, 40, 40], deck1next: [230, 110, 30], deck2: [40, 170, 70] };
const PAGE = [235, 235, 235];
const BACKDROP = [110, 90, 160];
const near = (frame, color, tolerance = 30) => frame.color.every((value, i) => Math.abs(value - color[i]) <= tolerance);
const blackFrame = frame => frame.black > 0.85;
const editorFrame = frame => frame.editor > 0.02;
const desktop = frame => !blackFrame(frame) && !editorFrame(frame) && !near(frame, PAGE, 35) && !Object.values(SLIDES).some(color => near(frame, color));
// A second Electron app paints the desktop stand-in below every other window.
const BACKDROP_APP = `const { app, BrowserWindow, screen } = require('electron');
app.whenReady().then(() => {
  const color = 'rgb(${BACKDROP.join(',')})';
  const window = new BrowserWindow({ ...screen.getPrimaryDisplay().bounds, frame: false, skipTaskbar: true, backgroundColor: color, title: 'StageDeck test desktop' });
  window.loadURL('data:text/html,' + encodeURIComponent('<body style="margin:0;background:' + color + '"></body>'));
});`;

async function until(check, timeout, message) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { const value = await check(); if (value) return value; await sleep(50); }
  throw Error(message);
}

(async () => {
  if (process.platform !== 'win32') { console.log('Windows transition test: Windows required'); return; }
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const fixtures = path.join(root, '.test-output/fixtures');
  const decks = ['01 Otvaranje.pptx', '02 Gost predavač.pptx'].map(name => path.join(fixtures, name));
  for (const deck of decks) assert.ok(fs.existsSync(deck), 'Run scripts/create-fixtures.cjs first.');
  const pdf = path.join(out, '05 Light pages.pdf'), document = await PDFDocument.create();
  for (let i = 0; i < 3; i++) document.addPage([1280, 720]).drawRectangle({ x: 0, y: 0, width: 1280, height: 720, color: rgb(...PAGE.map(value => value / 255)) });
  fs.writeFileSync(pdf, await document.save());

  const frames = [];
  let app, backdrop, sampler;
  const report = { started: new Date().toISOString(), steps: [] };
  try {
    const backdropMain = path.join(out, 'backdrop.cjs');
    fs.writeFileSync(backdropMain, BACKDROP_APP);
    backdrop = await electron.launch({ args: [backdropMain] });
    sampler = spawn(powershell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'windows-screen-sampler.ps1'), '-Output', out], { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    let samplerErrors = '';
    sampler.stderr.on('data', chunk => { samplerErrors += chunk; });
    readline.createInterface({ input: sampler.stdout }).on('line', line => {
      const [time, black, editor, red, green, blue] = line.trim().split(' ').map(Number);
      if (Number.isFinite(time) && Number.isFinite(blue)) frames.push({ time, black, editor, color: [red, green, blue] });
    });
    await until(() => frames.length && near(frames.at(-1), BACKDROP), 45000, 'The screen sampler never saw the test desktop. ' + samplerErrors);
    // Calibration: a black screen and the editor's color, shown on purpose, must be seen.
    for (const [color, test, label] of [['#000000', blackFrame, 'black'], ['#ff00ff', editorFrame, 'the editor color']]) {
      const shown = Date.now();
      await backdrop.evaluate(async ({ BrowserWindow, screen }, color) => {
        const window = new BrowserWindow({ ...screen.getPrimaryDisplay().bounds, frame: false, show: false, backgroundColor: color });
        await window.loadURL('data:text/html,' + encodeURIComponent(`<body style="margin:0;background:${color}"></body>`));
        window.show(); window.moveTop();
        await new Promise(resolve => setTimeout(resolve, 500));
        window.destroy();
      }, color);
      await sleep(300);
      const seen = frames.filter(frame => frame.time >= shown && test(frame)).length;
      assert.ok(seen >= 3, `The screen sampler did not detect ${label} shown on purpose (${seen} frames).`);
    }
    await until(() => near(frames.at(-1), BACKDROP), 5000, 'The test desktop did not return after calibration.');

    app = await electron.launch({
      args: [root],
      env: { ...process.env, STAGEDECK_TEST_DATA: path.join(out, 'data'), STAGEDECK_TEST_PORT: '49363', STAGEDECK_FAKE_POWERPOINT: '1', STAGEDECK_TRACE: path.join(out, 'trace.log') }
    });
    const page = await app.firstWindow();
    const state = () => page.evaluate(() => window.stage.getState());
    const command = (name, payload = {}) => page.evaluate(([name, payload]) => window.stage.command(name, payload), [name, payload]);
    await until(async () => (await state()).current, 30000, 'StageDeck did not start.');
    assert.equal((await command('import', { paths: [...decks, pdf] })).count, 3);
    await until(async () => !(await state()).busy, 30000, 'Import did not finish.');
    const { displays, current } = await state();
    const roles = Object.fromEntries(displays.map(display => [display.id, display.primary ? 'slides' : 'none']));
    if (pro) {
      assert.equal((await command('pro-enable', { enabled: true })).ok, true);
      for (const destination of (await state()).pro.destinations) await command('pro-destination-remove', { id: destination.id });
      assert.equal((await command('pro-destination-add', { kind: 'display', displayId: displays.find(display => display.primary).id, content: 'slides' })).ok, true);
    } else assert.equal((await command('display-roles', { roles })).ok, true);
    const slot = name => current.slots.findIndex(s => s?.name === name);
    const [deck1, deck2, pages] = ['01 Otvaranje', '02 Gost predavač', '05 Light pages'].map(slot);
    assert.ok(deck1 >= 0 && deck2 >= 0 && pages >= 0, 'Imported decks were not found.');
    const toggle = index => command('toggle', { index });
    const steps = [
      { name: 'First PowerPoint start', run: () => toggle(deck1), shows: frame => near(frame, SLIDES.deck1), live: 'pptx' },
      { name: 'Next slide', run: () => command('next'), shows: frame => near(frame, SLIDES.deck1next), live: 'pptx' },
      { name: 'PowerPoint → PowerPoint', run: () => toggle(deck2), shows: frame => near(frame, SLIDES.deck2), live: 'pptx' },
      { name: 'PowerPoint → PDF', run: () => toggle(pages), shows: frame => near(frame, PAGE, 35), live: 'pdf' },
      { name: 'PDF → PowerPoint', run: () => toggle(deck1), shows: frame => near(frame, SLIDES.deck1), live: 'pptx' },
      { name: 'Stop PowerPoint', run: () => toggle(deck1), shows: desktop, live: null },
      { name: 'Start PDF', run: () => toggle(pages), shows: frame => near(frame, PAGE, 35), live: 'pdf' },
      { name: 'Stop PDF', run: () => toggle(pages), shows: desktop, live: null },
      // A PDF window's first frame after show() was black once in two runs.
      { name: 'Start PDF again', run: () => toggle(pages), shows: frame => near(frame, PAGE, 35), live: 'pdf' },
      { name: 'Stop PDF again', run: () => toggle(pages), shows: desktop, live: null },
      { name: 'Start PDF a third time', run: () => toggle(pages), shows: frame => near(frame, PAGE, 35), live: 'pdf' },
      { name: 'PDF → PowerPoint again', run: () => toggle(deck2), shows: frame => near(frame, SLIDES.deck2), live: 'pptx' },
      { name: 'Stop PowerPoint again', run: () => toggle(deck2), shows: desktop, live: null }
    ];
    for (const step of steps) {
      await sleep(1500);
      const started = Date.now();
      const result = await step.run();
      assert.equal(result?.ok, true, `${step.name}: ${result?.error}`);
      const finished = Date.now();
      const shown = await until(() => frames.find(frame => frame.time >= started && step.shows(frame)), 10000, `${step.name}: the new output never appeared on screen.`);
      // Covers and frozen frames are removed 120 ms after the new output shows.
      await sleep(700);
      const open = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(window => !window.isDestroyed() && window.isVisible()).map(window => window.webContents.getURL().split('?')[0].split('/').pop()));
      const after = await state();
      report.steps.push({ name: step.name, started, command: finished - started, visible: shown.time - started, windows: open });
      assert.equal(after.busy, false, `${step.name}: StageDeck is still busy.`);
      assert.equal(after.lastError, '', `${step.name}: ${after.lastError}`);
      assert.equal(after.live?.kind || null, step.live, `${step.name}: wrong live state.`);
      assert.ok(!open.includes('cover.html'), `${step.name}: a cover stayed on screen.`);
      if (pro) assert.equal(open.filter(name => name === 'destination.html').length, step.live ? 1 : 0, `${step.name}: wrong number of Pro outputs (${open.join(', ')}).`);
      else assert.equal(open.filter(name => name === 'pdf.html').length, step.live === 'pdf' ? 1 : 0, `${step.name}: wrong number of PDF outputs (${open.join(', ')}).`);
      assert.equal(open.filter(name => name === 'mirror.html').length, 0, `${step.name}: a mirror output stayed on screen.`);
    }
    await sleep(1000);
    const end = Date.now();
    // Each step owns the frames from its start until the next step starts.
    const problems = [];
    report.steps.forEach((step, index) => {
      const next = report.steps[index + 1]?.started || end;
      const own = frames.filter(frame => frame.time >= step.started && frame.time < next);
      const length = test => own.reduce((sum, frame, i) => sum + (test(frame) ? (own[i + 1]?.time || next) - frame.time : 0), 0);
      step.frames = own.length;
      step.black = length(blackFrame);
      step.editor = length(editorFrame);
      if (step.black || step.editor) problems.push(`${step.name}: ${step.black} ms black, ${step.editor} ms of the PowerPoint editor`);
    });
    const sampled = frames.filter(frame => frame.time >= report.steps[0].started && frame.time < end);
    report.samplesPerSecond = Math.round(sampled.length / ((end - report.steps[0].started) / 1000));
    console.log('Step                       Black   Editor  Visible after  Command');
    for (const step of report.steps) console.log(`${step.name.padEnd(26)} ${String(step.black).padStart(5)} ms ${String(step.editor).padStart(5)} ms ${String(step.visible).padStart(8)} ms ${String(step.command).padStart(8)} ms`);
    console.log(`Screen samples: ${report.samplesPerSecond} per second`);
    assert.ok(report.samplesPerSecond >= 15, 'The screen was sampled too rarely to see short black frames.');
    assert.deepEqual(problems, [], 'The audience screen showed black or PowerPoint itself:\n' + problems.join('\n'));
    report.result = 'passed';
    console.log('PASS no black frames or Office windows on the audience screen, and every step ended on its new output');
  } catch (error) {
    report.result = 'failed';
    report.error = error.stack;
    throw error;
  } finally {
    report.frames = frames;
    fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
    if (app) await app.close().catch(() => {});
    if (backdrop) await backdrop.close().catch(() => {});
    sampler?.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
