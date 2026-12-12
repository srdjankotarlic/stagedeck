// Checks with real desktop PowerPoint that PowerPoint's editor, which is
// transparent while StageDeck's show runs, is shown again in every way a show
// can end without StageDeck's own stop:
// 1. StageDeck stops a show while another presentation keeps PowerPoint open;
// 2. the same show is ended in PowerPoint (as with Esc);
// 3. StageDeck ends during a show: Windows ends its PowerPoint workers with
//    it, and the helper a worker started (powerpoint-guard.ps1) shows the
//    editor again;
// 4. StageDeck and everything it started are ended: StageDeck shows the editor
//    at its next start.
// StageDeck runs with a separate test library. Only this check's own
// presentations are opened or closed. It needs two screens like the real
// PowerPoint check: Slides on the external screen, Notes on the laptop.
//
//   node scripts/check-windows-crash.cjs [--exe "C:\Program Files\StageDeck\StageDeck.exe"] [--out <folder>]
//
// Close your own PowerPoint documents first: the check starts and quits Office.
const { _electron: electron } = require('@playwright/test');
const PptxGenJS = require('pptxgenjs');
const path = require('node:path');
const fs = require('node:fs');
const readline = require('node:readline');
const { execFileSync, spawn } = require('node:child_process');

const root = path.join(__dirname, '..');
const argument = (name, fallback) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const executable = argument('exe', '');
const out = path.resolve(argument('out', path.join(root, '.test-output/real-powerpoint', executable ? 'crash_installed' : 'crash')));
const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(check, timeout, interval = 100) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { const value = await check(); if (value) return value; await sleep(interval); }
  return null;
}
const officeRunning = () => execFileSync('tasklist', ['/FI', 'IMAGENAME eq POWERPNT.EXE']).toString().includes('POWERPNT');
const command = (script, env = {}) => execFileSync(powershell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], { encoding: 'utf8', env: { ...process.env, ...env } }).trim();
const list = script => command(script).split(/\r?\n/).filter(Boolean);
// Opens, ends the show of, or closes only this check's own presentations.
const OFFICE = `$ErrorActionPreference = 'Stop'
$folder = $env:CHECK_FOLDER
if ($env:CHECK_ACTION -eq 'open') { $p = New-Object -ComObject PowerPoint.Application; $p.Visible = -1; $null = $p.Presentations.Open($env:CHECK_FILE, 0, 0, -1); 'opened'; return }
try { $p = [Runtime.InteropServices.Marshal]::GetActiveObject('PowerPoint.Application') }
catch { if (Get-Process POWERPNT -ErrorAction SilentlyContinue) { $p = New-Object -ComObject PowerPoint.Application } else { 'none'; return } }
if ($env:CHECK_ACTION -eq 'exit') {
  foreach ($w in @($p.SlideShowWindows)) { if ($w.Presentation.FullName.StartsWith($folder, [StringComparison]::OrdinalIgnoreCase)) { $w.View.Exit(); 'exited'; return } }
  'no show'; return
}
foreach ($pr in @($p.Presentations)) { if ($pr.FullName.StartsWith($folder, [StringComparison]::OrdinalIgnoreCase)) { $pr.Saved = -1; $pr.Close() } }
if ($p.Presentations.Count -eq 0) { $p.Quit(); 'quit' } else { 'left ' + $p.Presentations.Count }`;

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: !!ok, detail });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' (' + detail + ')' : ''}`);
};

(async () => {
  if (process.platform !== 'win32') throw Error('This check needs Windows with desktop PowerPoint.');
  if (officeRunning()) throw Error('PowerPoint is running. Save and close your documents first.');
  fs.rmSync(out, { recursive: true, force: true });
  const folder = path.join(out, 'fixtures');
  fs.mkdirSync(folder, { recursive: true });
  const decks = {};
  for (const [name, colors] of [['Crash A', ['C00000', '00A000']], ['Other U', ['2050C0', 'C0C020']]]) {
    const deck = new PptxGenJS();
    deck.layout = 'LAYOUT_WIDE';
    deck.author = 'StageDeck test';
    for (const color of colors) deck.addSlide().background = { color };
    decks[name] = path.join(folder, `${name}.pptx`);
    await deck.writeFile({ fileName: decks[name] });
  }
  const office = (action, file = '') => command(OFFICE, { CHECK_ACTION: action, CHECK_FOLDER: folder, CHECK_FILE: file });
  const started = Date.now();
  // PowerPoint stays for minutes after Quit while an ended worker still holds
  // references to it. Only an instance that this check started and that shows
  // no window is stopped then.
  const quitOffice = async () => {
    const said = office('close');
    if (await until(() => !officeRunning(), 15000, 300)) return { quit: /quit/.test(said), own: true, said };
    const stopped = command(`Get-Process POWERPNT -ErrorAction SilentlyContinue | Where-Object { $_.StartTime -ge [DateTimeOffset]::FromUnixTimeMilliseconds(${started}).LocalDateTime -and -not $_.MainWindowTitle } | ForEach-Object { Stop-Process -Id $_.Id -Force; 'stopped ' + $_.Id }`);
    await until(() => !officeRunning(), 10000, 300);
    return { quit: !officeRunning(), own: false, said: `${said}; still running 15 s after Quit, ${stopped || 'not stopped'}` };
  };
  const guards = () => list("Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.ProcessId -ne $PID -and $_.CommandLine -like '*powerpoint-guard.ps1*' } | ForEach-Object { $_.ProcessId }");
  const workers = pid => list(`Get-CimInstance Win32_Process -Filter "ParentProcessId=${pid}" | ForEach-Object { "$($_.ProcessId) $($_.Name)" }`);

  // PowerPoint's editor windows, from the window log.
  const logger = spawn(powershell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'windows-window-log.ps1'), '-Interval', '20'], { stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
  let windows = [];
  readline.createInterface({ input: logger.stdout }).on('line', line => { try { windows = JSON.parse(line).w; } catch {} });
  const editors = () => windows.filter(w => String(w[2]).toLowerCase() === 'powerpnt' && w[3] === 'PPTFrameClass');
  const transparent = () => editors().some(w => w[9] & 8);
  const describe = () => editors().map(w => `${w[4] || 'PowerPoint'}: ${w[9] & 8 ? 'transparent' : 'shown'}`).join(', ') || 'no editor';
  const marker = () => fs.existsSync(path.join(out, 'data', 'office-concealed.json'));

  const launch = async () => {
    const app = await electron.launch({
      ...(executable ? { executablePath: executable } : { args: [root] }),
      env: { ...process.env, STAGEDECK_TEST_DATA: path.join(out, 'data'), STAGEDECK_TEST_PORT: '49365', STAGEDECK_TRACE: path.join(out, 'trace.log') }
    });
    const page = await app.firstWindow();
    const state = () => page.evaluate(() => window.stage.getState());
    const run = (name, payload = {}) => page.evaluate(([name, payload]) => window.stage.command(name, payload), [name, payload]);
    if (!await until(async () => (await state()).current, 30000)) throw Error('StageDeck did not start.');
    // Playwright starts StageDeck through cmd.exe; this is StageDeck's own process.
    return { app, pid: await app.evaluate(() => process.pid), state, run };
  };
  const idle = (stage, live) => until(async () => { const s = await stage.state(); return !s.busy && (live ? s.live?.kind === 'pptx' : !s.live); }, 30000, 50);
  const startShow = async (stage, index) => {
    const result = await stage.run('toggle', { index });
    if (!result?.ok || !await idle(stage, true)) throw Error('The show did not start: ' + JSON.stringify(result));
    await sleep(1200);
  };

  try {
    let stage = await launch();
    await stage.run('import', { paths: [decks['Crash A']] });
    await until(async () => !(await stage.state()).busy, 90000);
    await until(() => !officeRunning(), 20000, 300);
    const displays = await stage.app.evaluate(({ screen }) => screen.getAllDisplays().map(d => ({ id: d.id, internal: d.internal })));
    if (displays.length < 2) throw Error('Connect a second screen: Slides go on the external screen, Notes on the laptop.');
    await stage.run('display-roles', { roles: Object.fromEntries(displays.map(d => [d.id, d.internal ? 'notes' : 'slides'])) });
    const index = (await stage.state()).current.slots.findIndex(slot => slot?.name === 'Crash A');

    console.log('1. StageDeck stops the show while another presentation keeps PowerPoint open');
    office('open', decks['Other U']);
    await sleep(1500);
    await startShow(stage, index);
    check('the editor is transparent during the show', transparent(), describe());
    check('one helper waits beside the worker', guards().length === 1, guards().join(', '));
    await stage.run('toggle', { index });
    await idle(stage, false);
    await sleep(500);
    check('after the stop the editor is shown and PowerPoint stays open', !transparent() && officeRunning(), describe());
    check('StageDeck forgot the transparent editor', !marker());

    console.log('2. The show is ended in PowerPoint while another presentation keeps it open');
    await startShow(stage, index);
    check('the editor is transparent during the show', transparent(), describe());
    let time = Date.now();
    office('exit');
    const noticed = await idle(stage, false);
    check('StageDeck notices the end', noticed, `${Date.now() - time} ms`);
    await sleep(300);
    check('the editor is shown and PowerPoint stays open', !transparent() && officeRunning(), describe());
    const quitByUser = await quitOffice();
    check('PowerPoint quits on its own when the user quits it', quitByUser.quit && quitByUser.own, quitByUser.said);
    await sleep(2000);
    check('helpers do not pile up', guards().length <= 1, guards().join(', '));

    console.log('3. StageDeck ends during a show');
    const again = await stage.run('toggle', { index });
    check('the next start works after the user quit PowerPoint', again?.ok && await idle(stage, true), again?.error || '');
    await sleep(1200);
    check('the editor is transparent during the show', transparent(), describe());
    check('StageDeck remembers the transparent editor', marker());
    time = Date.now();
    process.kill(stage.pid);
    const shown = await until(() => !transparent(), 10000, 50);
    check('the editor is shown again', shown, `${Date.now() - time} ms; ${describe()}`);
    const gone = await until(() => !guards().length && !workers(stage.pid).some(w => /powershell/i.test(w)), 10000, 300);
    check('no worker or helper is left', gone, [...guards(), ...workers(stage.pid)].join(', '));
    for (const child of workers(stage.pid)) { try { process.kill(Number(child.split(' ')[0])); } catch {} }
    // The ended workers still hold PowerPoint for minutes, so it may have to be stopped.
    const afterEnd = await quitOffice();
    check('PowerPoint quits', afterEnd.quit, afterEnd.said);

    console.log('4. StageDeck and everything it started are ended during a show');
    stage = await launch();
    check('the next start forgets the editor that was already shown', await until(() => !marker(), 8000));
    await startShow(stage, index);
    check('the editor is transparent during the show', transparent(), describe());
    execFileSync('taskkill', ['/PID', String(stage.pid), '/T', '/F'], { stdio: 'ignore' });
    await sleep(2500);
    check('the editor stays transparent until StageDeck starts again', transparent(), describe());
    time = Date.now();
    stage = await launch();
    const revealed = await until(() => !transparent(), 15000, 50);
    check('StageDeck shows the editor at its next start', revealed, `${Date.now() - time} ms after the launch; ${describe()}`);
    check('StageDeck forgot the transparent editor', await until(() => !marker(), 5000));
    if ((await stage.state()).live) { await stage.run('stop'); await idle(stage, false); }
    const quit = officeRunning() ? (await quitOffice()).said : 'closed by StageDeck';
    check('PowerPoint quits', !officeRunning(), quit);
    await stage.app.close();
    await sleep(3000);
    check('no helper is left after StageDeck closes', !guards().length, guards().join(', '));
  } finally {
    logger.kill();
    if (officeRunning()) office('close');
  }
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2));
  const failed = results.filter(r => !r.ok);
  console.log(failed.length ? `FAIL ${failed.length} of ${results.length} checks` : `PASS ${results.length} checks: PowerPoint's editor is shown again after every way a show can end`);
  process.exit(failed.length ? 1 : 0);
})().catch(error => { console.error(error); process.exit(1); });
