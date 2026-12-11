// Prints one step of a scripts/check-windows-real-powerpoint.cjs run as a
// timeline: StageDeck's trace, what each screen showed, and the StageDeck and
// PowerPoint windows on each screen, all in ms from the start of the step.
//   node scripts/real-powerpoint-timeline.cjs <results folder> <step number> [screen]
const fs = require('node:fs');
const path = require('node:path');
const [folder, number, only] = process.argv.slice(2);
const report = JSON.parse(fs.readFileSync(path.join(folder, 'report.json'), 'utf8'));
const step = report.steps[Number(number) - 1];
if (!step) { console.log(report.error || `No step ${number}.`); process.exit(1); }
const end = report.steps[Number(number)]?.started || step.settled || report.ended;
const at = time => String(time - step.started).padStart(6) + ' ms';
const events = [];
for (const line of fs.readFileSync(path.join(folder, 'trace.log'), 'utf8').split('\n')) {
  const [time, name, ...detail] = line.split(' ');
  if (Number(time) >= step.started - 50 && Number(time) < end) events.push([Number(time), `trace  ${name} ${detail.join(' ')}`]);
}
const NAMES = ['desktop', 'A1', 'A2', 'B1', 'B2', 'P1', 'P2'];
for (const display of report.displays.filter(d => d.role !== 'none' && (!only || d.name === only))) {
  let last = '';
  for (const frame of report.frames[display.name].filter(f => f.time >= step.started && f.time < end)) {
    const top = NAMES.map((name, i) => [name, frame.shares[i]]).filter(([, v]) => v > 0.02).map(([n, v]) => `${n} ${v.toFixed(2)}`).join(' ');
    const text = `rgb ${frame.color.join(',')} black ${frame.black} ${top}`;
    if (text !== last) events.push([frame.time, `${display.name.padEnd(8)} ${text}`]);
    last = text;
  }
  let previous = '';
  for (const entry of report.windowLog.filter((e, k) => e.time < end && (report.windowLog[k + 1]?.time || end) > step.started)) {
    const inter = w => Math.max(0, Math.min(w.x + w.width, display.physical.x + display.physical.width) - Math.max(w.x, display.physical.x)) * Math.max(0, Math.min(w.y + w.height, display.physical.y + display.physical.height) - Math.max(w.y, display.physical.y));
    const list = entry.windows.filter(w => inter(w) > 0 && ['electron', 'stagedeck', 'powerpnt'].includes(w.process))
      .map(w => `${w.process === 'powerpnt' ? 'PPT' : 'SD'}:${w.title.slice(0, 40)}${w.topmost ? '^' : ''}${w.minimized ? '_' : ''}`).join(' | ');
    const active = entry.windows.find(w => w.handle === entry.foreground);
    const text = `${list}   [active: ${active ? active.process + ' ' + active.title.slice(0, 30) : entry.foreground}]`;
    if (text !== previous) events.push([Math.max(entry.time, step.started), `win-${display.name.padEnd(4)} ${text}`]);
    previous = text;
  }
}
console.log(`${step.name}: command ${step.command} ms`);
for (const [time, text] of events.sort((a, b) => a[0] - b[0])) console.log(`${at(time)}  ${text}`);
