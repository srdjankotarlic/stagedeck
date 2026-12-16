const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {makeEvent,allocateFiles,collectFiles,loadLibrary,saveLibrary,samePath}=require('../src/library.cjs');
function fixture(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stagedeck-test-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));return dir;}
test('imports only supported files, ignores Office temporary files and keeps a stable numeric order',t=>{const dir=fixture(t);for(const name of ['10 keynote.pptx','02 keynote.pptx','speaker.pdf','notes.txt','~$speaker.pptx'])fs.writeFileSync(path.join(dir,name),'test');assert.deepEqual(collectFiles([dir]).map(p=>path.basename(p)),['02 keynote.pptx','10 keynote.pptx','speaker.pdf']);});
test('adding files keeps existing key assignments and does not duplicate a file',t=>{const dir=fixture(t);const a=path.join(dir,'a.pptx'),b=path.join(dir,'b.pdf');fs.writeFileSync(a,'test');fs.writeFileSync(b,'test');const e=makeEvent();allocateFiles(e,[a],12);const id=e.slots[12].id;allocateFiles(e,[a,b]);assert.equal(e.slots[12].id,id);assert.equal(e.slots[0].path,b);assert.equal(e.slots.filter(Boolean).length,2);});
test('locked events cannot receive new files',()=>{const e=makeEvent();e.locked=true;assert.throws(()=>allocateFiles(e,[]),/zaključan/);});
test('PowerPoint paths with Serbian letters match macOS decomposed Unicode',()=>{const name='/Users/test/Gost predavač.pptx';assert.equal(samePath(name,name.normalize('NFD'),'darwin'),true);assert.equal(samePath('C:\\SHOW\\Talk.PPTX','c:\\show\\talk.pptx','win32'),true);assert.equal(samePath(name,'/different.pptx'),false);});
test('overflow is reported and never displaces an existing key',t=>{const dir=fixture(t);const files=Array.from({length:35},(_,i)=>{const p=path.join(dir,`${i}.pptx`);fs.writeFileSync(p,'test');return p;});const e=makeEvent();const result=allocateFiles(e,files);assert.equal(result.skipped,3);assert.equal(e.slots.length,32);assert.equal(e.slots[31].path,files[31]);});
test('saved layouts round-trip and damaged libraries are preserved for recovery',t=>{const dir=fixture(t),file=path.join(dir,'library.json');const initial=loadLibrary(file);initial.events[0].name='Test događaj';saveLibrary(file,initial);assert.equal(loadLibrary(file).events[0].name,'Test događaj');fs.writeFileSync(file,'broken json');const recovered=loadLibrary(file);assert.equal(recovered.events[0].slots.length,32);assert.ok(fs.readdirSync(dir).some(f=>f.startsWith('library.json.recovery-')));});

test('a file reached through a linked folder is the same presentation', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'stagedeck-link-'));
  try {
    fs.mkdirSync(path.join(base, 'real'));
    fs.writeFileSync(path.join(base, 'real', 'Gost predavač.pptx'), '');
    fs.symlinkSync(path.join(base, 'real'), path.join(base, 'linked'), 'junction');
    assert.equal(samePath(path.join(base, 'linked', 'Gost predavač.pptx'), path.join(base, 'real', 'Gost predavač.pptx')), true);
    assert.equal(samePath(path.join(base, 'linked', 'Other.pptx'), path.join(base, 'real', 'Gost predavač.pptx')), false);
  } finally { fs.rmSync(base, { recursive: true, force: true }); }
});

test('deleting an event removes only that layout and picks a neighbour', () => {
  const { deleteEvent } = require('../src/library.cjs');
  const [a, b, c] = ['A', 'B', 'C'].map(name => makeEvent(name));
  const library = { events: [a, b, c], currentEvent: b.id };
  deleteEvent(library, b.id);
  assert.deepEqual(library.events.map(e => e.name), ['A', 'C']);
  assert.equal(library.currentEvent, c.id, 'the next event becomes current');
  deleteEvent(library, a.id);
  assert.equal(library.currentEvent, c.id, 'deleting another event keeps the current one');
  deleteEvent(library, c.id, 'Moj događaj');
  assert.equal(library.events.length, 1, 'the last event is replaced by an empty one');
  assert.equal(library.events[0].name, 'Moj događaj');
  assert.equal(library.events[0].slots.filter(Boolean).length, 0);
  assert.equal(library.currentEvent, library.events[0].id);
});

test('locked or missing events cannot be deleted', () => {
  const { deleteEvent } = require('../src/library.cjs');
  const a = makeEvent('A'), b = makeEvent('B'); b.locked = true;
  const library = { events: [a, b], currentEvent: a.id };
  assert.throws(() => deleteEvent(library, b.id), /zaključan/);
  assert.throws(() => deleteEvent(library, 'missing'), /ne postoji/);
  assert.equal(library.events.length, 2);
});
