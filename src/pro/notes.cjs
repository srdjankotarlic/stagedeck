// Speaker notes read from the PPTX file itself, in slide-show order.
const path = require('node:path').posix;
const AdmZip = require('adm-zip');
const decode = text => text.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&apos;', "'").replaceAll('&amp;', '&');
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w:]+)="([^"]*)"/g)].map(m => [m[1], m[2]]));

function readNotes(file) {
  const zip = new AdmZip(file);
  const read = name => { const entry = zip.getEntry(name); return entry ? entry.getData().toString('utf8') : ''; };
  const relations = part => new Map([...read(path.join(path.dirname(part), '_rels', path.basename(part) + '.rels')).matchAll(/<Relationship\b[^>]*>/g)]
    .map(m => attributes(m[0])).map(r => [r.Id, { type: r.Type || '', target: (r.Target || '').startsWith('/') ? r.Target.slice(1) : path.normalize(path.join(path.dirname(part), r.Target || '')) }]));
  const root = relations('ppt/presentation.xml');
  return [...read('ppt/presentation.xml').matchAll(/<p:sldId\b[^>]*>/g)].map(m => {
    const slide = root.get(attributes(m[0])['r:id'])?.target;
    const notes = slide && [...relations(slide).values()].find(r => r.type.endsWith('/notesSlide'))?.target;
    if (!notes) return '';
    // Only the body placeholder holds notes; others are the slide number or date.
    const body = [...read(notes).matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)].map(x => x[0]).find(x => /<p:ph\b[^>]*type="body"/.test(x));
    if (!body) return '';
    return [...body.matchAll(/<a:p\b[^>]*\/>|<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g)]
      .map(p => [...(p[1] || '').matchAll(/<a:t>([\s\S]*?)<\/a:t>|<a:br\b[^>]*\/?>/g)].map(t => t[1] === undefined ? '\n' : decode(t[1])).join(''))
      .join('\n').trim().slice(0, 8000);
  });
}
module.exports = { readNotes };
