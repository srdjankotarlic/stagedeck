// The demo film: the real app on the left, the real audience window on the right, both driven by the sample
// conference in sample-show.cjs. The window buttons are drawn, and a drawn pointer shows where the operator clicks. Needs ffmpeg.
const { _electron, expect } = require('@playwright/test');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), sharp = require('sharp');
const { execFileSync } = require('node:child_process');
const { generate, show, more } = require('./sample-show.cjs');
const root = path.join(__dirname, '..'), output = path.join(root, 'docs/media'), temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'stagedeck-demo-'));
const W = 1920, H = 1080, DESK = { x: 40, y: 112, w: 1240, h: 921 }, ROOM = { x: 1320, y: 112, w: 560, h: 315 }, VIEW = { width: 1360, height: 1010 }, k = DESK.w / VIEW.width;
const scenes = [], moves = []; let clock = 0;
const text = (x, y, size, line, fill = '#f1efec') => `<text x="${x}" y="${y}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${size}" fill="${fill}">${line.replace(/&/g, '&amp;')}</text>`;

const shape = extra => `<rect x=".5" y=".5" width="${DESK.w - 1}" height="${DESK.h - 1}" rx="12" ${extra}/>`, layer = inside => Buffer.from(`<svg width="${DESK.w}" height="${DESK.h}" xmlns="http://www.w3.org/2000/svg">${inside}</svg>`);
const corners = layer(shape('fill="#fff"')), frame = layer(shape('fill="none" stroke="#fff" stroke-opacity=".18"') + ['#ff5f57', '#febc2e', '#28c840'].map((c, i) => `<circle cx="${(26 + i * 20) * k}" cy="${26 * k}" r="${6 * k}" fill="${c}"/>`).join(''));

