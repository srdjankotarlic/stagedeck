const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
// PowerPoint's editor is made transparent while StageDeck's show runs and is
// restored afterwards; the same calls are checked here on a test window.
test('Windows makes a window transparent and restores it exactly once', { skip: process.platform !== 'win32', timeout: 60000 }, () => {
  const display = path.join(__dirname, '../src/native/windows-display.ps1');
  const script = `. '${display.replace(/'/g, "''")}'
Add-Type -AssemblyName System.Windows.Forms
$form = New-Object System.Windows.Forms.Form
$form.ShowInTaskbar = $false; $form.StartPosition = 'Manual'
$form.Location = New-Object System.Drawing.Point(-3000, -3000); $form.Size = New-Object System.Drawing.Size(200, 120)
$form.Show(); [System.Windows.Forms.Application]::DoEvents()
$h = $form.Handle.ToInt64()
@([PptDisplay]::Conceal(0), [PptDisplay]::Conceal($h), [PptDisplay]::Conceal($h), [PptDisplay]::Reveal($h), [PptDisplay]::Reveal($h), [PptDisplay]::Visible($h)) -join ' '
$form.Close()`;
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const out = execFileSync(powershell, ['-NoLogo', '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-Command', script], { encoding: 'utf8' }).trim().split(/\r?\n/).at(-1);
  assert.equal(out, 'False True True True False True', 'no window, conceal, conceal again, reveal, reveal again, still shown');
});
