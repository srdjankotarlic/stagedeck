const { execFile, spawn } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');
const nativeDirectory = path.join(__dirname, 'native').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
// A standby worker starts this long after a show begins, at low priority, so it
// never competes with PowerPoint drawing the first slides.
const STANDBY_DELAY = 2000;
class PowerPoint {
  constructor() { this.pending = new Map(); this.counter = 0; this.queue = Promise.resolve(); }
  diagnostics() { return this.lastFailure||null; }
  warmup() { if (process.platform === 'win32' && !this.child) this.startWindows(); }
  // Windows: the worker that controlled Office has to exit once Office closes.
  // A second worker, started while the show runs, then takes over at once, so
  // the stop does not wait for PowerShell to start again.
  standby() { if (process.platform === 'win32' && !this.spare) this.spare = this.spawnWindows(true); }
  execute(operation, file = '', output = '', options = {}) {
    const next = this.queue.then(async () => {
      if (operation === 'start' && process.platform === 'darwin') {
        const prepared = await this.run('prepare', file, output, options);
        if (options.window) options = { ...options, place: options.window };
        else if (options.multipleDisplays !== false && options.control && options.audienceIndex) await this.run('configure', file, output, {...options, wasSaved:prepared.wasSaved});
      }
      const result = await this.run(operation, file, output, options);
      if (process.platform === 'win32' && operation === 'start') {
        clearTimeout(this.standbyTimer);
        this.standbyTimer = setTimeout(() => this.standby(), STANDBY_DELAY);
      }
      if (process.platform === 'win32' && result.officeClosed) {
        // Office 2010 may retain its editor until the automation worker exits.
        await this.retireWindows();
        if (result.closingHandles?.length) await this.run('confirm-close', file, '', {handles:result.closingHandles});
      } else if (process.platform === 'win32' && result.officeLeftOpen) {
        // PowerPoint stays open for the user's own presentations. It can quit
        // when the user closes it only once the worker has exited.
        await this.retireWindows();
      }
      return result;
    });
    this.queue = next.catch(() => {});
    return next;
  }
  run(operation, file, output, options) {
    const trace = this.trace || (() => {});
    trace('ppt:' + operation + ':begin');
    return this.runNative(operation, file, output, options).then(result => { trace('ppt:' + operation + ':end'); return result; }, error => { trace('ppt:' + operation + ':failed', error.message); throw error; });
  }
  runNative(operation, file, output, options) {
    if (process.platform === 'darwin') return new Promise((resolve, reject) => {
      const args = [path.join(nativeDirectory, 'powerpoint.applescript'), operation, file, options.showPresenter === false ? 'false' : 'true', options.multipleDisplays === false ? 'single' : 'multiple', ...(options.window ? ['window'] : [])];
      if (operation === 'start') {
        const launchMode = options.multipleDisplays === false && options.showPresenter ? 'single-presenter' : 'default';
        args.splice(0, args.length, path.join(nativeDirectory, 'launch.applescript'), path.basename(file), options.showPresenter === false ? 'false' : 'true', launchMode);
        if (options.place) args.splice(0, args.length, path.join(nativeDirectory, 'window-show.applescript'), path.basename(file), ...options.place.map(String));
      }
      if (operation === 'layout') args.splice(0, args.length, path.join(nativeDirectory, 'layout.applescript'), path.basename(file, path.extname(file)));
      if (operation === 'place-sources') args.splice(0,args.length,path.join(nativeDirectory,'place-sources.applescript'),path.basename(file,path.extname(file)),...options.positions.map(String));
      if (operation === 'route-roles') args.splice(0,args.length,path.join(nativeDirectory,'route-roles.applescript'),path.basename(file,path.extname(file)),options.hideSlides ? 'true':'false',options.hideNotes ? 'true':'false');
      if (operation === 'configure') args.splice(0, args.length, path.join(nativeDirectory, 'configure.applescript'), path.basename(file, path.extname(file)), String(options.control.x), String(options.control.y), String(options.audienceIndex), options.wasSaved ? 'true' : 'false');
      execFile('/usr/bin/osascript', args, { timeout: ['start','prepare','thumbnail'].includes(operation) ? 60000 : operation === 'configure' ? 20000 : 10000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
        if (error) {
          if(error.killed||error.code==='ETIMEDOUT')return reject(Error('PowerPoint nije završio učitavanje na vreme. Proveri otvorene dijaloge u PowerPointu, pa ponovi GO.'));
          const permission = /1743|not authorized|not permitted/i.test(stderr);
          const accessibility = /1002|10004|assistive|keystroke|accessibility/i.test(stderr);
          return reject(Error(accessibility ? 'Dozvoli StageDeck u System Settings → Privacy & Security → Accessibility da pokrene PowerPoint Presenter View.' : permission ? 'Dozvoli da StageDeck kontroliše PowerPoint i System Events u System Settings → Privacy & Security → Automation.' : (stderr.trim() || error.message)));
        }
        try { resolve(JSON.parse(stdout)); } catch { reject(Error('Neočekivan odgovor PowerPointa.')); }
      });
    });
    if (process.platform !== 'win32') return Promise.reject(Error('PowerPoint integracija podržava Windows i macOS.'));
    if (!this.child) this.startWindows();
    return new Promise((resolve, reject) => {
      const id = ++this.counter;
      const timer = setTimeout(() => {
        this.pending.delete(id); this.child?.kill(); this.child = null;
        const message='PowerPoint nije odgovorio na vreme ('+operation+').';this.lastFailure={operation,stage:'timeout',message};reject(Error(message));
      }, ['start','thumbnail'].includes(operation) ? 60000 : 12000);
      this.pending.set(id, { resolve, reject, timer, operation });
      this.child.stdin.write(JSON.stringify({ id, operation, path: file, output, options }) + '\n');
    });
  }
  async retireWindows() {
    const child=this.child;if(!child)return;
    this.child=null;
    if(child.exitCode!==null)return;
    await new Promise(resolve=>{
      const timer=setTimeout(()=>{child.kill();resolve();},2000);
      child.once('exit',()=>{clearTimeout(timer);resolve();});
      child.stdin.end();
    });
  }
  spawnWindows(standby = false) {
    const powershell = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const child = spawn(powershell, ['-NoLogo', '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', path.join(nativeDirectory, 'powerpoint.ps1')], { windowsHide: true, stdio: ['pipe','pipe','pipe'] });
    child.stderrText = '';
    child.stderr.on('data', chunk => { child.stderrText = (child.stderrText + chunk).slice(-2000); });
    // The worker reports once PowerShell has loaded its Win32 and Office helpers.
    child.ready = new Promise(resolve => {
      child.once('error', () => resolve(false));
      child.once('exit', () => resolve(false));
      readline.createInterface({ input: child.stdout }).on('line', line => {
        if (line.trim() === '{"ready":true}') resolve(true);
        else child.onLine?.(line);
      });
    });
    if (standby) {
      try { os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* Not essential. */ }
      const gone = () => { if (this.spare === child) this.spare = null; };
      child.once('error', gone); child.once('exit', gone);
    }
    return child;
  }
  startWindows() {
    let child = this.spare;
    this.spare = null;
    if (!child || child.exitCode !== null || child.signalCode !== null) child = this.spawnWindows();
    else try { os.setPriority(child.pid, os.constants.priority.PRIORITY_NORMAL); } catch { /* Not essential. */ }
    this.child = child;
    child.onLine = line => {
      if (this.child !== child) return;
      try {
        const message = JSON.parse(line), p = this.pending.get(message.id);
        if (!p) return;
        clearTimeout(p.timer); this.pending.delete(message.id);
        if(message.error){this.lastFailure={operation:p.operation,...message.diagnostics,message:message.error};p.reject(Error(message.error));}
        else p.resolve(message.result);
      } catch { /* PowerShell startup messages are not protocol replies. */ }
    };
    const failed = error => {
      if (this.child !== child) return;
      const stderr = child.stderrText;
      const message=error?.message||('PowerPoint Windows veza je prekinuta.'+(stderr?' '+stderr.trim().slice(-1000):''));
      this.lastFailure={stage:'windows-worker',message};
      for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(Error(message)); }
      this.pending.clear(); this.child = null;
    };
    child.on('error', failed); child.on('exit', () => failed());
    child.stdin.on('error', failed);
  }
  dispose() { clearTimeout(this.standbyTimer); this.child?.kill(); this.spare?.kill(); this.spare = null; }
}
module.exports = { PowerPoint };
