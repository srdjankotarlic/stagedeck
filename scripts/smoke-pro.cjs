// Pro mode in the real app: rehearsal window, a "tablet" over the network,
// speaker requests by mouse and touch, operator overrides, and Pro switched off.
const { _electron: electron, chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict'), path = require('node:path'), fs = require('node:fs');
const root = path.join(__dirname, '..'), out = path.join(root, '.test-output'), data = path.join(out, 'pro-data'), shots = path.join(out, 'pro');
(async () => {
  fs.rmSync(data, { recursive: true, force: true }); fs.mkdirSync(shots, { recursive: true });
  const decks = path.join(out, 'pro-decks'); fs.rmSync(decks, { recursive: true, force: true }); fs.mkdirSync(decks, { recursive: true });
  const files = await require('./demo-files.cjs').generate(decks), pdf = files.find(f => f.endsWith('.pdf')), second = path.join(decks, '07 Second.pdf'); fs.copyFileSync(pdf, second);
  const app = await electron.launch({ ...(process.env.STAGEDECK_TEST_EXE ? { executablePath: process.env.STAGEDECK_TEST_EXE } : { args: [root] }), env: { ...process.env, STAGEDECK_TEST_DATA: data, STAGEDECK_TEST_PORT: '49372', STAGEDECK_TEST_PRO_PORT: '49480' } });
  let browser;
  try {
    const page = await app.firstWindow(), issues = []; page.on('pageerror', e => issues.push(e.message)); page.on('console', m => { if (m.type() === 'error') issues.push('console: ' + m.text()); });
    const state = () => page.evaluate(() => window.stage.getState()), cmd = (name, payload) => page.evaluate(([n, p]) => window.stage.command(n, p), [name, payload]);
    const wait = check => expect.poll(async () => !!check(await state()), { timeout: 20000 }).toBe(true);
    await page.waitForSelector('.slot'); if (await page.locator('#close-setup').isVisible()) await page.locator('#close-setup').click();
    await cmd('import', { paths: [...files, second] }); await wait(s => s.current.slots.filter(Boolean).length === 7);
    await expect(page.locator('#pro-bar')).toBeHidden(); assert.equal((await cmd('pro-lock')).ok, false, 'nothing of Pro works while it is off'); await cmd('dismiss-error');
    await page.locator('.pro-switch').click(); await wait(s => s.pro.enabled);
    for (const d of (await state()).pro.destinations) await cmd('pro-destination-remove', { id: d.id });
    await page.locator('[data-add=network]').click(); await wait(s => s.pro.destinations.length === 1 && s.pro.destinations[0].link);
    await page.locator('[data-add=window]').click(); await wait(s => s.pro.destinations.length === 2);
    await page.locator('.destination').nth(1).locator('[data-content=slides]').click(); await wait(s => s.pro.destinations[1].content === 'slides');
    const slots = (await state()).current.slots, pdfSlot = slots.find(s => s?.path === pdf), secondSlot = slots.find(s => s?.path === second);
    const people = ['Ana Marić', 'Marko Petrović', 'Jelena Jovanović', 'David Cole', 'Sofia Rossi', 'Nikola Ilić', 'Emma Larsen'];
    for (const [i, name] of people.entries()) assert.equal((await cmd('pro-speaker-add', { speaker: { name, role: ['Opening keynote', 'Product demo', '', 'Panel'][i % 4], slotId: i === 0 ? pdfSlot.id : i === 1 ? secondSlot.id : i < 6 ? slots[i].id : '' } })).ok, true);
    const ids = (await state()).pro.stage.speakers.map(s => s.id);
    const photo = await require('sharp')(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><defs><linearGradient id="g" y2="1"><stop stop-color="#6ea8ff"/><stop offset="1" stop-color="#233a7a"/></linearGradient></defs><path fill="url(#g)" d="M0 0h800v1000H0z"/><circle cx="400" cy="380" r="150" fill="#f3c9a5"/><path fill="#20294a" d="M130 1000c0-260 120-380 270-380s270 120 270 380z"/></svg>')).png().toBuffer();
    await cmd('pro-asset', { field: 'photo', id: ids[0], data: 'data:image/png;base64,' + photo.toString('base64') });
    assert.equal((await cmd('pro-asset', { field: 'photo', id: ids[0], data: 'data:image/png;base64,' + Buffer.from('<script>').toString('base64') })).ok, false); await cmd('dismiss-error');
    await page.screenshot({ path: path.join(shots, 'operator-destinations.png') });

    // The speaker's tablet: touch.
    browser = await chromium.launch({ channel: process.env.PRO_BROWSER || undefined }).catch(() => chromium.launch({ channel: 'chrome' }));
    const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true }), tablet = await context.newPage(); tablet.on('pageerror', e => issues.push('tablet: ' + e.message));
    const link = (await state()).pro.destinations[0].link; await tablet.goto(link.split('#')[0]);
    await tablet.locator('#pair-code').fill((await state()).pro.destinations[0].code.toLowerCase()); await tablet.locator('#pair-form button').click();
    await expect(tablet.locator('.tile')).toHaveCount(7); await wait(s => s.pro.destinations[0].status === 'connected');
    await expect(tablet.locator('.tile').last()).toBeDisabled();
    await tablet.screenshot({ path: path.join(shots, 'stage-tablet-grid.png') });
    const overflow = () => tablet.evaluate(() => [...document.querySelectorAll('.tile')].every(t => { const r = t.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }));
    for (const size of [{ width: 390, height: 844 }, { width: 844, height: 390 }, { width: 1920, height: 1080 }, { width: 1180, height: 820 }]) { await tablet.setViewportSize(size); await expect.poll(overflow, { message: JSON.stringify(size) }).toBe(true); if (size.width === 390) await tablet.screenshot({ path: path.join(shots, 'stage-phone-grid.png') }); }
    await tablet.locator('.tile').first().tap(); await expect(tablet.locator('.card h2')).toHaveText('Ana Marić'); await tablet.locator('[data-choice=notes]').tap();
    await tablet.screenshot({ path: path.join(shots, 'stage-choose.png') });
    await tablet.locator('[data-start]').tap(); await wait(s => s.pro.request); assert.equal((await state()).live, null, 'a request alone starts nothing');
    await expect(page.locator('#pro-request-name')).toContainText('Ana Marić'); await page.screenshot({ path: path.join(shots, 'operator-request.png') });
    await page.locator('#pro-deny').click(); await expect(tablet.locator('#toast')).toBeVisible(); await wait(s => !s.pro.request);
    await tablet.locator('.tile').first().tap(); await tablet.locator('[data-start]').tap(); await wait(s => s.pro.request);
    await page.locator('#pro-approve').click(); await wait(s => s.live?.id === pdfSlot.id && !s.busy);
    const output = (await app.windows()).find(w => w.url().includes('destination.html')), picture = selector => w => w.evaluate(s => { const c = document.querySelector(s); if (c.width < 100) return ''; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 997) h = h * 31 + d[i] | 0; return c.width + ':' + h; }, selector);
    await expect.poll(() => picture('#full')(output)).not.toBe(''); await expect.poll(() => picture('#main')(tablet)).not.toBe('');
    const one = await picture('#full')(output);
    await tablet.locator('#next-slide').tap(); await wait(s => s.live.slide === 2); await expect.poll(() => picture('#full')(output)).not.toBe(one); await expect(tablet.locator('#counter')).toHaveText('2 / 3');
    await tablet.screenshot({ path: path.join(shots, 'stage-notes.png') });
    await tablet.locator('#switch [data-view=slides]').tap(); await expect(tablet.locator('#notes')).toBeHidden(); await wait(s => s.pro.destinations[0].view === 'slides');
    await page.screenshot({ path: path.join(shots, 'operator-live.png') });

    // The operator overrides everything.
    await page.locator('#pro-lock').click(); await wait(s => s.pro.locked); await expect(tablet.locator('#next-slide')).toBeHidden();
    await page.evaluate(() => window.stage.command('next')); await wait(s => s.live.slide === 3); await page.locator('#pro-lock').click();
    await page.locator('#pro-blackout').click(); const fade = () => output.evaluate(() => Number(getComputedStyle(document.getElementById('fade')).opacity)); await expect.poll(fade).toBe(1); assert.equal(await tablet.evaluate(() => getComputedStyle(document.getElementById('fade')).opacity), '0', 'the speaker still sees the stage');
    await page.locator('#pro-blackout').click(); await expect.poll(fade).toBe(0);
    await page.locator('#event-name').click(); await page.keyboard.press('Escape'); await page.waitForTimeout(200); assert.ok((await state()).live, 'Esc cannot end a Pro show');
    await page.locator('#pro-message-text').focus(); await page.keyboard.press('PageUp'); await wait(s => s.live.slide === 2); await page.keyboard.press('PageDown'); await wait(s => s.live.slide === 3);
    await page.locator('#pro-message-text').fill('Još 5 minuta'); await page.locator('#pro-message-text').press('Enter'); await expect(tablet.locator('#message')).toHaveText('Još 5 minuta'); await page.locator('#pro-message-clear').click(); await expect(tablet.locator('#message')).toBeHidden();
    // Another speaker asks while one is live; the operator switches.
    await tablet.locator('#people').tap(); await tablet.locator('.tile').nth(1).tap(); await tablet.locator('[data-start]').tap(); await wait(s => s.pro.request && s.live.id === pdfSlot.id);
    await page.locator('#pro-approve').click(); await wait(s => s.live?.id === secondSlot.id && !s.busy);
    await tablet.reload(); await expect(tablet.locator('#counter')).toHaveText('1 / 3');
    await tablet.locator('#finish').tap(); await tablet.locator('.actions .primary').tap(); await wait(s => !s.live && !s.busy); await expect(tablet.locator('.tile')).toHaveCount(7);
    await expect.poll(() => output.evaluate(() => document.body.dataset.screen)).toBe('standby');

    // Stage View on this computer, with the mouse, and direct start.
    await page.locator('[data-tab=stage]').click(); await page.locator('[data-stage=access]').selectOption('direct'); await wait(s => s.pro.stage.access === 'direct');
    await page.locator('[data-speaker]').first().locator('[data-field=role]').fill('Uvodno predavanje'); await page.locator('[data-speaker]').first().locator('[data-field=role]').press('Enter'); await wait(s => s.pro.stage.speakers[0].role === 'Uvodno predavanje');
    await page.waitForTimeout(500); await page.screenshot({ path: path.join(shots, 'operator-stage.png') });
    const windowId = (await state()).pro.destinations[1].id; await cmd('pro-destination-update', { id: windowId, content: 'stage' }); await expect(output.locator('.tile')).toHaveCount(7);
    await output.locator('.tile').first().hover(); await output.locator('.tile').first().click(); await output.locator('[data-choice=slides]').click(); await output.locator('[data-start]').click(); await wait(s => s.live?.id === pdfSlot.id && !s.busy);
    await output.keyboard.press('PageDown'); await wait(s => s.live.slide === 2);
    await cmd('pro-destination-update', { id: windowId, content: 'slides' }); await expect.poll(() => picture('#full')(output)).not.toBe('');
    // A new code cuts the old device off at once.
    await cmd('pro-destination-token', { id: (await state()).pro.destinations[0].id }); await expect(tablet.locator('#pair')).toBeVisible();
    await cmd('stop'); await wait(s => !s.live && !s.busy);
    for (let i = (await state()).pro.destinations.length; i < 10; i++) assert.equal((await cmd('pro-destination-add', { kind: 'network', content: 'stage', name: 'T' + i })).ok, true);
    assert.equal((await cmd('pro-destination-add', { kind: 'network' })).ok, false, 'the eleventh is refused'); await cmd('dismiss-error');
    await page.locator('[data-theme=light]').click(); await page.locator('[data-tab=destinations]').click(); await page.setViewportSize({ width: 1060, height: 760 }); await page.waitForTimeout(700); await page.screenshot({ path: path.join(shots, 'operator-small-light.png') });
    // Off again: the classic app, no outputs, no network.
    await cmd('pro-enable', { enabled: false }); await wait(s => !s.pro.enabled); await expect(page.locator('#grid')).toBeVisible(); await expect(page.locator('#pro-bar')).toBeHidden();
    await expect.poll(async () => (await app.windows()).length).toBe(1); await assert.rejects(fetch('http://127.0.0.1:49480/'));
    assert.deepEqual(issues, []);
    console.log('Pro mode smoke test passed. Screenshots: ' + shots);
  } finally { await browser?.close(); await app.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