(async () => {
  const { files } = await generate(temporary, [...show, ...more]);
  const app = await _electron.launch({ args: [root], env: { ...process.env, STAGEDECK_TEST_DATA: path.join(temporary, 'library'), STAGEDECK_TEST_PORT: '49375', STAGEDECK_TEST_PRO_PORT: '49485' } });
  try {
    const page = await app.firstWindow(), cmd = (name, payload) => page.evaluate(([n, p]) => window.stage.command(n, p), [name, payload]), state = () => page.evaluate(() => window.stage.getState());
    const wait = check => expect.poll(async () => !!check(await state()), { timeout: 20000 }).toBe(true);
    await page.waitForSelector('.slot'); const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', { ...VIEW, deviceScaleFactor: 2, mobile: false }); await cdp.send('Emulation.setScrollbarsHidden', { hidden: true });
    if (await page.locator('#close-setup').isVisible()) await page.locator('#close-setup').click();
    await cmd('event-rename', { name: 'Ferry Days' }); await cmd('import', { paths: files });
    await expect.poll(() => page.locator('.slot-preview img').count(), { timeout: 40000 }).toBe(files.length);
    for (const [index, label] of 'DOORS EMMA MAYA DAVID PROG PANEL LUNCH INES LUCAS PRIZE CLOSE OUT DAY_2 WALK NORA TOM AIKO PAUL COFFEE HORN DEPTH ANA LUNCH RUST KOFI MONEY LAMPS WINTER ROOMS ASK THANKS BLACK'.split(' ').entries()) await cmd('key-label', { index, label: label.replace('_', ' '), size: 48, layout: 'title' });
    await cmd('pro-enable', { enabled: true }); for (const d of (await state()).pro.destinations) await cmd('pro-destination-remove', { id: d.id });
    await cmd('pro-destination-add', { kind: 'window', content: 'slides', name: 'Projector' });
    await page.locator('#pro-tabs [data-tab=deck]').click(); await page.waitForTimeout(800);
    const room = app.windows().find(w => /destination/.test(w.url())); if (!room) throw Error('No audience window: ' + app.windows().map(w => w.url()));
    const scene = async (seconds, lines) => {
      await page.waitForTimeout(700);
      const desk = await sharp(await page.screenshot({ scale: 'device' })).resize(DESK.w, DESK.h).composite([{ input: frame }, { input: corners, blend: 'dest-in' }]).png().toBuffer();
      const seen = await sharp(await room.screenshot({ scale: 'device' })).resize(ROOM.w, ROOM.h, { fit: 'contain', background: '#000' }).toBuffer();
      const labels = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">${text(DESK.x, 84, 28, 'Your desk', '#a8a39c')}${text(ROOM.x, 84, 28, 'The projector', '#a8a39c')}${lines.map((l, i) => text(ROOM.x, 520 + i * 58, 44, l)).join('')}</svg>`);
      const file = path.join(temporary, `scene-${scenes.length}.png`);
      await sharp({ create: { width: W, height: H, channels: 3, background: '#0b0b0c' } }).composite([{ input: desk, left: DESK.x, top: DESK.y }, { input: seen, left: ROOM.x, top: ROOM.y }, { input: labels }]).png().toFile(file);
      scenes.push({ file, seconds }); clock += seconds;
    };
    // The pointer reaches a control at the end of the current scene, then the click starts the next one.
    const click = async selector => { const b = await page.locator(selector).boundingBox(); moves.push({ t: clock, x: DESK.x + (b.x + b.width / 2) * k, y: DESK.y + (b.y + b.height * .6) * k }); await page.locator(selector).click(); await page.mouse.move(2, 2); };
    await page.locator('[data-index="2"] .slot-trigger').click(); await page.locator('#go').click(); await wait(s => s.live && !s.busy); await page.waitForTimeout(1500); await page.mouse.move(2, 2);
    await scene(2.2, ['Maya is on stage.']);
    await click('#next'); await wait(s => s.live.slide === 2); await scene(1.6, ['Maya is on stage.']);
    await click('#next'); await wait(s => s.live.slide === 3); await scene(2.4, ['Maya is on stage.', 'David is next.']);
    await click('[data-index="3"] .slot-trigger'); await expect(page.locator('#go')).toBeEnabled(); await scene(3.4, ['David is ready.', 'The room still', 'sees Maya.']);
    await click('#go'); await wait(s => s.live?.name?.includes('David') || !s.busy); await page.waitForTimeout(1200); await scene(3.2, ['GO.']);
    await click('#next'); await wait(s => s.live.slide === 2); await scene(2.6, ['David is on stage.']);
    await cmd('stop'); await wait(s => !s.live && !s.busy);
  } finally { await app.close(); }

  const start = { t: 0, x: 900, y: 820 }, points = [start, ...moves], ease = 'min(1,max(0,(t-A)/B))';
  const axis = k => points.slice(1).reduce((sum, p, i) => { const from = points[i], long = Math.min(.8, p.t - from.t - .35), u = ease.replace('A', (p.t - long - .12).toFixed(2)).replace('B', long.toFixed(2)); return `${sum}+(${(p[k] - from[k]).toFixed(1)})*(${u})*(${u})*(3-2*(${u}))`; }, String(start[k]));
  const pointer = path.join(temporary, 'pointer.png'); await sharp(Buffer.from('<svg width="34" height="48" viewBox="0 0 17 24" xmlns="http://www.w3.org/2000/svg"><path d="M1 1v18l4.4-4.1 2.9 6.9 3-1.3-2.9-6.7H15z" fill="#111" stroke="#fff" stroke-width="1.4"/></svg>')).png().toFile(pointer);
  const list = path.join(temporary, 'scenes.txt'); fs.writeFileSync(list, scenes.map(s => `file '${s.file}'\nduration ${s.seconds}`).join('\n') + `\nfile '${scenes.at(-1).file}'\n`);
  const ffmpeg = (...args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' }), mp4 = path.join(output, 'stagedeck-demo.mp4'), gif = path.join(output, 'stagedeck-demo.gif');
  ffmpeg('-f', 'concat', '-safe', '0', '-i', list, '-loop', '1', '-i', pointer, '-filter_complex', `[0]fps=30[a];[a][1]overlay=x='${axis('x')}':y='${axis('y')}':shortest=0,format=yuv420p[v]`, '-map', '[v]', '-t', clock.toFixed(2), '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-movflags', '+faststart', mp4);
  ffmpeg('-i', mp4, '-filter_complex', 'fps=12,scale=1100:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=none', gif);
  await sharp(scenes[3].file).webp({ quality: 90 }).toFile(path.join(output, 'stagedeck-demo-poster.webp'));
  for (const f of [mp4, gif]) console.log(path.relative(root, f), Math.round(fs.statSync(f).size / 1024) + ' KB', clock.toFixed(1) + ' s');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(temporary, { recursive: true, force: true }));
