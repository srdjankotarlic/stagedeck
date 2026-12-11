// Exercises the real Windows capture path without requiring an Office license.
const { _electron: electron, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  if (process.platform !== 'win32') { console.log('Windows capture test: Windows required'); return; }
  const root = path.resolve(__dirname, '..'), folder = path.join(root, '.test-output/capture');
  fs.mkdirSync(folder, { recursive: true });
  const bootstrap = path.join(folder, 'main.cjs');
  fs.writeFileSync(bootstrap, `const {app,BrowserWindow}=require('electron');
    app.whenReady().then(async()=>{
      globalThis.captureErrors=[];
      globalThis.source=new BrowserWindow({width:640,height:360,show:true});
      await source.loadURL('data:text/html,<body style="margin:0;background:rgb(180,40,30)"><script>let n=0;setInterval(()=>{document.body.style.background=++n%2?"rgb(30,150,70)":"rgb(180,40,30)"},500)</script>');
      globalThis.mirrors=new (require(${JSON.stringify(path.join(root, 'src/mirror-outputs.cjs'))}).MirrorOutputs)(error=>captureErrors.push(error.message));
      globalThis.removeWindow=require(${JSON.stringify(path.join(root, 'src/output-covers.cjs'))}).removeWindow;
    });`);
  const app = await electron.launch({ args: [bootstrap] });
  try {
    await app.firstWindow();
    await expect.poll(() => app.evaluate(() => Boolean(globalThis.mirrors))).toBe(true);
    const snapshot = await app.evaluate(async ({ screen }) => {
      const display = screen.getPrimaryDisplay();
      const handle = source.getNativeWindowHandle().readBigUInt64LE().toString();
      await mirrors.start('Capture fixture.pptx', { slides: [display], notes: [], mirrorAll: true }, { slides: handle });
      return mirrors.snapshot();
    });
    assert.equal(snapshot.length, 1); assert.equal(snapshot[0].ready, true);
    const output = (await app.windows()).find(w => w.url().includes('/mirror.html'));
    assert.ok(output);
    const pixels = () => output.evaluate(() => {
      const v = document.querySelector('video'), c = document.createElement('canvas'); c.width = 16; c.height = 9;
      c.getContext('2d').drawImage(v, 0, 0, 16, 9); return c.toDataURL();
    });
    const before = await pixels();
    await expect.poll(pixels, { timeout: 10000 }).not.toBe(before);
    assert.deepEqual(await app.evaluate(() => captureErrors), []);
    // The next deck is starting: the output stops capturing but keeps its last frame on screen.
    const frozen = await app.evaluate(() => { globalThis.frozen = mirrors.freeze(); return frozen.map(entry => entry.window.getTitle()); });
    assert.deepEqual(frozen, ['StageDeck frozen output']);
    const still = () => output.evaluate(() => {
      const canvas = document.querySelector('canvas'), video = document.querySelector('video'), c = document.createElement('canvas'); c.width = 16; c.height = 9;
      if (canvas.hidden || !canvas.width) return { shown: false };
      c.getContext('2d').drawImage(canvas, 0, 0, 16, 9);
      const data = c.getContext('2d').getImageData(0, 0, 16, 9).data; let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += data[i] + data[i + 1] + data[i + 2];
      return { shown: true, video: !video.hidden, capturing: !!video.srcObject?.getVideoTracks().some(track => track.readyState === 'live'), brightness: Math.round(sum / (data.length / 4) / 3) };
    });
    // On Windows the still frame is drawn under the paused video first, and the
    // video goes a few frames later.
    await expect.poll(async () => { const f = await still(); return f.shown && !f.video && !f.capturing; }, { timeout: 5000 }).toBe(true);
    const frame = await still();
    assert.equal(frame.video, false, 'the live video must be replaced by the still frame');
    assert.equal(frame.capturing, false, 'capture must stop while the frame is held');
    assert.ok(frame.brightness > 40, `the held frame must show the last picture, not black (brightness ${frame.brightness})`);
    assert.equal(await app.evaluate(({ BrowserWindow }) => frozen.every(entry => !entry.window.isDestroyed() && entry.window.isVisible())), true, 'the frozen output must stay on screen');
    await app.evaluate(() => Promise.all(frozen.map(entry => removeWindow(entry.window))));
    // A removed window turns transparent at once and is destroyed a moment later.
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(window => !window.isDestroyed() && window.webContents.getURL().includes('mirror.html') && window.getOpacity() > 0).length), { timeout: 2000 }).toBe(0);
    await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(window => !window.isDestroyed() && window.webContents.getURL().includes('mirror.html')).length), { timeout: 2000 }).toBe(0);
    assert.deepEqual(await app.evaluate(() => captureErrors), [], 'holding and removing a frozen output is not a capture failure');
    await app.evaluate(() => mirrors.stop());
    console.log('PASS Windows source handle selection, automatic capture without a click, real changing frames, a held last frame and complete stop');
  } finally { await app.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
