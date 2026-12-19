// Reads single parts of a presentation without loading the whole file: decks
// with video can be gigabytes, and this runs while pictures are on screen.
const fs = require('node:fs'), zlib = require('node:zlib'), path = require('node:path');

function openDeck(file) {
  const handle = fs.openSync(file, 'r');
  const at = (position, length) => { const buffer = Buffer.alloc(length); return buffer.subarray(0, fs.readSync(handle, buffer, 0, length, position)); };
  try {
    const size = fs.fstatSync(handle).size, tail = at(Math.max(0, size - 65557), Math.min(size, 65557)), end = tail.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
    if (end < 0) throw Error('not a zip file');
    const length = tail.readUInt32LE(end + 12), start = tail.readUInt32LE(end + 16), entries = new Map();
    if (length > 64 << 20) throw Error('unsupported zip file');
    const list = at(start, length);
    for (let i = 0; i + 46 <= list.length && list.readUInt32LE(i) === 0x02014b50;) {
      const name = list.readUInt16LE(i + 28);
      entries.set(list.toString('utf8', i + 46, i + 46 + name), { method: list.readUInt16LE(i + 10), size: list.readUInt32LE(i + 20), offset: list.readUInt32LE(i + 42) });
      i += 46 + name + list.readUInt16LE(i + 30) + list.readUInt16LE(i + 32);
    }
    const data = name => {
      const entry = entries.get(name); if (!entry || entry.size > 32 << 20) return null;
      const head = at(entry.offset, 30), bytes = at(entry.offset + 30 + head.readUInt16LE(26) + head.readUInt16LE(28), entry.size);
      return entry.method === 8 ? zlib.inflateRawSync(bytes) : bytes;
    };
    return {
      names: [...entries.keys()], data, read: name => data(name)?.toString('utf8') || '',
      has: name => entries.has(name), close: () => fs.closeSync(handle)
    };
  } catch (error) { fs.closeSync(handle); throw error; }
}
// A file PowerPoint cannot open is refused before the current show is closed.
function checkDeck(file) {
  const type = path.extname(file).toLowerCase(), handle = fs.openSync(file, 'r'), head = Buffer.alloc(1024);
  let length; try { length = fs.readSync(handle, head, 0, 1024, 0); } finally { fs.closeSync(handle); }
  const damaged = () => Error('Fajl je oštećen ili nije prezentacija. Prikaz nije promenjen.');
  if (type === '.pdf') { if (!head.subarray(0, length).includes('%PDF-')) throw damaged(); return; }
  if (!/^\.(pptx|pptm|ppsx|ppsm)$/.test(type)) return;
  if (length > 8 && head.readUInt32BE(0) === 0xd0cf11e0) throw Error('Prezentacija je zaštićena lozinkom. Sačuvaj kopiju bez lozinke. Prikaz nije promenjen.');
  if (head.toString('latin1', 0, 2) !== 'PK') throw damaged();
  let deck; try { deck = openDeck(file); } catch (error) { if (/unsupported/.test(error.message)) return; throw damaged(); }
  try { if (!deck.has('ppt/presentation.xml')) throw damaged(); } finally { deck.close(); }
}
// Width divided by height. An older or unreadable file counts as 16:9: PowerPoint
// then adds its own black bars around a narrower slide.
function slideRatio(file) {
  try {
    const deck = openDeck(file), size = /<p:sldSz\b[^>]*>/.exec(deck.read('ppt/presentation.xml'))?.[0] || ''; deck.close();
    const ratio = Number(/\scx="(\d+)"/.exec(size)?.[1]) / Number(/\scy="(\d+)"/.exec(size)?.[1]);
    return ratio > .2 && ratio < 8 ? ratio : 16 / 9;
  } catch { return 16 / 9; }
}
module.exports = { openDeck, checkDeck, slideRatio };
