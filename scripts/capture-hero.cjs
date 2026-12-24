// The app with a full two-day conference and the speaker's tablet, for the main picture and the shops.
// usage: node scripts/capture-hero.cjs <output folder>
const { _electron, chromium, expect } = require('@playwright/test');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { generate, show, more } = require('./sample-show.cjs');
const out = path.resolve(process.argv[2]), root = path.join(__dirname, '..'), temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'stagedeck-hero-')); fs.mkdirSync(out, { recursive: true });
(async () => {
  const { files } = await generate(temporary, [...show, ...more]);
  const app = await _electron.launch({ args: [root], env: { ...process.env, STAGEDECK_TEST_DATA: path.join(temporary, 'library'), STAGEDECK_TEST_PORT: '49376', STAGEDECK_TEST_PRO_PORT: '49486' } });
  let browser;
  try {
    const page = await app.firstWindow(), cmd = (name, payload) => page.evaluate(([n, p]) => window.stage.command(n, p), [name, payload]), state = () => page.evaluate(() => window.stage.getState());
    const wait = check => expect.poll(async () => !!check(await state()), { timeout: 20000 }).toBe(true);
    await page.waitForSelector('.slot'); const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1360, height: 1010, deviceScaleFactor: 3, mobile: false });
    if (await page.locator('#close-setup').isVisible()) await page.locator('#close-setup').click();
    await cmd('event-rename', { name: 'Ferry Days' }); await cmd('import', { paths: files });
    await expect.poll(() => page.locator('.slot-preview img').count(), { timeout: 40000 }).toBe(files.length);
    const labels = 'DOORS EMMA MAYA DAVID PROG PANEL LUNCH INES LUCAS PRIZE CLOSE OUT DAY 2 WALK NORA TOM AIKO PAUL COFFEE HORN DEPTH ANA LUNCH RUST KOFI MONEY LAMPS WINTER ROOMS ASK THANKS BLACK'.replace('DAY 2', 'DAY_2').split(' ');
    for (const [index, label] of labels.entries()) await cmd('key-label', { index, label: label.replace('_', ' '), size: 48, layout: 'title' });
    await cmd('pro-enable', { enabled: true }); for (const d of (await state()).pro.destinations) await cmd('pro-destination-remove', { id: d.id });
    const id = (await cmd('pro-destination-add', { kind: 'network', content: 'stage', name: 'Lectern tablet' })).id; await cmd('pro-destination-add', { kind: 'window', content: 'slides', name: 'Projector' });
    await wait(s => s.pro.destinations.find(d => d.id === id).link);
    const slots = (await state()).current.slots; await cmd('pro-speaker-add', { speaker: { name: 'Maya Chen', role: 'The boat that still runs on time', slotId: slots[2].id } });
    await cmd('pro-stage', { patch: { subtitle: 'Main stage' } });
    const still = () => page.evaluate(() => { document.head.insertAdjacentHTML('beforeend', '<style id="still">*{pointer-events:none!important}::-webkit-scrollbar{display:none}</style>'); }), move = () => page.evaluate(() => document.getElementById('still')?.remove());
    const shot = async (target, name) => { if (target === page) await still(); await target.waitForTimeout(300); await target.screenshot({ path: path.join(out, name + '.png'), scale: 'device' }); if (target === page) await move(); };
    browser = await chromium.launch({ channel: 'chrome' });
    const tablet = await (await browser.newContext({ viewport: { width: 1112, height: 834 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true })).newPage();
    await tablet.goto((await state()).pro.destinations.find(d => d.id === id).link); await tablet.locator('.tile').first().tap(); await tablet.locator('[data-choice=notes]').tap(); await tablet.locator('[data-start]').tap();
    await wait(s => s.pro.request); await page.waitForTimeout(500); await shot(page, 'desk-request'); await page.locator('#pro-approve').click(); await wait(s => s.live && !s.busy);
    await tablet.locator('#next-slide').tap(); await wait(s => s.live.slide === 2); await cmd('pro-message', { text: '5 minutes left' }); await tablet.waitForTimeout(1200);
    await shot(page, 'desk'); await shot(tablet, 'tablet');
    await cmd('pro-message', { text: '' }); await page.locator('[data-index="3"] .slot-trigger').click(); await expect(page.locator('#go')).toBeEnabled(); await page.waitForTimeout(300); await shot(page, 'desk-go');
    await cmd('stop'); await wait(s => !s.live && !s.busy);
  } finally { await browser?.close(); await app.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(temporary, { recursive: true, force: true }));
