// Crops the composed photographs for the site, the README and the shops.
// usage: node scripts/public-pictures.cjs <folder with desk.png, stage.png, tablet.png, monitor.png> <folder for shop covers>
const sharp = require('sharp'), path = require('node:path'), fs = require('node:fs');
const [from, shops] = process.argv.slice(2), media = path.join(__dirname, '..', 'docs/media'); fs.mkdirSync(shops, { recursive: true });
const jpg = (img, quality = 82) => img.jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:4:4' });
const crops = { desk: [0, 690, 5213, 2140], stage: [500, 380, 5700, 3560], tablet: [1500, 1000, 3900, 2600], monitor: [500, 0, 4200, 2362] };
const cut = name => { const [left, top, width, height] = crops[name]; return sharp(path.join(from, name + '.png')).extract({ left, top, width, height }).toBuffer(); };
const words = (w, h, lines) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${lines.map(([x, y, size, t, fill = '#fff', weight = 500]) => `<text x="${x}" y="${y}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="${weight}" font-size="${size}" fill="${fill}">${t}</text>`).join('')}</svg>`);
(async () => {
  await Promise.all(Object.keys(crops).map(async name => { const img = await cut(name); for (const w of [1280, 2560, ...(name === 'desk' ? [3840] : [])]) await jpg(sharp(img).resize({ width: w }).sharpen({ sigma: .6 })).toFile(path.join(media, `photo-${name}-${w}.jpg`)); }));
  const whole = path.join(from, 'desk.png');
  // photograph on top, plain words on black below it
  const cover = async (w, h, photo, region, lines, out) => {
    const top = await sharp(photo).extract(region).resize(w, photo.h || Math.round(w * region.height / region.width)).toBuffer();
    await jpg(sharp({ create: { width: w, height: h, channels: 3, background: '#0b0b0c' } }).composite([{ input: top, left: 0, top: 0 }, { input: words(w, h, lines) }]), 90).toFile(out);
  };
  const R = (left, top, width, height) => ({ left, top, width, height });
  await cover(1280, 640, whole, R(0, 860, 5213, 1955), [[40, 552, 50, 'StageDeck'], [40, 600, 27, 'Every speaker’s PowerPoint and PDF on one desk. Windows and Mac.', '#c9c5be', 400]], path.join(media, 'stagedeck-social-preview.png').replace('.png', '.jpg'));
  await cover(2560, 1440, whole, R(0, 740, 5213, 2100), [[80, 1200, 132, 'StageDeck'], [80, 1310, 56, 'Every speaker’s PowerPoint and PDF on one desk.', '#d9d5ce', 400], [80, 1382, 44, 'Windows and Mac', '#8f8a83', 400]], path.join(shops, 'cover-16x9.jpg'));
  await cover(1260, 1000, whole, R(1530, 740, 3300, 2070), [[40, 890, 88, 'StageDeck'], [40, 950, 36, 'Every speaker’s slides on one desk', '#d9d5ce', 400]], path.join(shops, 'cover-itch.jpg'));
  await cover(1200, 1200, whole, R(1750, 760, 2900, 2080), [[44, 1010, 116, 'StageDeck'], [44, 1086, 42, 'Every speaker’s slides on one desk', '#d9d5ce', 400]], path.join(shops, 'thumb-square.jpg'));
  for (const name of ['stage', 'tablet', 'monitor']) await jpg(sharp(await cut(name)).resize(2560, 1440, { fit: 'cover' }), 88).toFile(path.join(shops, name + '-16x9.jpg'));
})();
