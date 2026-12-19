// Builds the README hero and the 1280x640 GitHub social preview from the real screenshots in docs/media.
const sharp = require('sharp');
const fs = require('node:fs');
const path = require('node:path');

const media = path.join(__dirname, '..', 'docs/media');
const icon = fs.readFileSync(path.join(media, 'stagedeck-icon.svg'), 'utf8');
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

async function shot(file, width, radius = 14) {
  const img = await sharp(path.join(media, file)).resize({ width }).png().toBuffer();
  const { height } = await sharp(img).metadata();
  const mask = Buffer.from(`<svg width="${width}" height="${height}"><rect width="${width}" height="${height}" rx="${radius}" ry="${radius}"/></svg>`);
  const rounded = await sharp(img).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
  const pad = 40;
  const shadow = await sharp(Buffer.from(`<svg width="${width + pad * 2}" height="${height + pad * 2}"><defs><filter id="b"><feGaussianBlur stdDeviation="16"/></filter></defs><rect x="${pad}" y="${pad + 10}" width="${width}" height="${height}" rx="${radius}" fill="#000" opacity="0.55" filter="url(#b)"/></svg>`)).png().toBuffer();
  const framed = await sharp(shadow).composite([{ input: rounded, left: pad, top: pad }]).png().toBuffer();
  return { input: framed, width: width + pad * 2, height: height + pad * 2, pad };
}

async function build({ width, height, out, headline, sub, chips, cta, desk, audience, presenter, labels }) {
  const bg = Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
<defs><radialGradient id="g" cx="78%" cy="20%" r="85%"><stop offset="0" stop-color="#23345f"/><stop offset="0.55" stop-color="#121a2e"/><stop offset="1" stop-color="#0a0d16"/></radialGradient></defs>
<rect width="100%" height="100%" fill="url(#g)"/></svg>`);
  const s = width / 1600;
  const lines = headline.map((l, i) => `<text x="${64 * s}" y="${(230 + i * 66) * s}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${56 * s}" font-weight="700" fill="#f3f6fc">${esc(l)}</text>`).join('');
  const subs = sub.map((l, i) => `<text x="${64 * s}" y="${(230 + headline.length * 66 + 22 + i * 36) * s}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${26 * s}" fill="#aab6d3">${esc(l)}</text>`).join('');
  let cx = 64 * s; const cy = (230 + headline.length * 66 + 22 + sub.length * 36 + 30) * s;
  const chipSvg = chips.map(c => { const w = (c.length * 10.6 + 36) * s; const r = `<rect x="${cx}" y="${cy}" width="${w}" height="${40 * s}" rx="${20 * s}" fill="#1c2742" stroke="#3a4d7d"/><text x="${cx + 18 * s}" y="${cy + 27 * s}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${19 * s}" font-weight="600" fill="#d5def3">${esc(c)}</text>`; cx += w + 10 * s; return r; }).join('');
  const ctaY = cy + 70 * s, ctaW = (cta.length * 12.6 + 76) * s;
  const ctaSvg = `<rect x="${64 * s}" y="${ctaY}" width="${ctaW}" height="${58 * s}" rx="${29 * s}" fill="#3d7bfd"/><polygon points="${(88) * s},${ctaY + 17 * s} ${(88) * s},${ctaY + 41 * s} ${(108) * s},${ctaY + 29 * s}" fill="#fff"/><text x="${120 * s}" y="${ctaY + 37 * s}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${23 * s}" font-weight="700" fill="#fff">${esc(cta)}</text>`;
  const brand = `<g transform="translate(${64 * s},${84 * s}) scale(${1.9 * s})" fill="none" stroke="#5b8cff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${icon.replace(/<\?xml[^>]*>/, '').replace(/<svg[^>]*>/, '').replace('</svg>', '')}</g><text x="${120 * s}" y="${120 * s}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${34 * s}" font-weight="700" fill="#f3f6fc">StageDeck</text><text x="${64 * s}" y="${158 * s}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${22 * s}" fill="#7d8bb0">$3 once · open source · Windows &amp; Mac</text>`;
  const text = Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">${brand}${lines}${subs}${chipSvg}${ctaSvg}</svg>`);

  const d = await shot(desk, Math.round(width * 0.45));
  const a = await shot(audience, Math.round(width * 0.25), 10);
  const p = await shot(presenter, Math.round(width * 0.25), 10);
  const deskLeft = Math.round(width - d.width + d.pad * 0.6), deskTop = Math.round(height * 0.12) - d.pad;
  const label = (x, y, t) => ({ input: Buffer.from(`<svg width="${(t.length * 8.8 + 28) * s}" height="${32 * s}"><rect width="100%" height="100%" rx="${16 * s}" fill="#0b1020" stroke="#3a4d7d"/><text x="${14 * s}" y="${22 * s}" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-size="${16 * s}" font-weight="600" fill="#cfd9f2">${esc(t)}</text></svg>`), left: Math.round(x), top: Math.round(y) });
  const pLeft = Math.round(width - p.width + p.pad * 0.4), pTop = Math.round(height - p.height + p.pad * 0.15);
  const aLeft = Math.round(pLeft - a.width + a.pad * 1.6), aTop = Math.round(height - a.height + a.pad * 0.15);
  await sharp(bg).composite([
    { input: text, left: 0, top: 0 },
    { input: d.input, left: deskLeft, top: deskTop },
    { input: a.input, left: aLeft, top: aTop },
    { input: p.input, left: pLeft, top: pTop },
    label(deskLeft + d.pad + 16 * s, deskTop + d.pad - 44 * s, labels[0]),
    label(aLeft + a.pad + 10 * s, aTop + a.pad - 40 * s, labels[1]),
    label(pLeft + p.pad + 10 * s, pTop + p.pad - 40 * s, labels[2]),
  ]).png({ compressionLevel: 9 }).toFile(out);
  console.log(path.relative(process.cwd(), out), Math.round(fs.statSync(out).size / 1024) + ' KB');
}

(async () => {
  const common = { desk: 'pro-live-control.webp', audience: 'pro-message-to-speaker.webp', presenter: 'pro-stage-view-tablet.webp', labels: ['Operator', 'Speaker · live', 'Speaker · picks their name'] };
  await build({ ...common, width: 1600, height: 840, out: path.join(media, 'stagedeck-hero.png'),
    headline: ['Every deck of your show.', 'One desk. One GO.'],
    sub: ['PowerPoint & PDF playback for live events.', 'Speakers pick themselves. You keep control.'],
    chips: ['Up to 10 destinations', 'Tablets by QR', 'Windows & Mac'], cta: 'Watch the 18-second demo' });
  await build({ ...common, width: 1280, height: 640, out: path.join(media, 'stagedeck-social-preview.png'),
    headline: ['Every deck of your show.', 'One desk. One GO.'],
    sub: ['PowerPoint & PDF playback for live events.'],
    chips: ['Windows', 'Mac', 'Stream Deck XL'], cta: '$3 once, no subscription' });
  // Store covers: Gumroad (16:9) and itch.io (630x500, twice the size).
  const store = path.join(__dirname, '..', '.test-output/store'); fs.mkdirSync(store, { recursive: true });
  await build({ ...common, width: 1280, height: 720, out: path.join(store, 'gumroad-cover.png'),
    headline: ['Every deck of your show.', 'One desk. One GO.'], sub: ['Speakers pick themselves. You keep control.'], chips: ['Windows', 'Mac', '10 destinations'], cta: '$3 once, no subscription' });
})().catch(e => { console.error(e); process.exitCode = 1; });
