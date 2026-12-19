// Public screenshots of Pro mode, from the real app with generated sample files.
const { _electron, chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), sharp = require('sharp');
const root = path.join(__dirname, '..'), output = path.join(root, 'docs/media'), temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'stagedeck-pro-demo-'));
const save = async (target, name) => { await sharp(await target.screenshot()).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 90 }).toFile(path.join(output, name + '.webp')); };
(async () => {
  const paths = await require('./demo-files.cjs').generate(temporary);
  const app = await _electron.launch({ args: [root], env: { ...process.env, STAGEDECK_TEST_DATA: path.join(temporary, 'library'), STAGEDECK_TEST_PORT: '49374', STAGEDECK_TEST_PRO_PORT: '49484' } });
  let browser;
  try {
    const page = await app.firstWindow(), cmd = (name, payload) => page.evaluate(([n, p]) => window.stage.command(n, p), [name, payload]), state = () => page.evaluate(() => window.stage.getState());
    const wait = check => expect.poll(async () => !!check(await state()), { timeout: 20000 }).toBe(true);
    await page.waitForSelector('.slot'); await page.setViewportSize({ width: 1430, height: 940 });
    if (await page.locator('#close-setup').isVisible()) await page.locator('#close-setup').click();
    await cmd('event-rename', { name: 'Summit · Main stage' }); await cmd('import', { paths });
    await expect.poll(() => page.locator('.slot-preview img').count(), { timeout: 20000 }).toBe(paths.length);
    await cmd('pro-enable', { enabled: true }); for (const d of (await state()).pro.destinations) await cmd('pro-destination-remove', { id: d.id });
    const add = (kind, content, name) => cmd('pro-destination-add', { kind, content, name });
    const tabletId = (await add('network', 'stage', 'Lectern tablet')).id; await add('network', 'stage', 'Backstage tablet'); await add('network', 'slides', 'Lobby screen');
    const windowId = (await add('window', 'slides', 'Rehearsal window')).id; await wait(s => s.pro.destinations.find(d => d.id === tabletId).link);
    const slots = (await state()).current.slots.filter(Boolean);
    const people = [['Lucas Meyer', 'Welcome'], ['Maya Chen', 'Opening keynote'], ['David Cole', 'Product demo'], ['Sofia Rossi', 'Panel chair'], ['Emma Larsen', 'Event host'], ['Ines Duarte', 'Closing talk']];
    for (const [i, [name, role]] of people.entries()) assert.equal((await cmd('pro-speaker-add', { speaker: { name, role, slotId: slots[i].id } })).ok, true);
    await cmd('pro-stage', { patch: { subtitle: 'Tap your name when you are ready' } });
    browser = await chromium.launch({ channel: 'chrome' });
    const tablet = await (await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true })).newPage();
    await tablet.goto((await state()).pro.destinations.find(d => d.id === tabletId).link); await expect(tablet.locator('.tile')).toHaveCount(people.length);
    await tablet.waitForTimeout(800); await save(tablet, 'pro-stage-view-tablet');
    await page.waitForTimeout(600); await save(page, 'pro-destinations');
    await page.locator('[data-tab=stage]').click(); await page.waitForTimeout(700); await save(page, 'pro-stage-view-editor');
    await tablet.setViewportSize({ width: 390, height: 844 }); await tablet.waitForTimeout(500); await save(tablet, 'pro-stage-view-phone'); await tablet.setViewportSize({ width: 1180, height: 820 });
    await tablet.locator('.tile').nth(4).tap(); await tablet.locator('[data-choice=notes]').tap(); await tablet.waitForTimeout(500); await save(tablet, 'pro-speaker-ready');
    await tablet.locator('[data-start]').tap(); await wait(s => s.pro.request); await page.locator('[data-tab=deck]').click(); await page.waitForTimeout(500); await save(page, 'pro-approve-request');
    await page.locator('#pro-approve').click(); await wait(s => s.live && !s.busy); await page.locator('[data-tab=destinations]').click(); await page.waitForTimeout(1800);
    await save(page, 'pro-live-control'); await tablet.waitForTimeout(400); await save(tablet, 'pro-speaker-live');
    await tablet.locator('#next-slide').tap(); await wait(s => s.live.slide === 2); await cmd('pro-message', { text: '5 minutes left' }); await tablet.waitForTimeout(700); await save(tablet, 'pro-message-to-speaker');
    await cmd('stop'); await wait(s => !s.live && !s.busy); console.log('Captured Pro mode screenshots.');
  } finally { await browser?.close(); await app.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(temporary, { recursive: true, force: true }));
