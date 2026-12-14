const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { messages } = require('../ui/messages.json');

const root = path.join(__dirname, '..');
const files = dir => fs.readdirSync(path.join(root, dir), { recursive: true })
  .map(name => path.join(dir, String(name)))
  .filter(name => /\.(cjs|ps1|applescript|swift)$/.test(name));

// Errors StageDeck raises itself, in every native helper and the main process.
const patterns = [
  /throw\s+'([^'$]+)'/g,
  /throw\s+"([^"$]+)"/g,
  /(?:Error|InvalidOperationException|Win32Exception)\((?:[^,()'"]+,\s*)?['"]([^'"]+)['"]/g,
];
const serbian = /[čćžšđČĆŽŠĐ]|\b(nije|je|na|za|se|Proveri|Izaberi)\b/;

test('every Serbian error StageDeck raises has an English translation', () => {
  const missing = [];
  for (const file of [...files('src')]) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const pattern of patterns)
      for (const [, message] of source.matchAll(pattern))
        if (serbian.test(message) && !Object.keys(messages).some(key => message.includes(key)))
          missing.push(`${file}: ${message}`);
  }
  assert.deepEqual(missing, []);
});
