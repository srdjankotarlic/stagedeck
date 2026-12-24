// Crops one stock photograph for the site, the README and the shops, and sizes app screenshots for the shops.
// Nothing is placed into the photograph. The app is only ever shown as a screenshot.
// usage: node scripts/public-pictures.cjs <pexels 37012314.jpg> <STAGEDECK_CAPTURE_MASTERS folder> <folder for shop pictures>
const sharp = require('sharp'), path = require('node:path'), fs = require('node:fs');
const [photo, masters, shops] = process.argv.slice(2), media = path.join(__dirname, '..', 'docs/media'); fs.mkdirSync(shops, { recursive: true });
const jpg = (img, quality = 84) => img.jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:4:4' });
const words = (w, h, lines) => Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${lines.map(([x, y, size, t, weight = 400]) => `<text x="${x}" y="${y}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="${weight}" font-size="${size}" fill="#f6f2ec">${t}</text>`).join('')}</svg>`);
const crop = ([left, top, width, height], w, h) => sharp(photo).extract({ left, top, width, height }).resize(w, h);
const cover = async (region, w, h, lines, out) => jpg(sharp(await crop(region, w, h).toBuffer()).composite([{ input: words(w, h, lines) }]), 90).toFile(out);
(async () => {
  const wide = [0, 560, 6000, 2290];
  await Promise.all([
    ...[1280, 2560, 3840].map(w => jpg(crop(wide, w, Math.round(w * 2290 / 6000))).toFile(path.join(media, `photo-lectern-${w}.jpg`))),
    cover([0, 300, 6000, 3000], 1280, 640, [[640, 118, 62, 'StageDeck', 500], [642, 164, 26, 'Every speaker’s PowerPoint and PDF on one desk']], path.join(media, 'stagedeck-social-preview.jpg')),
    cover([0, 200, 6000, 3375], 2560, 1440, [[1270, 262, 140, 'StageDeck', 500], [1276, 356, 54, 'Every speaker’s PowerPoint and PDF on one desk']], path.join(shops, 'cover-16x9.jpg')),
    cover([300, 0, 4410, 3500], 1260, 1000, [[610, 150, 100, 'StageDeck', 500], [614, 210, 36, 'Every speaker’s slides on one desk']], path.join(shops, 'cover-itch.jpg')),
    cover([500, 0, 3500, 3500], 1200, 1200, [[72, 160, 124, 'StageDeck', 500]], path.join(shops, 'thumb-square.jpg')),
    ...[['cue-presentation-with-go', 'w-go'], ['pro-approve-request', 'w-request'], ['pro-stage-view-tablet', 'w-names'], ['pro-message-to-speaker', 'w-speaker'], ['pro-destinations', 'w-destinations'], ['live-status-and-slide-controls', 'w-live']]
      .map(([from, to]) => jpg(sharp(path.join(masters, from + '.png')).resize(2560, 1440, { fit: 'contain', background: '#0b0b0c' }), 91).toFile(path.join(shops, to + '.jpg')))
  ]);
})();
