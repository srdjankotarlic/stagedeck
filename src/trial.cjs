'use strict';
const fs = require('node:fs');
const path = require('node:path');
const duration = 30 * 86400000;

// Offline, local to this OS profile. No account or device identifiers.
function startTrial(dir, now = Date.now) {
  const file = path.join(dir, 'trial-clock.json');
  let start, last;
  try {
    fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(file)) {
      start = last = now();
      fs.writeFileSync(file, JSON.stringify({ start, last }), { flag:'wx', mode:0o600 });
    } else {
      ({ start, last } = JSON.parse(fs.readFileSync(file, 'utf8')));
      if (![start,last].every(Number.isSafeInteger) || start <= 0 || last < start) return () => 0;
    }
  } catch { return () => 0; }
  let blocked = false;
  return () => {
    const time = now();
    if (blocked || time < last - 60000) {
      blocked = true;
      return 0;
    }
    if (time >= last + 60000 || (time >= start + duration && last < start + duration)) {
      last = time;
      try {
        fs.writeFileSync(file + '.tmp', JSON.stringify({ start, last }), { mode:0o600 });
        fs.renameSync(file + '.tmp', file);
      } catch { blocked = true; return 0; }
    }
    return Math.max(last,time) < start + duration ? start + duration : 0;
  };
}
module.exports = { startTrial };
