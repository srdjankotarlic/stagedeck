// Reproducible README demo: drives the real StageDeck UI with generated sample files,
// captures key moments and encodes docs/media/stagedeck-demo.mp4 and .gif with ffmpeg.
const { _electron, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const sharp = require('sharp');
const { generate } = require('./demo-files.cjs');

const root = path.join(__dirname, '..');
const output = path.join(root, 'docs/media');
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'stagedeck-demo-'));
const frames = path.join(temporary, 'frames');
const W = 1280, H = 820;
const scenes = [];

async function frame(target, seconds, caption) {
  const png = await target.screenshot({ timeout: 15000 });
  const file = path.join(frames, String(scenes.length).padStart(2, '0') + '.png');
  const base = await sharp(png).resize(W, H - 60, { fit: 'contain', background: '#0d0f14' }).toBuffer();
  const label = Buffer.from(`<svg width="${W}" height="60" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#0d0f14"/><text x="32" y="39" font-family="Helvetica, Arial, sans-serif" font-size="24" font-weight="600" fill="#e8ecf5">${caption.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text></svg>`);
  await sharp({ create: { width: W, height: H, channels: 3, background: '#0d0f14' } })
    .composite([{ input: label, top: 0, left: 0 }, { input: base, top: 60, left: 0 }]).png().toFile(file);
  scenes.push({ file, seconds });
}

(async () => {
  fs.mkdirSync(frames, { recursive: true });
  const paths = await generate(temporary);
  const app = await _electron.launch({ ...(process.env.STAGEDECK_TEST_EXE ? { executablePath: process.env.STAGEDECK_TEST_EXE } : { args: [root] }), env: { ...process.env, STAGEDECK_TEST_DATA: path.join(temporary, 'library'), STAGEDECK_TEST_PORT: '49371' } });
  try {
    const page = await app.firstWindow(), cmd = (name, payload) => page.evaluate(([n, p]) => window.stage.command(n, p), [name, payload]);
    await page.waitForSelector('.slot'); await page.setViewportSize({ width: 1430, height: 940 });
    if (await page.locator('#close-setup').isVisible()) await page.locator('#close-setup').click();
    await cmd('event-rename', { name: 'Summit · Main stage' });
    await frame(page, 1.6, '1. Open StageDeck: a 32-slot grid for the whole show');
    assert.equal((await cmd('import', { paths })).count, 6);
    await expect.poll(async () => page.locator('.slot-preview img').count(), { timeout: 20000 }).toBe(6);
    await frame(page, 2.2, '2. Drop PowerPoint decks and PDFs in show order');
    for (const [index, label] of [[0, 'START'], [1, 'KEYNOTE'], [3, 'PANEL'], [4, 'AGENDA']]) await cmd('key-label', { index, label, size: 48, layout: 'title' });
    await page.locator('[data-index="1"] .key-label-button').click();
    await expect(page.locator('#key-preview')).toHaveAttribute('src', /^data:image\/png/);
    await frame(page, 2.2, '3. Label the Stream Deck XL keys (optional)');
    await page.locator('#cancel-key').click();
    await page.locator('#screens').click();
    await expect(page.locator('[data-monitor]').first()).toBeVisible();
    await frame(page, 2.2, '4. Assign Slides and Presenter View to your displays');
    await page.locator('#close-screens').click();
    await page.locator('[data-index="4"] .slot-trigger').click();
    await expect(page.locator('#go')).toBeEnabled();
    await frame(page, 1.8, '5. Select a cue: nothing goes live until you press GO');
    await page.locator('#go').click();
    await expect(page.locator('#live-name')).toHaveText('05 Event agenda');
    await expect.poll(async () => (await app.windows()).some(w => w.url().includes('pdf.html'))).toBe(true);
    const pdf = (await app.windows()).find(w => w.url().includes('pdf.html'));
    await pdf.waitForFunction(() => document.querySelector('canvas').width > 300);
    await frame(pdf, 1.6, '6. GO: fullscreen on the audience display');
    for (const n of [2, 3]) {
      await cmd('next');
      await page.waitForTimeout(700);
      await frame(pdf, 1.1, `6. Next slide (${n}/3) from the desk, clicker or Stream Deck`);
    }
    await frame(page, 1.8, '7. The live cue turns red, with Previous, Next and Close');
    await cmd('stop');
    await page.waitForTimeout(500);
    await frame(page, 1.4, 'StageDeck Free · 3 presentations per event  |  Pro · 32 presentations · $19.95 once');
  } finally { await app.close(); }

  const list = path.join(temporary, 'scenes.txt');
  fs.writeFileSync(list, scenes.map(s => `file '${s.file}'\nduration ${s.seconds}`).join('\n') + `\nfile '${scenes.at(-1).file}'\n`);
  const ffmpeg = (...args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
  const mp4 = path.join(output, 'stagedeck-demo.mp4'), gif = path.join(output, 'stagedeck-demo.gif');
  ffmpeg('-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '24', '-movflags', '+faststart', mp4);
  const palette = path.join(temporary, 'palette.png');
  ffmpeg('-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=10,scale=960:-1:flags=lanczos,palettegen=max_colors=128', palette);
  ffmpeg('-f', 'concat', '-safe', '0', '-i', list, '-i', palette, '-lavfi', 'fps=10,scale=960:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4', gif);
  for (const f of [mp4, gif]) console.log(path.relative(root, f), Math.round(fs.statSync(f).size / 1024) + ' KB');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(temporary, { recursive: true, force: true }));
