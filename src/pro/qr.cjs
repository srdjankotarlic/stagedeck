// Small QR encoder (byte mode, error correction M, versions 1-6) for the
// device links, so no extra package or online service sees them.
const DATA = [0, 16, 28, 44, 64, 86, 108], EC = [0, 10, 16, 26, 18, 24, 16], BLOCKS = [0, 1, 1, 1, 2, 2, 4];
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = x << 1 ^ (x & 128 ? 0x11d : 0); }
const multiply = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
function correction(data, degree) {
  let generator = [1];
  for (let i = 0; i < degree; i++) {
    const next = Array(generator.length + 1).fill(0);
    generator.forEach((c, j) => { next[j] ^= c; next[j + 1] ^= multiply(c, EXP[i]); });
    generator = next;
  }
  const rest = [...data, ...Array(degree).fill(0)];
  for (let i = 0; i < data.length; i++) { const factor = rest[i]; generator.forEach((c, j) => { rest[i + j] ^= multiply(c, factor); }); }
  return rest.slice(data.length);
}
const MASKS = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2,
  (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
function penalty(m) {
  const n = m.length; let score = 0, dark = 0;
  const lines = [...m, ...m.map((_, c) => m.map(row => row[c]))];
  for (const line of lines) {
    for (let i = 0, run = 1; i < n; i++) { if (i + 1 < n && line[i] === line[i + 1]) run++; else { if (run >= 5) score += run - 2; run = 1; } }
    const text = line.map(Number).join('');
    for (const pattern of ['10111010000', '00001011101']) for (let at = text.indexOf(pattern); at >= 0; at = text.indexOf(pattern, at + 1)) score += 40;
  }
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    if (m[r][c]) dark++;
    if (r + 1 < n && c + 1 < n && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
  }
  return score + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
}
function qrMatrix(text) {
  const bytes = [...Buffer.from(text, 'utf8')];
  const version = DATA.findIndex((size, v) => v && bytes.length <= size - 2);
  if (version < 1) throw Error('QR text is too long.');
  const bits = [0, 1, 0, 0, ...bytes.length.toString(2).padStart(8, '0').split('').map(Number), ...bytes.flatMap(b => b.toString(2).padStart(8, '0').split('').map(Number))];
  while (bits.length < DATA[version] * 8 && (bits.length % 8 || bits.length < (bytes.length + 2) * 8)) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < DATA[version]; pad ^= 0xec ^ 0x11) data.push(pad);
  const count = BLOCKS[version], short = Math.floor(data.length / count), blocks = [];
  for (let i = 0, at = 0; i < count; i++) { const size = short + (i >= count - data.length % count ? 1 : 0); blocks.push(data.slice(at, at += size)); }
  const ec = blocks.map(b => correction(b, EC[version])), stream = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) stream.push(b[i]);
  for (let i = 0; i < EC[version]; i++) for (const b of ec) stream.push(b[i]);
  const n = 17 + version * 4, modules = Array.from({ length: n }, () => Array(n).fill(false)), fixed = Array.from({ length: n }, () => Array(n).fill(false));
  const set = (r, c, dark) => { if (r >= 0 && c >= 0 && r < n && c < n) { modules[r][c] = !!dark; fixed[r][c] = true; } };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [row, column] of [[3, 3], [3, n - 4], [n - 4, 3]]) for (let r = -4; r <= 4; r++) for (let c = -4; c <= 4; c++) { const d = Math.max(Math.abs(r), Math.abs(c)); set(row + r, column + c, d !== 2 && d !== 4); }
  if (version > 1) for (let r = -2; r <= 2; r++) for (let c = -2; c <= 2; c++) set(n - 7 + r, n - 7 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  const format = mask => {
    let rest = mask; for (let i = 0; i < 10; i++) rest = rest << 1 ^ (rest >> 9) * 0x537;
    const value = (mask << 10 | rest) ^ 0x5412, bit = i => value >> i & 1;
    for (let i = 0; i < 6; i++) set(i, 8, bit(i));
    set(7, 8, bit(6)); set(8, 8, bit(7)); set(8, 7, bit(8));
    for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i));
    for (let i = 0; i < 8; i++) set(8, n - 1 - i, bit(i));
    for (let i = 8; i < 15; i++) set(n - 15 + i, 8, bit(i));
    set(n - 8, 8, 1);
  };
  format(0);
  let at = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < n; step++) for (let j = 0; j < 2; j++) {
      const c = right - j, r = (right + 1 & 2) === 0 ? n - 1 - step : step;
      if (!fixed[r][c] && at < stream.length * 8) { modules[r][c] = !!(stream[at >> 3] >> 7 - (at & 7) & 1); at++; }
    }
  }
  const apply = mask => { for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fixed[r][c] && MASKS[mask](r, c) === 0) modules[r][c] = !modules[r][c]; };
  let best = 0, lowest = Infinity;
  for (let mask = 0; mask < 8; mask++) { apply(mask); format(mask); const score = penalty(modules); if (score < lowest) { lowest = score; best = mask; } apply(mask); }
  apply(best); format(best);
  return modules;
}
function qrSvg(text) {
  const matrix = qrMatrix(text), size = matrix.length + 8;
  const path = matrix.flatMap((row, r) => row.map((dark, c) => dark ? `M${c + 4} ${r + 4}h1v1h-1z` : '')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path d="${path}"/></svg>`;
}
module.exports = { qrMatrix, qrSvg };
