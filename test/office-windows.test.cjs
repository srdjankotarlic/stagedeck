const { test } = require('node:test');
const assert = require('node:assert/strict');
const { closingWindows, stillShowing, officeGone } = require('../src/office-windows.cjs');

const notes = { x: -1920, y: 26, width: 1920, height: 1080 };
const slides = { x: 0, y: 0, width: 1920, height: 1080 };
const win = (id, alpha = 1, extra = {}) => ({ id, x: -1880, y: 66, width: 1300, height: 800, alpha, onscreen: true, name: '', ...extra });

// A watch that hands out the given window lists one by one, as the helper would.
function fakeWatch(lists) {
  const watch = { stopped: false, read: 0 };
  watch.next = async () => (watch.read < lists.length ? lists[watch.read++] : null);
  watch.stop = () => { watch.stopped = true; };
  return watch;
}

test('the closing show is every new PowerPoint window and any window of the same deck', () => {
  const before = new Set([1, 2]);
  const windows = [win(1, 1, { name: 'Budget 2027' }), win(2, 1, { name: 'A crvena' }), win(3), win(4, 1, { name: 'PowerPoint Presenter View - [A crvena]' })];
  assert.deepEqual([...closingWindows(windows, before, '/decks/A crvena.pptx')].sort(), [2, 3, 4]);
  // Names are compared in one Unicode form and without case.
  assert.deepEqual([...closingWindows([win(9, 1, { name: 'GOST PREDAVAČ' })], new Set([9]), '/x/Gost predavač.pptx')], [9]);
});

test('a window counts only while it is drawn on an output monitor', () => {
  const closing = new Set([5]);
  assert.equal(stillShowing([win(5)], closing, [notes]), true);
  assert.equal(stillShowing([win(5, 0)], closing, [notes]), false, 'faded out');
  assert.equal(stillShowing([win(5, 0.01)], closing, [notes]), false, 'too faint to see');
  assert.equal(stillShowing([win(5, 1, { onscreen: false })], closing, [notes]), false, 'on another Space');
  assert.equal(stillShowing([win(5)], closing, [slides]), false, 'not on a covered monitor');
  assert.equal(stillShowing([win(6)], closing, [notes]), false, 'not part of the closed show');
});

test('the covers wait for the document window to fade out, not for the next deck', async () => {
  const outputs = () => [notes, slides];
  const watch = fakeWatch([
    [win(7, 1), win(8, 0.02, { x: 0, y: 0, width: 1920, height: 1080 })],
    [win(7, 0.6)],
    // The next deck's window opens while the old one still fades.
    [win(7, 0.1), win(20, 1)],
    [win(20, 1)],
    [win(20, 1)]
  ]);
  assert.equal(await officeGone(watch, { before: new Set(), file: '/d/A.pptx', outputs }), 'gone');
  assert.equal(watch.read, 4);
  assert.equal(watch.stopped, true);
});

test('waiting for PowerPoint ends without a helper and after the timeout', async () => {
  assert.equal(await officeGone(null), 'not-watched');
  assert.equal(await officeGone(fakeWatch([])), 'no-helper');
  const stuck = fakeWatch(Array.from({ length: 50 }, () => [win(3)]));
  const slow = { ...stuck, next: async () => { await new Promise(resolve => setTimeout(resolve, 5)); return stuck.next(); } };
  assert.equal(await officeGone(slow, { outputs: () => [notes], timeout: 30 }), 'timeout');
  assert.equal(stuck.stopped, true);
});
