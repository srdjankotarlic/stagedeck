// Every public screenshot, taken from the real app at Retina size with the sample conference in sample-show.cjs.
// Nothing goes full screen: the audience picture comes from Pro mode's window destination.
const { _electron, chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), sharp = require('sharp');
const { generate } = require('./sample-show.cjs');
const root = path.join(__dirname, '..'), output = path.join(root, 'docs/media'), temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'stagedeck-public-'));
const masters = process.env.STAGEDECK_CAPTURE_MASTERS; if (masters) fs.mkdirSync(masters, { recursive: true });
async function save(target, name) {
  // The computer's own pointer may rest over the window: no hover states in the pictures.
  await target.evaluate(() => { if (!document.getElementById('still')) document.head.insertAdjacentHTML('beforeend', '<style id="still">*{pointer-events:none!important}</style>'); });
  await target.waitForTimeout(150);
  let png = await target.screenshot({ timeout: 15000, scale: 'device' });
  if (await target.locator('.titlebar').count()) { const { width, height } = await sharp(png).metadata(); png = await sharp(png).extract({ left: 0, top: 104, width, height: height - 104 }).toBuffer(); } // the strip where macOS draws the window buttons
  await target.evaluate(() => document.getElementById('still')?.remove());
  if (masters) fs.writeFileSync(path.join(masters, name + '.png'), png);
  if (name.startsWith('wide-')) return; // only for the photographs, see compose-photos.py
  await sharp(png).resize({ width: 2000, withoutEnlargement: true }).webp({ quality: 88 }).toFile(path.join(output, name + '.webp'));
}
(async () => {
  const { files } = await generate(temporary);
  const app = await _electron.launch({ args: [root], env: { ...process.env, STAGEDECK_TEST_DATA: path.join(temporary, 'library'), STAGEDECK_TEST_PORT: '49374', STAGEDECK_TEST_PRO_PORT: '49484' } });
  let browser;
  try {
    const page = await app.firstWindow(), cmd = (name, payload) => page.evaluate(([n, p]) => window.stage.command(n, p), [name, payload]), state = () => page.evaluate(() => window.stage.getState());
    const wait = check => expect.poll(async () => !!check(await state()), { timeout: 20000 }).toBe(true);
    await page.waitForSelector('.slot'); const cdp = await page.context().newCDPSession(page);
    const metrics = async (width, height) => { await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false }); await page.waitForTimeout(400); };
    const wide = async name => { if (!masters) return; await metrics(1600, 953); await save(page, 'wide-' + name); await metrics(1430, 940); };
    await metrics(1430, 940);
    if (await page.locator('#close-setup').isVisible()) await page.locator('#close-setup').click();
    await cmd('event-rename', { name: 'Ferry Days · Main stage' }); assert.equal((await cmd('import', { paths: files })).count, files.length);
    await expect.poll(() => page.locator('.slot-preview img').count(), { timeout: 40000 }).toBe(files.length);
    for (const [index, label] of [[0, 'DOORS'], [1, 'EMMA'], [2, 'MAYA'], [3, 'DAVID'], [4, 'PROG'], [5, 'PANEL'], [6, 'LUNCH'], [7, 'INES'], [8, 'LUCAS'], [9, 'PRIZE'], [10, 'CLOSE'], [11, 'OUT']]) await cmd('key-label', { index, label, size: 48, layout: 'title' });
    await expect(page.locator('[data-index="1"] .key-label-button')).toHaveText('EMMA'); await page.waitForTimeout(500);
    await save(page, 'stage-deck-powerpoint-pdf-grid'); await wide('grid');
    await page.locator('[data-index="2"] .slot-trigger').click(); await expect(page.locator('#go')).toBeEnabled(); await save(page, 'cue-presentation-with-go'); await page.locator('#clear-cue').click();
    await page.locator('[data-theme="light"]').click(); await expect(page.locator('html')).toHaveAttribute('data-theme', 'light'); await page.waitForTimeout(300); await save(page, 'stage-deck-light-theme');
    await page.locator('[data-theme="dark"]').click();
    await page.locator('[data-index="2"] .key-label-button').click(); await expect(page.locator('#key-preview')).toHaveAttribute('src', /^data:image\/png/); await page.locator('#key-size').selectOption('40'); await page.waitForTimeout(500); await save(page, 'stream-deck-xl-key-label'); await page.locator('#cancel-key').click();
    // powerpoint-presenter-view-display-routing.webp needs two real monitors and was taken by hand.
       await page.locator('#setup').click(); await save(page, 'elgato-stream-deck-plugin-setup'); await page.locator('#language').selectOption('sr'); await page.locator('#close-setup').click(); await save(page, 'stage-deck-serbian-interface'); await cmd('language', { language: 'en' });

    await cmd('pro-enable', { enabled: true }); for (const d of (await state()).pro.destinations) await cmd('pro-destination-remove', { id: d.id });
    const add = (kind, content, name) => cmd('pro-destination-add', { kind, content, name });
    const tabletId = (await add('network', 'stage', 'Lectern tablet')).id; await add('network', 'stage', 'Green room'); await add('network', 'slides', 'Lobby screen'); await add('window', 'slides', 'Rehearsal window');
    await wait(s => s.pro.destinations.find(d => d.id === tabletId).link);
    const slots = (await state()).current.slots.filter(Boolean);
    for (const [name, role, slot] of [['Emma Larsen', 'Host', 1], ['Maya Chen', 'The boat that still runs on time', 2], ['David Cole', 'Night boats', 3], ['Sofia Rossi', 'Who pays for the quay?', 5], ['Ines Duarte', 'Concrete that mussels like', 7], ['Lucas Meyer', 'Reading a tide table', 8]])
      assert.equal((await cmd('pro-speaker-add', { speaker: { name, role, slotId: slots[slot].id } })).ok, true);
    await cmd('pro-stage', { patch: { subtitle: 'Tap your name when you are ready' } });
    browser = await chromium.launch({ channel: 'chrome' });
    const tablet = await (await browser.newContext({ viewport: { width: 1112, height: 834 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
    await tablet.goto((await state()).pro.destinations.find(d => d.id === tabletId).link); await expect(tablet.locator('.tile')).toHaveCount(6);
    await tablet.waitForTimeout(800); await save(tablet, 'pro-stage-view-tablet'); await page.waitForTimeout(600); await save(page, 'pro-destinations');
    await page.locator('[data-tab=stage]').click(); await page.waitForTimeout(700); await save(page, 'pro-stage-view-editor');
    await tablet.setViewportSize({ width: 390, height: 844 }); await tablet.waitForTimeout(500); await save(tablet, 'pro-stage-view-phone'); await tablet.setViewportSize({ width: 1112, height: 834 });
    await tablet.locator('.tile').nth(1).tap(); await tablet.locator('[data-choice=notes]').tap(); await tablet.waitForTimeout(500); await save(tablet, 'pro-speaker-ready');
    await tablet.locator('[data-start]').tap(); await wait(s => s.pro.request); await page.locator('[data-tab=deck]').click(); await page.waitForTimeout(500); await save(page, 'pro-approve-request'); await wide('request');
    await page.locator('#pro-approve').click(); await wait(s => s.live && !s.busy); await page.waitForTimeout(1500); await save(page, 'live-status-and-slide-controls'); await wide('live');
    await page.locator('[data-tab=destinations]').click(); await page.waitForTimeout(1800); await save(page, 'pro-live-control'); await wide('destinations'); await tablet.waitForTimeout(400); await save(tablet, 'pro-speaker-live');
    await tablet.locator('#next-slide').tap(); await wait(s => s.live.slide === 2); await cmd('pro-message', { text: '5 minutes left' }); await tablet.waitForTimeout(900); await save(tablet, 'pro-message-to-speaker');
    await cmd('stop'); await wait(s => !s.live && !s.busy);
    // the audience output of the programme PDF
    await cmd('pro-message', { text: '' }); await page.locator('#pro-tabs [data-tab=deck]').click(); await page.locator('[data-index="4"] .slot-trigger').click(); await page.locator('#go').click(); await wait(s => s.live && !s.busy); await page.waitForTimeout(1500);
    await save(app.windows().find(w => /destination/.test(w.url())), 'fullscreen-pdf-slides'); await cmd('stop'); await wait(s => !s.live && !s.busy); console.log('Captured the public screenshots.');
  } finally { await browser?.close(); await app.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(temporary, { recursive: true, force: true }));
