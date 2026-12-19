// Largest tiles for 1-12 speakers on any screen shape; keeps them close to a
// portrait card so photos and names both fit.
export function bestGrid(count, width, height, gap = 20) {
  let best = { columns: 1, rows: 1, width: 0, height: 0, score: -1 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const w = (width - gap * (columns - 1)) / columns, h = (height - gap * (rows - 1)) / rows;
    if (w <= 0 || h <= 0) continue;
    const tileW = Math.min(w, h * 1.25), tileH = Math.min(h, tileW * 1.3);
    const empty = columns * rows - count, score = tileW * tileH * (1 - empty * .02);
    if (score > best.score) best = { columns, rows, width: Math.floor(tileW), height: Math.floor(tileH), score };
  }
  return best;
}
export function initials(name) {
  const words = String(name || '').replace(/^(dr|prof|mr|mrs|ms)\.?\s+/i, '').split(/\s+/).filter(Boolean);
  return (words.length > 1 ? [...words[0]][0] + [...words.at(-1)][0] : [...(words[0] || '?')].slice(0, 2).join('')).toUpperCase();
}
export function readable(hex) {
  const [r, g, b] = [1, 3, 5].map(i => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });
  return .2126 * r + .7152 * g + .0722 * b > .36 ? '#0b1020' : '#ffffff';
}
