const { test } = require('node:test');
const assert = require('node:assert/strict');
const { presentWindow } = require('../src/output-covers.cjs');

// A BrowserWindow stand-in that records what was done to it, in order.
function fakeWindow(page) {
  const log = [];
  return {
    log,
    setOpacity: value => log.push(`opacity ${value}`),
    showInactive: () => log.push('show'),
    moveTop: () => log.push('top'),
    isDestroyed: () => false,
    webContents: {
      executeJavaScript: script => { log.push('frames'); return page(script); },
      capturePage: () => { log.push('capture'); return Promise.resolve({ isEmpty: () => log.filter(e => e === 'capture').length < 2 }); }
    }
  };
}

test('a window is shown almost transparent and made opaque once its page was composited', async () => {
  const window = fakeWindow(script => {
    assert.match(script, /requestAnimationFrame/);
    return Promise.resolve(true);
  });
  const traces = [];
  await presentWindow(window, (name, detail) => traces.push(`${name} ${detail}`));
  const [first, ...rest] = window.log;
  const alpha = Number(first.split(' ')[1]);
  assert.ok(alpha > 0 && alpha < 0.05, 'shown almost transparent, not fully transparent');
  // Animation frames alone were not enough on a real Windows laptop: a picture
  // of the page is taken, again while it comes back empty.
  assert.deepEqual(rest, ['show', 'top', 'frames', 'capture', 'capture', 'opacity 1']);
  assert.match(traces[0], /^window:presented \d+ ms$/);
});

test('a page that never answers does not keep the window transparent', async () => {
  const window = fakeWindow(() => new Promise(() => {}));
  const traces = [];
  const started = Date.now();
  await presentWindow(window, (name, detail) => traces.push(`${name} ${detail}`));
  assert.equal(window.log.at(-1), 'opacity 1');
  assert.ok(Date.now() - started < 1000);
  assert.match(traces[0], /timeout$/);
});
