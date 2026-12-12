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

// Windows ends StageDeck's PowerPoint workers together with StageDeck. A
// process that a worker starts with StartHidden is not ended with it, so it
// can show the transparent editor again (powerpoint-guard.ps1).
test('Windows keeps a process that the worker starts after StageDeck ends', { skip: process.platform !== 'win32', timeout: 60000 }, async () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const { spawn } = require('node:child_process');
  const display = path.join(__dirname, '../src/native/windows-display.ps1');
  const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'stagedeck-guard-'));
  const done = path.join(folder, 'outlived.txt');
  const worker = `. '${display.replace(/'/g, "''")}'
$child = [PptDisplay]::StartHidden('"' + (Join-Path $PSHOME 'powershell.exe') + '" -NoProfile -Command "Wait-Process -Id ' + $PID + '; Set-Content -LiteralPath ''${done.replace(/'/g, "''''")}'' -Value outlived"')
[Console]::WriteLine("$PID $child")
[Console]::ReadLine() | Out-Null`;
  // A stand-in for StageDeck: it starts the worker as StageDeck does, and is then ended.
  const stageDeck = "const c=require('child_process').spawn(process.argv[1],['-NoProfile','-STA','-ExecutionPolicy','Bypass','-Command',process.argv[2]],{windowsHide:true,stdio:['pipe','pipe','inherit']});c.stdout.on('data',d=>process.stdout.write(d));";
  const parent = spawn(process.execPath, ['-e', stageDeck, powershell, worker], { stdio: ['ignore', 'pipe', 'inherit'] });
  const [workerId, childId] = await new Promise(resolve => parent.stdout.once('data', data => resolve(String(data).trim().split(' ').map(Number))));
  assert.ok(childId > 0, 'the worker started a process');
  parent.kill();
  const alive = id => { try { process.kill(id, 0); return true; } catch { return false; } };
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline && !fs.existsSync(done)) await new Promise(resolve => setTimeout(resolve, 100));
  assert.equal(fs.existsSync(done) && fs.readFileSync(done, 'utf8').trim(), 'outlived', 'the started process saw the worker end');
  assert.equal(alive(workerId), false, 'the worker ended with StageDeck');
  fs.rmSync(folder, { recursive: true, force: true });
});
