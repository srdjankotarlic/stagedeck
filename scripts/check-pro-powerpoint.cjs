// Pro mode with PowerPoint: the simulated one by default, or the real one with
// STAGEDECK_REAL=1 (and STAGEDECK_TEST_EXE for a packaged app). It uses the
// screen for a few seconds and its own decks and library.
const { _electron: electron, expect } = require('@playwright/test');
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const root = path.join(__dirname, '..'), out = path.join(root, '.test-output'), data = path.join(out, 'pro-ppt-data'), shots = path.join(out, 'pro-ppt'), real = process.env.STAGEDECK_REAL === '1';
// macOS gives an app its own permissions only when the system starts it.
async function openLikeFinder(bundle) {
  const { execFileSync } = require('node:child_process'), { chromium } = require('@playwright/test'), port = 49391;
  const env = { STAGEDECK_TEST_DATA: data, STAGEDECK_TEST_PORT: '49374', STAGEDECK_TEST_PRO_PORT: '49490', STAGEDECK_TRACE: path.join(shots, 'trace.txt') };
  execFileSync('open', ['-n', ...Object.entries(env).flatMap(([k, v]) => ['--env', `${k}=${v}`]), bundle, '--args', `--remote-debugging-port=${port}`]);
  let browser; await expect.poll(async () => { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null); return !!browser; }, { timeout: 20000 }).toBe(true);
  const pages = () => browser.contexts().flatMap(c => c.pages()), executable = path.join(bundle, 'Contents/MacOS/StageDeck');
  return {
    windows: async () => pages(), evaluate: async () => {},
    firstWindow: async () => { await expect.poll(() => pages().some(p => p.url().endsWith('/index.html'))).toBe(true); return pages().find(p => p.url().endsWith('/index.html')); },
    close: async () => { const pid = execFileSync('lsof', ['-ti', `tcp:${port}`, '-sTCP:LISTEN']).toString().trim(); assert.ok(execFileSync('ps', ['-o', 'command=', '-p', pid]).toString().startsWith(executable)); process.kill(Number(pid), 'SIGTERM'); await expect.poll(() => { try { process.kill(Number(pid), 0); return true; } catch { return false; } }, { timeout: 15000 }).toBe(false); }
  };
}
(async () => {
  for (const dir of [data, shots]) { fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); }
  const decks = path.join(out, 'pro-ppt-decks'); fs.mkdirSync(decks, { recursive: true });
  const files = (await require('./demo-files.cjs').generate(decks)).slice(0, 5);
  const app = process.env.STAGEDECK_OPEN ? await openLikeFinder(process.env.STAGEDECK_OPEN) : await electron.launch({ ...(process.env.STAGEDECK_TEST_EXE ? { executablePath: process.env.STAGEDECK_TEST_EXE } : { args: [root] }), env: { ...process.env, ...(real ? {} : { STAGEDECK_FAKE_POWERPOINT: '1' }), STAGEDECK_TEST_DATA: data, STAGEDECK_TEST_PORT: '49374', STAGEDECK_TEST_PRO_PORT: '49490', STAGEDECK_TRACE: path.join(shots, 'trace.txt') } });
  try {
    const page = await app.firstWindow(); await page.waitForSelector('.slot');
    const state = () => page.evaluate(() => window.stage.getState()), cmd = async (name, payload) => { const r = await page.evaluate(([n, p]) => window.stage.command(n, p), [name, payload]); assert.equal(r.ok, true, name + ': ' + r.error); return r; };
    const wait = async (check, message) => { try { await expect.poll(async () => !!check(await state()), { timeout: 30000, message }).toBe(true); } catch (error) { const s = await state(); console.log('STATE', message, JSON.stringify({ live: s.live, busy: s.busy, loading: s.loading, error: s.lastError, ppt: s.pptError, request: s.pro.request, destinations: s.pro.destinations?.map(d => [d.content, d.status]) })); throw error; } };
    const first = await state(); console.log('displays', first.displays.length, 'capture allowed', first.routing.captureAllowed); if (!first.routing.captureAllowed) { console.log('SKIP: this build has no Screen Recording permission.'); return; }
    await cmd('setup-seen'); await cmd('import', { paths: files }); await wait(s => s.current.slots.filter(Boolean).length === 5);
    await cmd('pro-enable', { enabled: true }); for (const d of (await state()).pro.destinations) await cmd('pro-destination-remove', { id: d.id });
    const own = first.routing.controlId, host = first.displays.find(d => d.id !== own) || first.displays[0];
    const slides = (await cmd('pro-destination-add', { kind: 'display', displayId: host.id, content: 'slides' })).id, stage = (await cmd('pro-destination-add', { kind: 'window', content: 'stage', name: 'Stage' })).id;
    const slots = (await state()).current.slots, eventId = (await state()).current.id;
    for (const i of [0, 1]) await cmd('pro-speaker-add', { speaker: { name: ['Ana', 'Marko'][i], slotId: slots[i].id } });
    await cmd('pro-stage', { patch: { access: 'direct' } });
    const windows = async id => (await Promise.all((await app.windows()).filter(w => w.url().includes('destination.html')).map(async w => { try { return [w, await w.title(), await w.evaluate(() => document.body.dataset.screen)]; } catch (error) { if (w.isClosed()) return null; throw error; } }))).filter(Boolean);
    await expect.poll(async () => (await windows()).some(w => w[2] === 'people')).toBe(true); const speaker = (await windows()).find(w => w[2] === 'people')[0];
    const hash = w => w.evaluate(() => { const c = [...document.querySelectorAll('canvas')].find(c => c.width > 100 && c.offsetParent !== null || c.id === 'full' && c.width > 100); if (!c) return ''; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 997) h = h * 31 + d[i] | 0; return c.width + 'x' + c.height + ':' + h; });
    // The speaker starts by a click on this computer.
    fs.appendFileSync(path.join(shots, 'marks.txt'), `${Date.now()} first-start\n`);
    await speaker.evaluate(() => document.querySelector('.tile').click()); await speaker.evaluate(() => document.querySelector('[data-start]').click());
    await wait(s => s.live?.id === slots[0].id && !s.busy, 'first deck'); await expect.poll(() => hash(speaker)).not.toBe('');
    assert.match(await speaker.locator('#notes').textContent(), /Introduce the speaker/, 'notes come from the file');
    const audience = (await windows()).find(w => w[0] !== speaker)[0]; await expect.poll(() => hash(audience)).not.toBe(''); const a = await hash(audience);
    await speaker.screenshot({ path: path.join(shots, 'stage.png') }); await audience.screenshot({ path: path.join(shots, 'audience.png') });
    await cmd('next'); await wait(s => s.live?.slide === 2, 'slide 2'); await expect.poll(() => hash(audience)).not.toBe(a);
    // Switching while live never shows an empty output.
    const watch = audience.evaluate(() => new Promise(done => { const seen = new Set(); const end = Date.now() + 9000; const tick = () => { seen.add(document.body.dataset.screen + ':' + (document.getElementById('full').width > 100)); if (Date.now() < end && !window.stopWatch) setTimeout(tick, 15); else done([...seen]); }; tick(); }));
    await cmd('play', { id: slots[1].id, eventId }); await wait(s => s.live?.id === slots[1].id && !s.busy, 'second deck'); await audience.evaluate(() => { window.stopWatch = true; });
    assert.deepEqual(await watch, ['output:true'], 'a switch holds the last picture');
    await cmd('play', { id: slots[4].id, eventId }); await wait(s => s.live?.kind === 'pdf' && !s.busy, 'to PDF'); await cmd('play', { id: slots[0].id, eventId }); await wait(s => s.live?.id === slots[0].id && !s.busy, 'from PDF');
    const removed = await page.evaluate(id => window.stage.command('pro-destination-remove', { id }), slides); assert.equal(removed.ok, false, 'the monitor PowerPoint uses stays covered'); await cmd('dismiss-error');
    await cmd('pro-destination-update', { id: slides, content: 'off' }); await expect.poll(() => audience.evaluate(() => document.body.dataset.screen)).toBe('standby'); await cmd('pro-destination-update', { id: slides, content: 'slides' }); await expect.poll(() => hash(audience)).not.toBe('');
    await cmd('stop'); await wait(s => !s.live && !s.busy, 'stop'); await expect.poll(async () => (await windows()).length).toBe(host.id === own ? 1 : 2); assert.equal((await state()).lastError, '');
    if (host.id !== own) {
      // Stage View full screen on the second monitor: the speaker starts there and the operator reroutes it live.
      const mark = name => { fs.appendFileSync(path.join(shots, 'marks.txt'), `${Date.now()} ${name}\n`); };
      mark('stage-idle'); await cmd('pro-destination-update', { id: slides, content: 'stage' });
      const full = (await windows()).find(w => w[0] !== speaker)[0]; await expect(full.locator('.tile')).toHaveCount(2);
      assert.deepEqual(await full.evaluate(() => [innerWidth, innerHeight]), [host.width, host.height], 'Stage fills the monitor');
      await full.screenshot({ path: path.join(shots, 'second-monitor-stage.png') });
      mark('speaker-start'); await full.locator('.tile').nth(1).click(); await full.locator('[data-choice=notes]').click(); await full.locator('[data-start]').click();
      await wait(s => s.live?.id === slots[1].id && !s.busy, 'start on the second monitor'); mark('stage-live');
      await full.locator('#next-slide').click(); await wait(s => s.live?.slide === 2, 'next on the second monitor'); await expect(full.locator('#counter')).toHaveText('2 / 3');
      await full.screenshot({ path: path.join(shots, 'second-monitor-live.png') });
      mark('to-slides'); await cmd('pro-destination-update', { id: slides, content: 'slides' }); await expect.poll(() => full.evaluate(() => document.body.dataset.screen)).toBe('output'); await expect.poll(() => hash(full)).not.toBe('');
      mark('to-stage'); await cmd('pro-destination-update', { id: slides, content: 'stage' }); await full.locator('#finish').click(); await full.locator('.actions .primary').click(); await wait(s => !s.live && !s.busy, 'finish on the second monitor');
      await expect(full.locator('.tile')).toHaveCount(2); mark('end'); assert.equal((await state()).lastError, '');
    }
    console.log('Pro PowerPoint test passed (' + (real ? 'real PowerPoint' : 'simulated') + ').');
  } finally { await app.evaluate(() => {}).catch(() => {}); await app.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
