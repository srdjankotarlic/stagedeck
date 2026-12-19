const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('adm-zip');
const { WebSocket } = require('ws');
const m = require('../src/pro/model.cjs');
const { readNotes } = require('../src/pro/notes.cjs');
const { qrMatrix } = require('../src/pro/qr.cjs');
const { DestinationServer, lanAddresses, numericHost } = require('../src/pro/server.cjs');
const { labels } = require('../ui/messages.json');

const display = (id, label = 'D' + id) => ({ id, label, bounds: { x: (id - 1) * 1920, y: 0, width: 1920, height: 1080 } });
const displays = [1, 2, 3, 4].map(id => display(id));
const dest = (id, content, displayId) => ({ id, kind: displayId ? 'display' : 'network', name: id, content, ...(displayId ? { displayId, label: 'D' + displayId } : { token: m.newToken() }) });
const speakers = [{ id: 'ana', name: 'Ana', role: '', photo: '', slotId: 's1', color: '' }, { id: 'marko', name: 'Marko', role: '', photo: '', slotId: 's2', color: '' }];
const stage = (over = {}) => ({ ...m.cleanStage({}), speakers, ...over });
const slots = [{ id: 's1', name: 'Keynote', path: '/secret/Keynote.pptx' }, { id: 's2', name: 'Demo', path: '/secret/Demo.pptx' }, null];

