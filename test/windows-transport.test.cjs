const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PowerPoint } = require('../src/powerpoint.cjs');
test('Windows transport warms up without starting Office and recovers after worker exit', { skip: process.platform !== 'win32', timeout: 30000 }, async () => {
  const ppt = new PowerPoint();
  try {
    ppt.warmup();
    const first = ppt.child;
    assert.ok(first);
    ppt.warmup();
    assert.equal(ppt.child, first, 'warmup must not spawn duplicate workers');
    const status = await ppt.execute('status');
    assert.equal(status.running, false, 'CI must not start PowerPoint while warming the transport');
    assert.deepEqual(status.windows, []);
    await new Promise(resolve => { first.once('exit', resolve); first.kill(); });
    assert.equal(ppt.child, null);
    assert.equal((await ppt.execute('status')).running, false);
    assert.notEqual(ppt.child, first);
  } finally { ppt.dispose(); }
});
test('Windows standby worker takes over after Office closes without a new PowerShell start', { skip: process.platform !== 'win32', timeout: 60000 }, async t => {
  const ppt = new PowerPoint();
  try {
    let started = Date.now();
    assert.equal((await ppt.execute('status')).running, false);
    const cold = Date.now() - started;
    ppt.standby();
    const spare = ppt.spare;
    assert.ok(spare && spare !== ppt.child, 'the standby must be a separate worker');
    ppt.standby();
    assert.equal(ppt.spare, spare, 'standby must not spawn duplicate workers');
    assert.equal(await spare.ready, true, 'the standby worker must finish loading');
    // Office closed: the worker that controlled it exits.
    await ppt.retireWindows();
    started = Date.now();
    assert.equal((await ppt.execute('status')).running, false);
    const takeover = Date.now() - started;
    assert.equal(ppt.child, spare, 'the standby worker takes over');
    assert.equal(ppt.spare, null);
    t.diagnostic(`cold worker ${cold} ms, standby takeover ${takeover} ms`);
    assert.ok(takeover < Math.max(500, cold / 2), `standby takeover ${takeover} ms is not faster than a cold start of ${cold} ms`);
    ppt.standby();
    const unused = ppt.spare;
    ppt.dispose();
    assert.ok(unused.killed, 'dispose must stop an unused standby worker');
  } finally { ppt.dispose(); }
});
test('Windows lets go of a PowerPoint that stays open for the user\'s presentations', { skip: process.platform !== 'win32' }, async () => {
  for (const [result, retire] of [[{ ok: true, officeLeftOpen: true }, true], [{ ok: true, officeClosed: true }, true], [{ ok: true, officeLeftOpen: false }, false]]) {
    const ppt = new PowerPoint();
    let retired = false;
    ppt.run = async () => result;
    ppt.retireWindows = async () => { retired = true; };
    await ppt.execute('stop', 'deck.pptx');
    assert.equal(retired, retire, JSON.stringify(result));
    ppt.dispose();
  }
});
test('Windows worker brings windows to the front without starting Office', { skip: process.platform !== 'win32', timeout: 30000 }, async () => {
  const ppt = new PowerPoint();
  try {
    const result = await ppt.execute('front', '', '', { handles: [] });
    assert.equal(result.ok, true);
    assert.equal(result.active, false, 'no window was given');
    assert.equal((await ppt.execute('status')).running, false, 'bringing a window forward must not start PowerPoint');
  } finally { ppt.dispose(); }
});
test('Windows worker watches a show and reveals PowerPoint without starting Office', { skip: process.platform !== 'win32', timeout: 30000 }, async () => {
  const ppt = new PowerPoint();
  try {
    const watched = await ppt.execute('watch', 'C:\\StageDeck test\\Not started.pptx');
    assert.equal(watched.ok, true);
    assert.equal(watched.showing, undefined, 'with no StageDeck show there is nothing to report');
    const revealed = await ppt.execute('reveal');
    assert.equal(revealed.ok, true);
    assert.equal(revealed.revealed, 0, 'no PowerPoint editor was made transparent');
    assert.equal((await ppt.execute('status')).running, false, 'watching must not start PowerPoint');
  } finally { ppt.dispose(); }
});
