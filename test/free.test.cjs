const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { makeEvent, allocateFiles, countPresentations, collectFiles } = require('../src/library.cjs');
const { edition } = require('../src/edition.cjs');

test('both editions ship the project license outside the app archive', () => {
  for (const config of [require('../package.json').build, require('../scripts/free-builder.cjs')]) {
    assert.ok(config.extraResources.some(file => file.from === 'LICENSE' && file.to === 'StageDeck-LICENSE.txt'));
  }
});

test('Free isolates installed product, user data, plugin and bridge from full and preview', () => {
  const free = edition(true);
  assert.equal(free.limit, 3);
  for(const other of [edition(false), edition(false,true)]){
    assert.equal(other.limit, 32);
    for(const key of ['name', 'plugin', 'profile', 'bridgePort', 'stagePort']) assert.notEqual(free[key], other[key]);
  }
  const config = require('../scripts/free-builder.cjs');
  assert.notEqual(config.appId, require('../package.json').build.appId);
  assert.equal(config.extraMetadata.stagedeckFree,true);
  assert.equal(config.productName,free.name);
  assert.equal(config.nsis.shortcutName,free.name);
});

test('Any three presentations per event in Free, including watched folders and non-contiguous XL keys', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'stage-free-'));
  t.after(() => fs.rmSync(root, {recursive:true,force:true}));
  for (let i = 1; i <= 34; i++) fs.writeFileSync(path.join(root, i + (i%2 ? '.pptx' : '.pdf')), 'test');
  const event = makeEvent(), other = makeEvent(), paths = collectFiles([root]);
  const add = (ev, files, key) => allocateFiles(ev,files,key,edition(true).limit);
  const first = add(event, [paths[0], paths[0]],31);
  assert.equal(first.added.length,1);
  assert.equal(event.slots[31].path,paths[0]);
  assert.equal(add(event,paths,16).skipped,31);
  assert.equal(countPresentations(event),3);
  assert.deepEqual(add(event,[paths[8]],29), {added:[],skipped:1});
  assert.equal(add(other, paths).added.length, 3);
  event.slots[16] = null;
  assert.equal(add(event, [paths[4]],16).added.length,1);
  assert.equal(countPresentations(event),3);
  assert.equal(countPresentations(other),3);
  assert.equal(allocateFiles(makeEvent(),paths).added.length,32);
});