test('Pro is off for an existing library and reading it changes nothing', () => {
  const library = { version: 1, events: [{ id: 'e', name: 'E', slots: [] }] }, before = JSON.stringify(library);
  assert.equal(m.proOf(library).enabled, false); assert.deepEqual(m.stageOf(library.events[0]).speakers, []);
  assert.equal(JSON.stringify(library), before);
  for (const pro of [null, 'x', [], { enabled: 'yes', destinations: [null, { id: 1 }, { id: 'a', kind: 'evil' }] }]) assert.deepEqual(m.proOf({ pro }), { enabled: false, idle: 'black', rate: 0, steady: true, destinations: [] });
});
test('ten destinations and no more', () => {
  const pro = m.proOf({});
  for (let i = 0; i < 10; i++) m.addDestination(pro, { kind: 'network', content: 'stage', name: 'T' + i });
  assert.throws(() => m.addDestination(pro, { kind: 'network' }), /10 destinacija/);
  assert.equal(new Set(pro.destinations.map(d => d.token)).size, 10);
});
test('monitors are found again after an id change, never guessed', () => {
  const moved = [display(1), { ...display(9, 'D2') }];
  assert.equal(m.matchDisplays([dest('a', 'slides', 2)], moved).get('a').id, 9);
  const twins = [display(1), display(8, 'D2'), display(9, 'D2')];
  assert.equal(m.matchDisplays([dest('a', 'slides', 2)], twins).size, 0);
});
test('PowerPoint is never hosted on the operator screen while another output exists', () => {
  const contents = ['stage', 'slides', 'notes', 'black', 'logo', 'off'];
  for (const a of contents) for (const b of contents) for (const c of contents) {
    const plan = m.planPro({ destinations: [dest('own', 'slides', 1), dest('a', a, 2), dest('b', b, 3), dest('c', c, 4)] }, displays, 1);
    const hosts = [...plan.slides, ...plan.notes].map(d => d.id), active = [a, b, c].filter(x => x !== 'off').length;
    if (active) assert.ok(!hosts.includes(1), [a, b, c].join());
    assert.equal(new Set(hosts).size, hosts.length, 'one native view per monitor');
    assert.equal(plan.hasOutput, true);
    if ([a, b, c].includes('slides')) assert.equal([a, b, c][plan.slides[0].id - 2], 'slides');
  }
  assert.equal(m.planPro({ destinations: [dest('t', 'stage')] }, displays, 1).hasOutput, false);
  const shared = m.planPro({ destinations: [dest('a', 'slides', 2)] }, displays.slice(0, 2), 1, true);
  assert.deepEqual([shared.shared, shared.slides[0].id, shared.notes[0].id], [true, 2, 2], 'a Mac keeps Presenter View behind the only output');
  assert.equal(m.planPro({ destinations: [dest('a', 'slides', 1)] }, displays.slice(0, 1), 1, true).notes.length, 0);
  const steady = m.planPro({ destinations: [dest('a', 'stage', 2), dest('b', 'slides', 3)] }, displays, 1, true, true);
  assert.deepEqual([steady.slides[0].id, steady.notes.length, steady.steady], [3, 0, true], 'one window, no Presenter View');
  assert.equal(m.planPro({ destinations: [dest('t', 'stage')] }, displays, 1, true, true).hasOutput, false);
  const missing = m.planPro({ destinations: [dest('x', 'slides', 7), dest('a', 'slides', 2)] }, displays, 1);
  assert.deepEqual([missing.missing, missing.slides[0].id], [['x'], 2]);
});
test('a speaker can do only what the operator allows', () => {
  const base = { stage: stage(), slots, live: null, busy: false, locked: false };
  const ask = (type, over = {}) => m.decideSpeakerAction(type, { ...base, ...over });
  assert.equal(ask('choose', { speakerId: 'ana' }).kind, 'request', 'asks by default');
  assert.equal(ask('choose', { speakerId: 'ana', stage: stage({ access: 'direct' }) }).kind, 'launch');
  assert.equal(ask('choose', { speakerId: 'marko', stage: stage({ access: 'direct' }), live: { id: 's1' } }).kind, 'request', 'never replaces a live show alone');
  assert.equal(ask('choose', { speakerId: 'marko', stage: stage({ access: 'direct' }), busy: true }).kind, 'request');
  assert.equal(ask('choose', { speakerId: 'ana', stage: stage({ access: 'view' }) }).reason, 'not-allowed');
  assert.equal(ask('choose', { speakerId: 'nobody' }).reason, 'invalid');
  assert.equal(ask('choose', { speakerId: 'ana', slots: [{ id: 's1', missing: true }] }).reason, 'no-presentation');
  for (const type of ['choose', 'next', 'previous', 'finish']) assert.equal(ask(type, { locked: true, live: { id: 's1' }, speakerId: 'ana' }).reason, 'locked');
  assert.equal(ask('next', { live: { id: 's1' } }).kind, 'navigate');
  assert.equal(ask('next', { live: { id: 'operator-deck' } }).reason, 'not-speaking');
  assert.equal(ask('finish', { live: { id: 's1' }, stage: stage({ finish: false }) }).reason, 'not-allowed');
  for (const type of ['stop', 'toggle', 'play', 'remove', '__proto__', undefined]) assert.equal(ask(type, { live: { id: 's1' } }).reason, 'invalid');
});
test('a destination never receives paths, codes or other events', () => {
  const context = { stage: stage(), event: { name: 'Summit' }, slots, live: { id: 's1', name: 'Keynote', path: '/secret/Keynote.pptx', kind: 'pptx', slide: 2, total: 9 }, idle: 'black', notesText: 'private', strings: {}, frames: {}, language: 'en' };
  for (const content of m.CONTENTS) {
    const value = m.destinationModel({ ...dest('a', content), token: 'ABCDEFGHJKMN' }, context), text = JSON.stringify(value);
    assert.ok(!/secret|ABCDEFGHJKMN/.test(text)); assert.equal(text.includes('private'), ['stage', 'notes'].includes(content), content);
  }
  assert.deepEqual(['slides', 'logo', 'stage', 'notes'].map(c => m.destinationModel(dest('a', c), { ...context, blackout: true }).dark), [true, true, false, false], 'fade to black covers the audience only');
});
test('stage settings reject unsafe values', () => {
  const event = { stage: { access: 'root', theme: { background: 'red;url(x)', radius: 900, logo: '../../x.png', font: 'evil' }, speakers: Array.from({ length: 20 }, (_, i) => ({ id: 'i' + i, name: 'N\n' + i, photo: '/etc/passwd' })) } };
  const value = m.stageOf(event);
  assert.equal(value.access, 'request'); assert.equal(value.speakers.length, 12); assert.equal(value.speakers[0].photo, ''); assert.equal(value.speakers[0].name, 'N 0');
  assert.deepEqual([value.theme.background, value.theme.radius, value.theme.logo, value.theme.font], [m.DEFAULT_THEME.background, 40, '', 'inter']);
});
test('notes are read in slide order with line breaks and entities', () => {
  const zip = new AdmZip(), add = (name, text) => zip.addFile(name, Buffer.from(text));
  const rel = (id, type, target) => `<Relationship Id="${id}" Type="http://x/${type}" Target="${target}"/>`;
  add('ppt/presentation.xml', '<p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/><p:sldId id="258" r:id="rId3"/></p:sldIdLst>');
  add('ppt/_rels/presentation.xml.rels', rel('rId1', 'slide', 'slides/slide1.xml') + rel('rId2', 'slide', 'slides/slide2.xml') + rel('rId3', 'slide', '/ppt/slides/slide3.xml'));
  for (const n of [1, 2]) add(`ppt/slides/_rels/slide${n}.xml.rels`, rel('a', 'slideLayout', '../x.xml') + rel('b', 'notesSlide', `../notesSlides/notesSlide${n}.xml`));
  add('ppt/notesSlides/notesSlide1.xml', '<p:sp><p:nvPr><p:ph type="sldNum"/></p:nvPr><a:p><a:t>1</a:t></a:p></p:sp><p:sp><p:nvPr><p:ph type="body" idx="1"/></p:nvPr><a:p><a:r><a:t>Prvi &amp; </a:t></a:r><a:r><a:t>drugi</a:t></a:r></a:p><a:p/><a:p><a:t>Čćž &lt;3</a:t></a:p></p:sp>');
  add('ppt/notesSlides/notesSlide2.xml', '<p:sp><p:ph type="body"/><a:p><a:t>Slajd dva</a:t></a:p></p:sp>');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sd-notes-')), 'a.pptx'); zip.writeZip(file);
  const notes = readNotes(file); assert.deepEqual([...notes], ['Slajd dva', 'Prvi & drugi\n\nČćž <3', '']); assert.equal(notes.last, 3);
});
test('QR codes have the right size and refuse text that does not fit', () => {
  assert.equal(qrMatrix('A').length, 21); assert.equal(qrMatrix('http://192.168.100.100:49400/#ABCDEFGHJKMN').length, 29); assert.equal(qrMatrix('x'.repeat(106)).length, 41);
  assert.throws(() => qrMatrix('x'.repeat(107)));
});
test('speaker tiles always fit, for 1 to 12 people on any screen', async () => {
  const { bestGrid, initials } = await import('../ui/pro/grid.js');
  for (const [w, h] of [[1920, 900], [1366, 600], [768, 900], [360, 560], [1080, 1700]]) for (let n = 1; n <= 12; n++) {
    const g = bestGrid(n, w, h, 20);
    assert.ok(g.columns * g.rows >= n && g.width > 40 && g.height > 40, `${n} ${w}x${h}`);
    assert.ok(g.columns * g.width + (g.columns - 1) * 20 <= w && g.rows * g.height + (g.rows - 1) * 20 <= h);
  }
  assert.deepEqual([initials('Dr Ana Marić'), initials('Željko'), initials('')], ['AM', 'ŽE', '?']);
});
test('only real network addresses are offered', () => {
  assert.deepEqual(lanAddresses({ lo0: [{ family: 'IPv4', address: '127.0.0.1', internal: true }], utun3: [{ family: 'IPv4', address: '10.8.0.2' }], en0: [{ family: 'IPv6', address: 'fe80::1' }, { family: 'IPv4', address: '10.0.0.9' }], en1: [{ family: 'IPv4', address: '192.168.1.5' }, { family: 'IPv4', address: '169.254.1.1' }] }), ['192.168.1.5', '10.0.0.9']);
  assert.deepEqual(['192.168.1.5:1', 'localhost', '[::1]:80', 'evil.com', ''].map(numericHost), [true, true, true, false, false]);
});
test('every Pro text has an English translation', () => {
  const source = ['ui/pro/panel.js', 'ui/pro/destination.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n') + fs.readFileSync(path.join(__dirname, '../src/pro/engine.cjs'), 'utf8').split('class ProMode')[0];
  const serbian = [...source.matchAll(/'([^'\n]+)'/g)].map(x => x[1]).filter(text => /[čćžšđČĆŽŠĐ]/.test(text) && !/StageDeck operator|novi od|ponovo da|povezujem|Poveži$/.test(text));
  assert.deepEqual([...new Set(serbian)].filter(text => !labels[text]), []);
});

