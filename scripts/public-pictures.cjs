// The main picture for the site, the README and the shops: the real app window and the speaker's tablet on a plain background.
// usage: node scripts/public-pictures.cjs <capture-hero.cjs output> <STAGEDECK_CAPTURE_MASTERS folder> <folder for shop pictures>
const { chromium } = require('@playwright/test'), sharp = require('sharp'), path = require('node:path'), fs = require('node:fs');
const [hero, masters, shops] = process.argv.slice(2), media = path.join(__dirname, '..', 'docs/media'); fs.mkdirSync(shops, { recursive: true });
const data = file => `data:image/png;base64,${fs.readFileSync(path.join(hero, file)).toString('base64')}`, desk = data('desk.png'), tablet = data('tablet.png'), names = `data:image/png;base64,${fs.readFileSync(path.join(masters, 'pro-stage-view-tablet.png')).toString('base64')}`;
const jpg = (img, quality = 90) => img.jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:4:4' });
// The desk is 1360 × 1010 points and the tablet 1112 × 834; x, y and width are in points of the canvas.
const mac = ([x, y, w, img = desk], dark) => `<div class="mac" style="left:${x}px;top:${y}px;width:1360px;height:1010px;transform:scale(${w / 1360});${dark ? 'box-shadow:0 0 0 1px #ffffff2e' : ''}"><img src="${img}">${['#ff5f57', '#febc2e', '#28c840'].map((c, i) => `<i style="left:${20 + i * 20}px;background:${c}"></i>`).join('')}</div>`;
const pad = ([x, y, w, img = tablet], dark) => `<div class="pad" style="left:${x}px;top:${y}px;transform:scale(${w / 1176});${dark ? 'box-shadow:0 0 0 2px #6b6b70,0 40px 90px #000c' : ''}"><img src="${img}"></div>`;
const html = ({ w, h, dark, mac: m, pad: p, title }) => `<style>*{box-sizing:border-box}body{margin:0;width:${w}px;height:${h}px;overflow:hidden;position:relative;background:${dark ? '#0b0b0c' : '#f5f5f7'};font-family:-apple-system,"SF Pro Display","Helvetica Neue",sans-serif;-webkit-font-smoothing:antialiased}
.mac,.pad{position:absolute;transform-origin:0 0}.mac{border-radius:13px;box-shadow:0 0 0 1px #0003,0 34px 80px #0000004d,0 8px 20px #0000001f;overflow:hidden}.mac{overflow:visible}.mac img{width:1360px;height:1010px;border-radius:13px;display:block}.mac i{position:absolute;top:20px;width:12px;height:12px;border-radius:50%}
.pad{width:1176px;height:898px;padding:32px;background:#050506;border-radius:58px;box-shadow:0 0 0 3px #8e8e93,0 40px 90px #00000066,0 10px 24px #0003}.pad img{width:1112px;height:834px;border-radius:26px;display:block}
.t{position:absolute;color:#1d1d1f;letter-spacing:-.022em}.t b{display:block;font-weight:600;line-height:1.05}.t span{display:block;color:#6e6e73;font-weight:400;letter-spacing:-.01em;line-height:1.25}</style><body>${title || ''}${m ? mac(m, dark) : ''}${p ? pad(p, dark) : ''}</body>`;
const words = (x, y, big, small, name, line, width = '', align = 'left') => `<div class="t" style="left:${x}px;top:${y}px;text-align:${align};${width ? `width:${width}px` : ''}"><b style="font-size:${big}px">${name}</b><span style="font-size:${small}px;margin-top:${Math.round(big * .14)}px">${line}</span></div>`;
const line = 'Every speaker’s PowerPoint and PDF on one desk.';
const pictures = [
  { out: path.join(media, 'stagedeck-app-light.png'), w: 1600, h: 1120, mac: [110, 80, 1220], pad: [920, 590, 580], scale: 2 },
  { out: path.join(media, 'stagedeck-app-dark.png'), w: 1600, h: 1010, dark: true, mac: [0, 2, 1350], pad: [980, 500, 610], scale: 2 },
  { out: path.join(media, 'stagedeck-social-preview.png'), w: 1280, h: 640, title: words(0, 52, 68, 28, 'StageDeck', line, 1280, 'center'), mac: [190, 224, 900], scale: 1.0 },
  { out: path.join(shops, 'cover-16x9.png'), w: 1600, h: 900, title: words(0, 64, 88, 36, 'StageDeck', line, 1600, 'center'), mac: [190, 282, 1130], pad: [960, 500, 500], scale: 1.6 },
  { out: path.join(shops, 'cover-itch.png'), w: 630, h: 500, title: words(0, 34, 56, 21, 'StageDeck', line, 630, 'center'), mac: [40, 160, 760], scale: 2 },
  { out: path.join(shops, 'thumb-square.png'), w: 600, h: 600, title: words(0, 50, 72, 26, 'StageDeck', 'Every talk on one desk.', 600, 'center'), mac: [48, 206, 860], scale: 2 },
  ...[['go', 'desk-go'], ['request', 'desk-request']].map(([name, file]) => ({ out: path.join(shops, `app-${name}.png`), w: 1600, h: 900, mac: [235, 30, 1130, data(file + '.png')], scale: 1.6 })),
  { out: path.join(shops, 'app-names.png'), w: 1600, h: 900, pad: [300, 68, 1000, names], scale: 1.6 },
  { out: path.join(shops, 'app-speaker.png'), w: 1600, h: 900, pad: [300, 68, 1000], scale: 1.6 }
];
(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    await Promise.all(pictures.map(async p => {
      const page = await (await browser.newContext({ viewport: { width: p.w, height: p.h }, deviceScaleFactor: p.scale })).newPage();
      await page.setContent(html(p), { waitUntil: 'load' }); const png = await page.screenshot(), base = p.out.replace(/\.png$/, '');
      if (/app-(light|dark)/.test(base)) for (const w of p.dark ? [1600, 3200] : [3200]) await sharp(png).resize(w).webp({ quality: 90 }).toFile(`${base}-${w}.webp`);
      else await jpg(sharp(png)).toFile(base + '.jpg');
    }));
  } finally { await browser.close(); }
  // The same window without its title bar, for the page and the README.
  for (const name of ['go', 'request']) { const file = path.join(hero, `desk-${name}.png`), { width, height } = await sharp(file).metadata(); await sharp(file).extract({ left: 0, top: 156, width, height: height - 156 }).resize(2000).webp({ quality: 88 }).toFile(path.join(media, `full-${name}.webp`)); }
})();