async function withServer(run) {
  const assets = fs.mkdtempSync(path.join(os.tmpdir(), 'sd-assets-')), destinations = [dest('one', 'stage'), dest('two', 'slides')], log = [], sinks = new Map();
  const server = new DestinationServer({ port: 0, host: '127.0.0.1', assets, find: matches => destinations.find(d => matches(d.token)), attach: (id, sink) => { sinks.set(id, sink); sink.send('model', { id }); }, detach: id => log.push('detach ' + id), action: (id, action) => log.push(id + ' ' + action.type) });
  const port = await server.start();
  const open = (token, options = {}) => { const socket = new WebSocket(`ws://127.0.0.1:${port}/live`, { origin: `http://127.0.0.1:${port}`, ...options }); const messages = []; socket.on('message', (data, binary) => messages.push(binary ? data : JSON.parse(data))); socket.on('open', () => socket.send(JSON.stringify({ type: 'hello', token }))); socket.on('error', () => {}); return { socket, messages, closed: new Promise(resolve => socket.on('close', resolve)) }; };
  const until = async check => { for (const end = Date.now() + 5000; Date.now() < end;) { if (check()) return; await new Promise(r => setTimeout(r, 10)); } assert.fail('timeout ' + check); };
  try { await run({ port, open, until, destinations, log, sinks, assets, server }); } finally { server.stop(); }
}
test('a network device needs the code, and one link serves one device', () => withServer(async ({ open, until, destinations, log, sinks }) => {
  const first = open(destinations[0].token); await until(() => first.messages.length === 1);
  first.socket.send(JSON.stringify({ type: 'action', action: { type: 'next' } })); await until(() => log.includes('one next'));
  sinks.get('one').frame('slides', Buffer.from('old')); sinks.get('one').frame('slides', Buffer.from('new')); await until(() => first.messages.length === 2);
  assert.equal(first.messages[1].toString('latin1'), '\x01new', 'only the newest picture is sent');
  const second = open(destinations[0].token); assert.equal(await first.closed, 4409); await until(() => second.messages.length === 1);
  assert.ok(!log.includes('detach one'), 'the replaced device does not switch off the new one');
  second.socket.close(); await until(() => log.includes('detach one'));
}));
test('wrong codes are refused and then blocked', () => withServer(async ({ open, destinations, log }) => {
  for (let i = 0; i < 10; i++) assert.equal(await open('WRONGWRONG' + i).closed, 4401);
  assert.equal(await open(destinations[0].token).closed, 1006, 'even the right code waits after ten failures'); assert.deepEqual(log, []);
}));
test('other web sites and unlisted files get nothing', () => withServer(async ({ port, open, destinations, assets }) => {
  assert.equal(await open(destinations[0].token, { origin: 'http://evil.example' }).closed, 1006);
  assert.equal(await open(destinations[0].token, { headers: { Host: 'evil.example' } }).closed, 1006);
  const get = url => fetch(`http://127.0.0.1:${port}${url}`);
  for (const url of ['/', '/destination.js', '/grid.js', '/destination.css', '/assets/fonts/inter-latin-400-normal.woff2']) assert.equal((await get(url)).status, 200, url);
  for (const url of ['/panel.js', '/../package.json', '/%2e%2e/package.json', '/asset/../x', '/asset/..%2Fx', '/library.json', '/constructor']) assert.equal((await get(url)).status, 404, url);
  const name = '123e4567-e89b-12d3-a456-426614174000.png'; fs.writeFileSync(path.join(assets, name), 'x');
  const response = await get('/asset/' + name); assert.equal(response.headers.get('content-type'), 'image/png'); assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal((await fetch(`http://127.0.0.1:${port}/`, { method: 'POST' })).status, 405);
}));
test('a damaged, locked or foreign file is refused before the show changes', async () => {
  const { checkDeck, openDeck } = require('../src/pro/deck-file.cjs'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stagedeck-deck-'));
  const put = (name, data) => { const file = path.join(dir, name); fs.writeFileSync(file, data); return file; };
  assert.throws(() => checkDeck(put('a.pptx', 'nonsense')), /oštećen/); assert.throws(() => checkDeck(put('a.pdf', 'nonsense')), /oštećen/);
  assert.throws(() => checkDeck(put('empty.pptx', '')), /oštećen/);
  assert.throws(() => checkDeck(put('b.pptx', Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(600)]))), /lozinkom/);
  checkDeck(put('b.pdf', '%PDF-1.7')); checkDeck(put('old.ppt', Buffer.from('d0cf11e0a1b11ae1', 'hex')));
  const Zip = require('adm-zip'), zip = new Zip(); zip.addFile('x.txt', Buffer.from('x')); assert.throws(() => checkDeck(put('c.pptx', zip.toBuffer())), /oštećen/);
  zip.addFile('ppt/presentation.xml', Buffer.from('<p/>'.repeat(500))); const good = put('d.pptx', zip.toBuffer()); checkDeck(good);
  const { slideRatio } = require('../src/pro/deck-file.cjs'), size = new Zip(); size.addFile('ppt/presentation.xml', Buffer.from('<p:sldSz cx="9144000" cy="6858000" type="screen4x3"/>'));
  assert.deepEqual([slideRatio(put('43.pptx', size.toBuffer())), slideRatio(path.join(dir, 'old.ppt')), slideRatio('/none')], [4 / 3, 16 / 9, 16 / 9]);
  const deck = openDeck(good); assert.equal(deck.read('ppt/presentation.xml').length, 2000); deck.close(); assert.throws(() => checkDeck(put('cut.pptx', fs.readFileSync(good).subarray(0, 80))), /oštećen/);
});
