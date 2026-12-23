const { app, BrowserWindow, ipcMain, dialog, shell, screen, nativeImage, Menu, nativeTheme, systemPreferences, globalShortcut, clipboard, powerMonitor, powerSaveBlocker } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const http = require('node:http');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const runFile = promisify(execFile);
const { WebSocketServer, WebSocket } = require('ws');
const { makeEvent, deleteEvent, loadLibrary, saveLibrary, collectFiles, allocateFiles, countPresentations, samePath } = require('./library.cjs');
// The Windows transition test runs StageDeck with simulated Office windows
// (scripts/fake-powerpoint.cjs). A packaged app always drives real PowerPoint.
const { PowerPoint } = !app.isPackaged && process.env.STAGEDECK_FAKE_POWERPOINT === '1' ? require('../scripts/fake-powerpoint.cjs') : require('./powerpoint.cjs');
const { planDisplays } = require('./displays.cjs');
const { rolePlan,validateRoles } = require('./role-plan.cjs');
const { placeSource } = require('./source-placement.cjs');
const { MirrorOutputs } = require('./mirror-outputs.cjs');
const { OutputCovers, removeWindow } = require('./output-covers.cjs');
const { ProMode } = require('./pro/engine.cjs');
const { openDeck, checkDeck, slideRatio } = require('./pro/deck-file.cjs');
const { officeWindows, watchOffice, officeGone } = require('./office-windows.cjs');
// How long a replaced output stays behind a newly shown one, so the new one is
// surely on screen before the old one is removed.
const SETTLE_MS = 120;
// Longest wait for a closed show's PowerPoint windows to fade out on macOS.
const OFFICE_FADE_TIMEOUT = 2000;
// Windows animates a closing window for a moment after it is gone; Office's
// windows stay behind the covers that much longer.
const WINDOWS_CLOSE_MARGIN = 300;
// Windows: how often a running PowerPoint show is checked for an end that
// StageDeck did not start, and on its last slide for a press past the end.
const WINDOWS_WATCH_MS = 100, WINDOWS_WATCH_LAST_MS = 40;
const { languageOf, text, localMessage, localResult, outputLabels } = require('./i18n.cjs');
const language = () => languageOf(library.language);
const t = (key, values) => text(language(), key, values);
const presentMessage = value => localMessage(language(), value);
const metadata = require('../package.json');
const preview = metadata.stagedeckPreview === true;
const free = metadata.stagedeckFree === true || (!app.isPackaged && process.argv.includes('--free'));
const edition = require('./edition.cjs').edition(free, preview);
const appName = edition.name;
app.setName(appName);
app.setPath('userData', process.env.STAGEDECK_TEST_DATA || path.join(app.getPath('appData'), appName));
if (!app.requestSingleInstanceLock()) app.quit();
let checkTrial = () => 0, closingTrial = false;
function trialExpired() {
  if (!free || checkTrial()) return false;
  if (!closingTrial && !live && !busy) {
    closingTrial = true;
    dialog.showMessageBox({
      type:'info', title:appName, message:'30-day trial unavailable',
      detail:'The trial has ended or the clock could not be verified. Your files are unchanged. Already bought Pro? Use your original receipt.',
      buttons:['Close','Get Pro'], cancelId:0
    }).then(({response}) => response === 1 && shell.openExternal('https://srdjankotarlic.itch.io/stagedeck/purchase')).finally(() => app.quit());
  }
  return true;
}
let mainWindow, library, libraryFile, server, wss, watching = false, mirrors, covers, pro;
// Pro mode replaces where a show goes; everything else runs the same way.
const proOn = () => !!pro?.enabled;
const outputs = () => proOn() ? pro : mirrors;
const pdfWindows = new Set();
const pendingPdfFrames = new Map();
const identificationWindows=new Set();
// A Next/Previous press that arrives after the new output is visible, while the
// start is still being verified, runs as soon as the start completes.
let queuedDirection=null,outputVisible=false;
let live = null, busy = false, polling = false, loading = null, lastError = '', pptError = '', lastWatch = 0;
const errors = new Map(), ppt = new PowerPoint(), devices = new Map();
let keyImages = [], moveTimer, proRaised = false;
let managedPresentation = null, projectionPlan = null, screenChangePending=false;
// PowerPoint's windows from before the current show began: the user's own documents.
let officeBefore = new Set();
const bridgePort = Number(process.env.STAGEDECK_TEST_PORT || edition.bridgePort);
// Optional timing log for transition measurements; off unless STAGEDECK_TRACE names a file.
const trace = process.env.STAGEDECK_TRACE ? (name, detail = '') => { try { fs.appendFileSync(process.env.STAGEDECK_TRACE, `${Date.now()} ${name} ${detail}\n`); } catch {} } : () => {};
const event = () => library.events.find(e => e.id === library.currentEvent) || library.events[0];
const resources = () => app.isPackaged ? process.resourcesPath : path.join(__dirname, '..');
const persist = () => saveLibrary(libraryFile, library);
const allSlots = () => library.events.flatMap(e => e.slots.filter(Boolean));
const findSlot = id => allSlots().find(s => s.id === id);
function appControlId() {
  return mainWindow&&!mainWindow.isDestroyed()?screen.getDisplayMatching(mainWindow.getBounds()).id:screen.getPrimaryDisplay().id;
}
function outputPlan(){if(proOn())return {...pro.activePlan(),missing:[]};return rolePlan(screen.getAllDisplays(),appControlId(),projectionPlan?.assignments?{...library,displayRoles:projectionPlan.assignments,displayLabels:projectionPlan.labels}:library);}
function displayPlan() {
  const plan=outputPlan(),displays=screen.getAllDisplays();
  const notes=plan.shared?null:displays.find(d=>d.id===projectionPlan?.notesId)||plan.notesRoot;
  const slides=displays.find(d=>d.id===projectionPlan?.slidesId)||plan.slidesRoot;
  return {control:notes||plan.control,audience:slides||notes||plan.control,separate:!!notes&&!!slides,audienceIndex:displays.indexOf(slides||notes||plan.control)+1};
}
function routingOptions() {
  const plan = displayPlan();
  const rect = display => {
    if (process.platform !== 'win32') return display.bounds;
    const {x, y, width, height} = display.bounds;
    // Resolve the real monitor from a point strictly inside it. Windows then
    // supplies the entire native rectangle, including mixed-DPI origins.
    return {
      ...screen.dipToScreenRect(null, display.bounds),
      monitorPoint: screen.dipToScreenPoint({x: x + Math.floor(width / 2), y: y + Math.floor(height / 2)})
    };
  };
  const roles = outputPlan();
  const audience = rect(plan.audience);
  const control = process.platform === 'win32' && !roles.notes.length ? audience : rect(plan.control);
  return {
    control, audience, audienceIndex: plan.audienceIndex, separate: plan.separate,
    showPresenter: roles.notes.length > 0, hideSlides: roles.slides.length === 0,
    nativeOutput: !proOn() && process.platform === 'win32' && roles.slides.length === 1 && roles.notes.length <= 1
  };
}
const displayRecovery = () => path.join(app.getPath('userData'), 'displays-recovery.json');
async function macDisplays(operation, controlId) {
  if (process.platform !== 'darwin') return null;
  const helper = path.join(__dirname, 'native/display-helper').replace(/app\.asar([\\/])/, 'app.asar.unpacked$1');
  const {stdout} = await runFile(helper, [operation, displayRecovery(), ...(controlId ? [String(controlId)] : [])], {timeout:10000});
  return JSON.parse(stdout);
}
// Mac: when nobody needs Presenter View, PowerPoint runs the deck in a window of
// its own, behind the outputs. Videos and animations then never pause.
let windowShow = null, titleBar = 0;
const steadyShow = () => process.platform === 'darwin' && (proOn() ? !!pro.activePlan().steady : !outputPlan().notes.length);
async function windowPlacement(file) {
  const ratio = slideRatio(file);
  if (!titleBar) titleBar = (await macDisplays('title-bar')).height || 28;
  const host = outputPlan().slides[0];
  // The slide gets the pixels the outputs use, as far as the monitor has room for
  // the title bar. The window's rounded corners stay outside of it. It is on an
  // output monitor, where only StageDeck's own window is ever in front of it:
  // macOS slows down the video of a window that other apps cover.
  const { x, y, width, height } = host.bounds, tall = Math.min(1080, 1920 / ratio) / (host.scaleFactor || 1);
  const place = { x, y, width: Math.min(width, Math.ceil(tall * ratio) + 64), height: Math.min(height, Math.ceil(tall) + titleBar) };
  windowShow = [ratio, titleBar]; trace('ppt:window', JSON.stringify(place));
  return [place.x, place.y, place.width, place.height, host.bounds.x + 20, host.bounds.y + 60];
}
// With one screen, a Pro output opens on the operator's own screen. It opens
// behind a picture of that screen, so nothing turns black before the first slide.
async function coverOwnScreen(){const own=proOn()?pro.openingOnControls():[];if(own.length)await covers.cover(own,{remember:true,pictureOnly:true});}
async function prepareProjection(file){
 windowShow=null;
 await coverOwnScreen();
 if(proOn())await pro.prepare('pptx');
 const roles=outputPlan();
 if(roles.missing.length)throw Error('Dodeljeni ekran nije priključen. Proveri Ekrane pre pokretanja; prikaz neće biti preusmeren na drugi monitor.');
 if(!roles.hasOutput)throw Error('U Ekranima izaberi bar jedan Notes ili Slajdovi izlaz.');
 if(!mirrors.permission())throw Error('Za izabrani raspored PowerPoint prikaza dozvoli StageDeck u macOS Screen & System Audio Recording, pa ponovo pokreni aplikaciju.');
 projectionPlan={labels:Object.fromEntries(screen.getAllDisplays().map(d=>[d.id,d.label])),assignments:{...roles.assignments},appControlId:roles.control.id,notesId:roles.notesRoot?.id,slidesId:roles.slidesRoot?.id};
 await covers.cover(outputDisplays('pptx'),{remember:true});
 const options=routingOptions();
 if(process.platform==='darwin'){
   options.multipleDisplays = screen.getAllDisplays().length > 1;
   options.showPresenter = options.multipleDisplays || roles.notes.length > 0;
   if (steadyShow()) { options.window = await windowPlacement(file); options.showPresenter = false; }
 }
 return options;
}
async function coverNativeSources(file){
  const plan=outputPlan(),hosts=[...plan.notes,...plan.slides],unused=screen.getAllDisplays().filter(d=>!hosts.some(h=>h.id===d.id));
  // Every monitor carries a StageDeck output, so no native window can be seen.
  if(!unused.length)return;
  const {intersection}=require('./source-placement.cjs');
  for(let attempt=0;attempt<3;attempt++){
    const layout=await ppt.execute('layout',file);
    const notes=layout.windows.find(w=>w.role==='notes'),slides=layout.windows.find(w=>w.role==='slides');
    let np={x:-30000,y:-30000};
    if(notes&&plan.notes.length)try{np=placeSource(notes,plan.notes,unused);}catch(error){
      // Presenter View does not fit behind a shared output: the speaker gets large text instead.
      if(!plan.shared)throw error;pro.dropNotes();
    }
    const sp=slides&&plan.slides.length?placeSource(slides,plan.slides,unused):{x:-30000,y:-30000};
    const host=hosts[0].bounds;
    await ppt.execute('place-sources',file,'',{positions:[np.x,np.y,sp.x,sp.y,host.x+20,host.y+20,Math.min(1300,host.width-40),Math.min(800,host.height-40)]});
    // PowerPoint may perform a second asynchronous window layout after launch.
    await new Promise(resolve=>setTimeout(resolve,200));
    const actual=await ppt.execute('layout',file);
    if(!actual.windows.some(w=>unused.some(d=>intersection(w,d.bounds)>0)))return;
  }
  throw Error('PowerPoint je pomerio prozor na kontrolni ekran. Izlaz je zaustavljen da ne bi pokazao pogrešan sadržaj.');
}
// PowerPoint has closed the show but is still fading its windows out on the
// output monitors; the covers stay in front of them until they are gone.
function coverClosingOffice(watch,displays,file){
  if(process.platform==='win32'){covers.after(new Promise(resolve=>setTimeout(resolve,WINDOWS_CLOSE_MARGIN)));return;}
  const ids=displays.map(d=>d.id);
  covers.after(officeGone(watch,{before:officeBefore,file,timeout:OFFICE_FADE_TIMEOUT,
    outputs:()=>screen.getAllDisplays().filter(d=>ids.includes(d.id)).map(d=>d.bounds)}).then(result=>trace('office:faded',result)));
}
async function restoreProjection(){
 if(process.platform==='darwin'&&fs.existsSync(displayRecovery()))await macDisplays('restore');
 projectionPlan=null;
 if(proOn())await pro.release();
}
function state() {
  return {
    name: appName, free, trialEnd: free ? checkTrial() : null, presentationLimit: edition.limit, version: app.getVersion(), platform: process.platform, theme: library.theme || 'dark', language: language(),
    routing: { controlId: appControlId(), notesIds:outputPlan().notes.map(d=>d.id), slidesIds:outputPlan().slides.map(d=>d.id), audienceId:displayPlan().audience.id, separate:displayPlan().separate, roles:outputPlan().assignments, missing:outputPlan().missing, custom:!!library.displayRoles, mirrors:mirrors?.snapshot()||[], nativeOutputs:projectionPlan?.nativeOutputs||[], captureAllowed:process.platform!=='darwin'||systemPreferences.getMediaAccessStatus('screen')==='granted' },
    firstRun: !library.setupSeen, clicker: library.clicker !== false,
    events: library.events.map(e => ({ id: e.id, name: e.name })),
    current: { ...event(), slots: event().slots.map(s => s ? { ...s, missing: !fs.existsSync(s.path), error: presentMessage(errors.get(s.id) || '') } : null) },
    live, busy, loading, lastError: presentMessage(lastError), pptError: presentMessage(pptError),
    devices: [...devices.values()],
    displays: screen.getAllDisplays().map((d,i) => ({ id: d.id, label: d.label || t('Ekran {number}',{number:i+1}), width: d.size.width, height: d.size.height, bounds: d.bounds, internal: d.internal, primary: d.id === screen.getPrimaryDisplay().id })),
    displayId: library.displayId,
    bridge: { connected: devices.size > 0, port: bridgePort }
  };
}
// Device links and speaker data go only to StageDeck's own window.
const operatorState = (snapshot = state()) => ({ ...snapshot, pro: pro?.state() || { enabled: false } });
// The system must not dim the screens during a show. Pro mode has its own guard.
let awake;
function keepAwake() {
  const wanted = !!live && !proOn();
  if (wanted && awake === undefined) awake = powerSaveBlocker.start('prevent-display-sleep');
  if (!wanted && awake !== undefined) { powerSaveBlocker.stop(awake); awake = undefined; }
}
// Mac: a presentation remote sends Page Up and Page Down to the app in front,
// which need not be StageDeck or PowerPoint. During a show they always turn slides.
let clickerKeys = false;
function listenToClicker() {
  const wanted = process.platform === 'darwin' && !!live && library.clicker !== false && !app.isQuitting;
  if (wanted === clickerKeys) return;
  clickerKeys = wanted;
  for (const [key, direction] of [['PageDown', 'next'], ['PageUp', 'previous']])
    if (wanted) trace('clicker:' + key, String(globalShortcut.register(key, () => command(direction)))); else globalShortcut.unregister(key);
}
function publish() {
  keepAwake(); listenToClicker();
  pro?.update();
  const snapshot = state();
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('state', operatorState(snapshot));
  if (wss) for (const client of wss.clients) if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'state', state: snapshot }));
}
function fail(error, slot) {
  lastError = error.message || String(error);
  if (slot) errors.set(slot.id, lastError);
  publish();
  return { ok: false, error: lastError };
}
const showNeedsOffice = () => process.platform === 'darwin' && !windowShow && (live?.kind === 'pptx' || (busy && !!loading));
// Puts PowerPoint back in front, so a paused video goes on; StageDeck stays visible.
async function resumeOffice() {
  if (!showNeedsOffice() || busy) return;
  trace('show:resume');
  await ppt.execute('resume');
  if (mainWindow?.isVisible() && !mainWindow.isMinimized()) mainWindow.moveTop();
  await pollPpt();
}
function createMainWindow() {
  // On a Mac the controls take clicks and typing without coming in front of
  // PowerPoint, which would pause the show's videos and animations.
  mainWindow = new BrowserWindow({ ...(process.platform === 'darwin' ? { type: 'panel' } : {}), width: 1430, height: 940, minWidth: 1060, minHeight: 760, title: appName, backgroundColor: library.theme === 'dark' ? '#171b23' : '#f4f5f7', titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 19 }, show: false, icon: path.join(__dirname, '../assets/icon.png'), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  mainWindow.on('move', () => { publish(); if (proOn()) { clearTimeout(moveTimer); moveTimer = setTimeout(() => pro.sync(), 300); } });
  mainWindow.loadFile(path.join(__dirname, '../ui/index.html'));
  mainWindow.once('ready-to-show', () => mainWindow.show());
  if (process.platform === 'darwin') mainWindow.on('focus', () => { if (!showNeedsOffice()) app.focus({ steal: true }); });
  mainWindow.on('close', e => { if (live && !app.isQuitting) { e.preventDefault(); mainWindow.hide(); } });
  // Pro outputs must not keep running without the operator's window.
  mainWindow.on('closed', () => { if (process.platform !== 'darwin' && proOn() && !app.isQuitting) app.quit(); });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) e.preventDefault(); });
}
async function thumbnail(slot) {
  try {
    if (slot.kind === 'pdf') return;
    if (['pptx','pptm','ppsx'].includes(slot.kind)) {
      // Only the needed parts are read: this also runs while a show is on screen.
      const deck = openDeck(slot.path);
      try {
        slot.slides = deck.names.filter(name => /^ppt\/slides\/slide\d+\.xml$/.test(name)).length;
        const picture = deck.names.find(name => /^docProps\/thumbnail\.(jpeg|jpg|png)$/i.test(name)), img = picture && nativeImage.createFromBuffer(deck.data(picture));
        if (img && !img.isEmpty()) slot.thumbnail = img.resize({ width: 480 }).toDataURL();
      } finally { deck.close(); }
    }
    if (!slot.thumbnail && process.platform === 'darwin') {
      const image = await nativeImage.createThumbnailFromPath(slot.path, { width: 480, height: 270 });
      if (!image.isEmpty()) slot.thumbnail = image.toDataURL();
    }
    if (!slot.thumbnail && process.platform === 'win32') {
      const output = path.join(app.getPath('userData'), `preview-${slot.id}.png`);
      try {
        const result = await ppt.execute('thumbnail', slot.path, output);
        slot.thumbnail = nativeImage.createFromPath(output).resize({ width: 480 }).toDataURL();
        if (result.total) slot.slides = result.total;
      } finally { fs.rmSync(output, { force: true }); }
    }
  } catch { /* A file without an embedded preview still remains playable. */ }
}
async function addFiles(paths, index) {
  if (trialExpired()) throw Error('Trial ended');
  const collected = collectFiles(paths);
  if (!collected.length) throw Error('Izaberi PowerPoint (.pptx, .ppt, .ppsx, .pptm) ili PDF fajlove.');
  const { added, skipped } = allocateFiles(event(), collected, index, edition.limit);
  persist(); publish();
  for (const slot of added) { await thumbnail(slot); persist(); publish(); }
  return { ok: true, count: added.length, skipped };
}
function closePdfOutputs() {
  const windows = [...pdfWindows];
  pdfWindows.clear();
  return Promise.all(windows.map(removeWindow));
}
// Keeps the PDF pages on screen, no longer live, until the next output is visible.
function detachPdfOutputs() {
  const windows = [...pdfWindows];
  pdfWindows.clear();
  return windows.filter(win => !win.isDestroyed()).map(win => ({displayId: win.stageDisplayId, window: win}));
}
// Monitors that carry a live output, or PowerPoint's own windows, for this kind of show.
function outputDisplays(kind) {
  // Pro outputs stay open in front of PowerPoint, so no cover is needed.
  if (proOn()) return [];
  const plan = outputPlan();
  return kind === 'pdf' ? plan.slides : [...plan.notes, ...plan.slides];
}

async function openPdfOutput(display, slot) {
  // On macOS a native full-screen window opens its own Space with a slide
  // animation; the simple full-screen output appears and closes at once.
  const mac = process.platform === 'darwin';
  const win = new BrowserWindow({
    ...display.bounds, fullscreen: !mac, show: false, backgroundColor: '#000000',
    autoHideMenuBar: true, title: slot.name, ...(mac ? {frame: false, hasShadow: false} : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true,
      nodeIntegration: false, sandbox: true
    }
  });
  if (mac) {
    win.setVisibleOnAllWorkspaces(true, {visibleOnFullScreen: true, skipTransformProcessType: true});
    win.setSimpleFullScreen(true);
    win.setAlwaysOnTop(true, 'screen-saver');
  }
  win.stageDisplayId = display.id;
  return loadPdfWindow(win, slot, path.join(__dirname, '../ui/pdf.html'));
}
// Pro mode draws a PDF once, out of sight, and sends the picture to every destination.
function openProPdf(slot) { pro.beginPdf(); return loadPdfWindow(pro.hiddenWindow(), slot, path.join(__dirname, '../ui/pro/pdf-source.html')); }
async function loadPdfWindow(win, slot, page) {
  pdfWindows.add(win);
  const sender = win.webContents;
  const ready = new Promise((resolve, reject) => {
    pendingPdfFrames.set(sender, { resolve, reject });
  });
  const timeout = setTimeout(() => {
    pendingPdfFrames.get(sender)?.reject(Error('PDF nije poslao sliku na vreme.'));
  }, 20000);
  win.on('closed', () => {
    pendingPdfFrames.get(sender)?.reject(Error('PDF prozor je zatvoren pre prikaza.'));
    if (pdfWindows.delete(win) && live?.id === slot.id) command('stop');
  });
  try {
    const [, firstPage] = await Promise.all([
      win.loadFile(page, {query: {id: slot.id, language: language(), ...(process.platform === 'win32' ? {platform: 'win32'} : {})}}),
      ready
    ]);
    return firstPage;
  } finally {
    clearTimeout(timeout);
    pendingPdfFrames.delete(sender);
  }
}

// Ends the live output. When another presentation follows, its last frame stays
// frozen on screen until the next one is visible; otherwise each output cuts
// straight to the desktop picture taken before the show while Office closes.
async function stopLive({switching=false,nextKind=''}={}) {
  const current=live||(managedPresentation?{kind:'pptx',path:managedPresentation}:null);
  trace('stop:begin',current?.kind||'');
  if(current?.kind==='pdf'){
    if(switching&&!proOn())covers.hold(detachPdfOutputs());else await closePdfOutputs();
  }else if(current){
    // A Pro output on the operator's own screen goes away after the show: PowerPoint must not be seen there while it closes.
    const displays=proOn()&&!switching?pro.ownScreen():outputDisplays('pptx');
    if(switching){
      covers.hold(outputs()?.freeze()||[]);
      // PowerPoint draws a native Windows output itself: keep a still of it.
      if(projectionPlan?.nativeOutputs?.length){
        const showing=displays.filter(d=>!covers.covered(d.id));
        await covers.cover(showing,{images:await covers.capture(showing)});
      }
    }
    await covers.cover(displays);
    trace('stop:covered');
    await outputs()?.stop();
    const watch=watchOffice();
    // Office stays open only when the next deck opens in it right away.
    try{await ppt.execute('stop',current.path,'',{keepOffice:switching&&nextKind!=='pdf'});}catch(error){watch?.stop();throw error;}
    officeRevealed();
    coverClosingOffice(watch,displays,current.path);
  }
  await closePdfOutputs();
  trace('stop:office-closed');
  managedPresentation=null;
  if(switching&&proOn())projectionPlan=null;else await restoreProjection();
  live=null;
  if(!switching)await covers?.end();
  trace('stop:done');
  mainWindow?.setAlwaysOnTop(false);mainWindow?.show();mainWindow?.focus();publish();
}
// Windows: PowerPoint's editor is transparent while StageDeck's show runs. The
// marker lets the next StageDeck start show it again after a crash.
const concealedOffice = () => path.join(app.getPath('userData'), 'office-concealed.json');
function officeRevealed() { if (process.platform === 'win32') fs.rmSync(concealedOffice(), {force: true}); }
let watchingShow = false;
// Windows: a show that ends outside StageDeck (Esc, a press past the end or
// PowerPoint closed by hand) is found within a tenth of a second instead of at
// the next status check, which confirms it and closes Office. The worker also
// takes a press past the last slide straight back to that slide.
async function watchShow() {
  let delay = WINDOWS_WATCH_MS;
  if (!watchingShow && !busy && !polling && managedPresentation && live?.kind === 'pptx') {
    watchingShow = true;
    let ended = false;
    try {
      const current = managedPresentation;
      const result = await ppt.execute('watch', current);
      ended = result.showing === false && current === managedPresentation && !busy;
      if (result.returned) trace('show:back-from-end');
      if (result.last) delay = WINDOWS_WATCH_LAST_MS;
    } catch { /* The status check reports PowerPoint errors. */ }
    finally { watchingShow = false; }
    if (ended) { trace('show:ended-outside'); outputs()?.showEnded(); await pollPpt(); }
  }
  setTimeout(watchShow, delay).unref();
}
// Windows: a capture ends when PowerPoint's show window closes. A show ended in
// PowerPoint (Esc, or PowerPoint closed by hand) is then handled as any show that
// ends outside StageDeck, without an error.
async function captureEndedOutside(error) {
  if (process.platform !== 'win32' || !error.ended || busy || live?.kind !== 'pptx' || !managedPresentation) return false;
  const current = managedPresentation;
  const result = await ppt.execute('watch', current).catch(() => null);
  if (result?.showing !== false || busy || current !== managedPresentation) return false;
  trace('show:ended-outside', 'capture');
  await pollPpt();
  return true;
}

async function pollPpt() {
  if (busy || polling || !managedPresentation) return;
  polling = true;
  try {
    const current = managedPresentation;
    const result = await ppt.execute('status');
    if (busy || current !== managedPresentation) return;
    pptError = '';
    if (live?.kind === 'pdf') return;
    const windows = result.windows || [];
    const match=windows.find(w=>samePath(w.path,managedPresentation));
    if (match?.outputError) {
      lastError = match.outputError;
      await command('stop');
      return;
    }
    if (match) {
      const slot = event().slots.find(s => s && samePath(s.path, match.path));
      live = { id: slot.id, path: slot.path, kind: slot.kind, name: slot.name, slide: slideOf(match, live?.id === slot.id ? live.slide : 1), total: match.total, state: match.state, ...(process.platform === 'darwin' && result.front === false && /paused/i.test(match.state) ? { behind: true } : {}) };
      // Something came in front by itself and nobody is using this Mac: go on.
      if (live.behind && powerMonitor.getSystemIdleTime() >= 3) setImmediate(() => resumeOffice().catch(() => {}));
    } else {
      if(managedPresentation){
        const displays=outputDisplays('pptx');await covers.cover(displays);await outputs()?.stop();
        const watch=watchOffice();
        try{await ppt.execute('close',managedPresentation);}catch(error){watch?.stop();throw error;}
        officeRevealed();
        coverClosingOffice(watch,displays,managedPresentation);
        managedPresentation=null;await restoreProjection();await covers.end();
      }
      live = null;
    }
  } catch(error){pptError=error.message;}
  finally { polling = false; publish(); followTransition(); }
}
async function toggle(index) {
  if(app.isQuitting)throw Error('StageDeck se zatvara.');
  if (!Number.isInteger(index) || index < 0 || index > 31) throw Error('Nepostojeći taster.');
  if (busy) return { ok: false, error: 'Sačekaj da se prethodna komanda završi.' };
  const slot = event().slots[index]; if (!slot) return { ok: true };
  if (live?.id !== slot.id && !fs.existsSync(slot.path)) throw Error('Fajl nije pronađen. Ponovo poveži ili zameni prezentaciju.');
  if (proOn() && live?.id !== slot.id) checkDeck(slot.path);
  busy = true; proEnd = ''; screenChangePending=false; loading = slot.id; lastError = ''; errors.delete(slot.id); publish();
  trace('toggle:begin',slot.name);
  const closingCurrent=live?.id===slot.id;
  let previousClosed = false;
  let powerpointStarted = false;
  let succeeded = false;
  try {
    if (closingCurrent) { await stopLive(); return { ok: true }; }
    await stopLive({switching:!!(live||managedPresentation),nextKind:slot.kind});
    previousClosed = true;
    if (slot.kind === 'pdf') {
      await coverOwnScreen();
      if(proOn())await pro.prepare('pdf');
      const plan=outputPlan();
      if(plan.missing.length)throw Error('Dodeljeni ekran nije priključen. Proveri Ekrane.');
      if(!plan.slides.length&&!proOn())throw Error('Za PDF izaberi bar jedan Slajdovi ekran.');
      projectionPlan={labels:Object.fromEntries(screen.getAllDisplays().map(d=>[d.id,d.label])),assignments:{...plan.assignments},appControlId:plan.control.id};
      // Windows: the worker that brings the PDF forward starts while it loads.
      if (process.platform === 'win32') ppt.warmup();
      // Photograph the desktop while the PDF loads, for a later PowerPoint close.
      const remembered = covers.canCapture() ? covers.capture(outputDisplays('pptx').filter(d => !covers.idle.has(d.id) && !covers.covered(d.id))) : Promise.resolve(new Map());
      // Windows can draw a full-screen window black for a frame when it first
      // appears. As during a switch, the PDF opens behind a picture: here the
      // desktop photo, released once the page is on screen. A display without
      // a photo gets no cover, since a black one would be worse.
      const covering = process.platform === 'win32'
        ? covers.cover(plan.slides, {images: remembered.then(found => new Map([...covers.idle, ...found])), pictureOnly: true})
        : Promise.resolve();
      const [[firstPage], pictures] = await Promise.all([proOn()?openProPdf(slot).then(first=>[first]):Promise.all(plan.slides.map(display => openPdfOutput(display, slot))), remembered, covering]);
      for (const [id, image] of pictures) covers.idle.set(id, image);
      if (screenChangePending) throw Error('Ekran je odvojen tokom pokretanja. Proveri raspored pa ponovi.');
      live = {id: slot.id, path: slot.path, name: slot.name, kind: 'pdf', ...firstPage};
      if (!proOn()) for (const win of pdfWindows) { win.show(); win.moveTop(); }
      // Windows opens a background app's windows behind the active window, as
      // with PowerPoint's: bring them forward and activate the first, so the
      // audience sees it and a clicker's keys reach it.
      if (process.platform === 'win32' && pdfWindows.size && !proOn()) {
        const handles = [...pdfWindows].reverse().map(win => Number(win.getNativeWindowHandle().readBigUInt64LE()));
        try { trace('pdf:front', String((await ppt.execute('front', '', '', {handles})).active)); }
        catch (error) { trace('pdf:front-failed', error.message); }
      }
      trace('pdf:shown');
    } else {
      const [options,known]=await Promise.all([prepareProjection(slot.path),officeWindows()]);
      officeBefore=new Set(known.map(w=>w.id));
      trace('ppt:covered');
      powerpointStarted = true;
      const started=await ppt.execute('start',slot.path,'',options);
      if(process.platform==='win32'&&started.concealed)fs.writeFileSync(concealedOffice(),JSON.stringify({editor:started.editorHandle}));
      trace('ppt:started',started.window?JSON.stringify(started.window):'');
      if(process.platform==='darwin'&&!windowShow){
        const wanted=outputPlan(),deadline=Date.now()+15000;let ready=false;
        while(Date.now()<deadline){const layout=await ppt.execute('layout',slot.path);if((!wanted.notes.length||layout.windows.some(w=>w.role==='notes'))&&(!wanted.slides.length||layout.windows.some(w=>w.role==='slides'))){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,200));}
        if(!ready)throw Error('PowerPoint prikaz još nije spreman. Proveri dijaloge u PowerPointu pa ponovi GO.');
        trace('ppt:layout-ready');
      }
      if (options.nativeOutput) {
        projectionPlan.nativeOutputs = started.nativeOutputs;
        if (!projectionPlan.nativeOutputs?.some(output => output.role === 'slides')) {
          throw Error('PowerPoint nije potvrdio izlaz za slajdove.');
        }
      } else {
        if(proOn())await pro.start(slot.path,started.handles||{});
        else await mirrors.start(slot.path,{...outputPlan(),mirrorAll:true,language:language(),windowShow},started.handles||{});
        // The new output is in front of every monitor: drop the frozen frames now.
        covers.release(SETTLE_MS);outputVisible=true;
        trace('ppt:mirrors-shown');
      }
      if(process.platform==='darwin'&&!windowShow)await coverNativeSources(slot.path);
      trace('ppt:sources-covered');
      const result = await ppt.execute('status');
      const match = (result.windows || []).find(w => samePath(w.path, slot.path));
      if (!match) throw Error('Slideshow nije pokrenut. Proveri da li PowerPoint čeka potvrdu ili dozvolu.');
      if (match.outputError) throw Error(match.outputError);
      if(screenChangePending)throw Error('Ekran je odvojen tokom pokretanja. Proveri raspored pa ponovi.');
      managedPresentation = slot.path;
      live = { id: slot.id, path: slot.path, name: slot.name, kind: slot.kind, slide: slideOf(match, 1), total: match.total, state: match.state };
      pptError = '';
    }
    await covers.release(SETTLE_MS);
    succeeded = true;
    trace('toggle:covers-released');
    return { ok: true };
  } catch (error) {
    // A failed close must stay red and retryable until Office confirms closure.
    if (!previousClosed) return fail(error, slot);
    // Show the desktop picture in front while a failed PowerPoint start is cleaned up.
    const displays = outputDisplays('pptx');
    if (powerpointStarted) await covers.cover(displays).catch(()=>{});
    await outputs()?.stop();
    await closePdfOutputs();
    live = null;
    if (powerpointStarted) {
      const watch = watchOffice();
      await ppt.execute('stop', slot.path).then(officeRevealed, ()=>{});
      coverClosingOffice(watch, displays, slot.path);
    }
    await restoreProjection().catch(()=>{});
    await covers.end();
    return fail(error, slot);
  }
  finally {
    const direction=succeeded?queuedDirection:null;queuedDirection=null;outputVisible=false;
    if(proRaised)pro.host.raise(false);
    busy=false;loading=null;publish();trace('toggle:done');
    if(direction)setImmediate(()=>command(direction));
    if(screenChangePending){screenChangePending=false;setImmediate(()=>command('stop'));}}
}
let steps = [], stepping = false, proEnd = '';
// Pro mode and the Mac: quick presses are all carried out, in order, and a press past the
// last slide stays on it instead of ending the show in front of the audience.
// While a slide transition runs, PowerPoint for Mac reports slide 0. The slide
// before it stays the current one until PowerPoint names the new one.
let moving = false;
const slideOf = (match, before) => { moving = !(match.slide > 0); return moving ? before || 1 : match.slide; };
// The number and the notes follow as soon as the transition ends.
let following;
function followTransition() { clearTimeout(following); if (moving && live && managedPresentation) following = setTimeout(pollPpt, 350); }
async function navigateQueued(direction) {
  if (!live || (busy && !stepping)) return { ok: true };
  if (steps.length < 30) steps.push(direction);
  if (stepping) return { ok: true };
  stepping = busy = true;
  try {
    while (steps.length && live) {
      const step = steps.shift(), total = live.total || Infinity;
      if (live.kind === 'pdf') { for (const win of pdfWindows) win.webContents.send('pdf:command', step); continue; }
      // The number may be from before a transition that has ended since.
      if (moving) { const now = (await ppt.execute('status')).windows?.find(w => samePath(w.path, live.path)); if (now) live = { ...live, slide: slideOf(now, live.slide) }; }
      const last = process.platform === 'darwin' && step === 'next' && live.slide >= pro.lastSlide(total);
      if (step === 'previous' || !last) proEnd = ''; else if (proEnd === live.path) continue;
      const shown = outputs(); if (last) shown.hold();
      try {
        await ppt.execute(step, live.path, '', { window: windowShow });
        const match = (await ppt.execute('status')).windows?.find(w => samePath(w.path, live.path));
        if (last && match && (/done/i.test(match.state) || match.slide > total)) { trace('pro:past-end', match.state); await ppt.execute('previous', live.path, '', { window: windowShow }); steps = steps.filter(s => s !== 'next'); proEnd = live.path; await shown.settle(); }
        else if (match) live = { ...live, slide: slideOf(match, live.slide), state: match.state };
      } finally { if (last) shown.unhold(); }
      publish();
    }
    return { ok: true };
  } finally { steps = []; stepping = false; busy = false; publish(); followTransition(); }
}
async function navigate(direction) {
  if ((proOn() || process.platform === 'darwin') && !(busy && loading)) return navigateQueued(direction);
  if (busy && loading && outputVisible) { queuedDirection = direction; return { ok: true }; }
  if (!live || busy) return { ok: true };
  busy = true;
  try {
    if(live.kind==='pdf')for(const win of pdfWindows)win.webContents.send('pdf:command',direction);
    else await ppt.execute(direction, live.path, '', { window: windowShow });
    return { ok: true };
  } finally { busy = false; }
}
function assertEditable() {
  if (busy) throw Error('Sačekaj završetak komande.');
  if (event().locked) throw Error('Raspored je zaključan.');
}
async function command(name, payload = {}) {
  if (free && ['event-new','event-switch'].includes(name)) return {ok:true,full:true};
  if (trialExpired() && !(live && ['stop','next','previous'].includes(name))) return {ok:false};
  try {
    switch (name) {
      case 'toggle': return await toggle(payload.index);
      case 'play': {
        // App GO is idempotent and identifies a document, not a mutable key position.
        const index=event().slots.findIndex(slot=>slot?.id===payload.id);
        if(payload.eventId!==event().id||index<0)throw Error('Ponovo izaberi prezentaciju.');
        if(live?.id===payload.id)return {ok:true};
        return await toggle(index);
      }
      case 'resume-show': await resumeOffice(); return { ok: true };
      case 'next': case 'previous': return await navigate(name);
      case 'stop': {
        if (busy) return { ok: false, error: 'Sačekaj završetak komande.' };
        busy = true; try { await stopLive(); } finally { busy = false; publish(); } return { ok: true };
      }
      case 'open-license': {
        if (live || busy) return { ok: false };
        await shell.openExternal('https://srdjankotarlic.github.io/stagedeck/license.html');
        return { ok: true };
      }
      case 'buy-pro': {
        // No network check, account, token, or payment details in the app.
        // The checkout can only open on an explicit operator command.
        if (!free || live || busy) return { ok: false };
        await shell.openExternal('https://srdjankotarlic.itch.io/stagedeck/purchase');
        return { ok: true };
      }
      case 'pick-files': {
        assertEditable();
        if (free && countPresentations(event()) >= edition.limit) return {ok:true, full:true};
        const result = await dialog.showOpenDialog(mainWindow, { properties: ['openFile', 'multiSelections'], filters: [{ name: t('Prezentacije'), extensions: ['pptx','ppt','ppsx','pps','pptm','pdf'] }] });
        return result.canceled ? { ok: true } : await addFiles(result.filePaths, payload.index);
      }
      case 'import': assertEditable(); return await addFiles(payload.paths || [], payload.index);
      case 'watch-folder': {
        assertEditable(); const result = await dialog.showOpenDialog(mainWindow, { properties: ['openDirectory'] });
        if (result.canceled) return { ok: true };
        event().folder = result.filePaths[0]; persist();
        const files = collectFiles([event().folder]);
        return files.length ? await addFiles(files) : (publish(), { ok: true });
      }
      case 'unwatch': event().folder = ''; persist(); break;
      case 'lock': event().locked = !event().locked; persist(); break;
      case 'move': {
        assertEditable();
        const { from, to } = payload;
        if (![from,to].every(n => Number.isInteger(n) && n >= 0 && n < 32)) throw Error('Nepostojeći taster.');
        if (live && [event().slots[from]?.id, event().slots[to]?.id].includes(live.id)) throw Error('Aktivna prezentacija ostaje na svom tasteru do kraja prikaza.');
        [event().slots[from],event().slots[to]] = [event().slots[to],event().slots[from]]; persist(); break;
      }
      case 'remove': {
        assertEditable(); const slot = event().slots[payload.index];
        if (slot?.id === live?.id) throw Error('Prvo zatvori aktivnu prezentaciju.');
        if (Number.isInteger(payload.index) && payload.index >= 0 && payload.index < 32) event().slots[payload.index] = null;
        persist(); break;
      }
      case 'rename-slot': case 'reset-slot-name': {
        assertEditable(); const slot = event().slots[payload.index];
        if (!slot) throw Error('Izaberi prezentaciju.');
        const label = name === 'reset-slot-name' ? path.basename(slot.path, path.extname(slot.path)) : typeof payload.name === 'string' ? payload.name.trim().slice(0,100) : '';
        if (!label) throw Error('Unesi naziv prezentacije.');
        if(payload.id&&payload.id!==slot.id)throw Error('Prezentacija je promenila mesto. Ponovi izmenu naziva.');
        slot.name = label;
        if (live?.id === slot.id) live.name = label;
        if(live?.id===slot.id)for(const win of pdfWindows)win.setTitle(label);
        persist(); break;
      }
      case 'key-label': {
        assertEditable();const slot=event().slots[payload.index];if(!slot)throw Error('Izaberi prezentaciju.');
        if(payload.id&&payload.id!==slot.id)throw Error('Prezentacija je promenila mesto. Ponovi izmenu.');
        if(typeof payload.label!=='string'||payload.label.length>80)throw Error('Naziv tastera može imati do 80 znakova.');
        if(!['auto','large','normal'].includes(payload.size)&&!(Number.isInteger(payload.size)&&payload.size>=12&&payload.size<=64))throw Error('Nepostojeća veličina slova.');
        if(payload.layout!==undefined&&!['title','preview'].includes(payload.layout))throw Error('Nepostojeći prikaz tastera.');
        slot.keyLabel=payload.label.trim();slot.keyFontSize=payload.size;
        if(payload.layout!==undefined)slot.keyLayout=payload.layout;
        persist();break;
      }
      case 'display-roles':
        if(live||busy)throw Error('Zatvori prezentaciju pre promene ekrana.');
        library.displayRoles=validateRoles(payload.roles,screen.getAllDisplays());
        library.displayLabels=Object.fromEntries(screen.getAllDisplays().map(d=>[d.id,d.label]));persist();break;
      case 'display-roles-auto':
        if(live||busy)throw Error('Zatvori prezentaciju pre promene ekrana.');
        delete library.displayRoles;delete library.displayLabels;persist();break;
      case 'identify-displays': return identifyDisplays();
      case 'replace': {
        assertEditable(); const index = payload.index; const old = event().slots[index];
        if (!old) throw Error('Izaberi postojeću prezentaciju.');
        if (old.id === live?.id) throw Error('Prvo zatvori aktivnu prezentaciju.');
        if (free && countPresentations(event()) > edition.limit) return { ok:false };
        const result = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: t('Prezentacije'), extensions: ['pptx','ppt','ppsx','pps','pptm','pdf'] }] });
        if (result.canceled) return { ok: true };
        if (event().slots.some((s,i) => i !== index && s && samePath(s.path, result.filePaths[0]))) throw Error('Ta prezentacija je već na drugom tasteru. Prevuci postojeći taster na željeno mesto.');
        event().slots[index] = null;
        try { const added = await addFiles(result.filePaths, index); if (event().slots[index]) { pro.relink(old.id, event().slots[index].id); persist(); } return added; } catch (e) { event().slots[index] = old; persist(); throw e; }
      }
      case 'reveal': { const slot = event().slots[payload.index]; if (slot) shell.showItemInFolder(slot.path); break; }
      case 'event-new': {
        if (live || busy) throw Error('Prvo zatvori aktivnu prezentaciju.');
        const item = makeEvent(String(payload.name || t('Novi događaj')).trim().slice(0,100)); library.events.push(item); library.currentEvent = item.id; pro.eventChanged(); persist(); break;
      }
      case 'event-switch': {
        if (live || busy) throw Error('Prvo zatvori aktivnu prezentaciju.');
        if (library.events.some(e => e.id === payload.id)) library.currentEvent = payload.id; pro.eventChanged(); persist(); break;
      }
      case 'event-delete': {
        if (live || busy) throw Error('Prvo zatvori aktivnu prezentaciju.');
        deleteEvent(library, payload.id || library.currentEvent, t('Moj događaj')); pro.eventChanged(); pro.cleanAssets(); persist(); break;
      }
      case 'event-rename': if (typeof payload.name === 'string' && payload.name.trim()) { event().name = payload.name.trim().slice(0,100); persist(); } break;
      case 'language':
        if (!['en','sr'].includes(payload.language)) throw Error('Nepostojeći jezik.');
        library.language = payload.language; persist(); refreshMenu();
        for (const {window} of mirrors?.outputs.values() || []) {
          if (!window.isDestroyed()) window.webContents.send('output:language', outputLabels(language()));
        }
        break;
      case 'theme':
        if (!['light','dark'].includes(payload.theme)) throw Error('Nepostojeća tema.');
        library.theme = payload.theme; nativeTheme.themeSource = payload.theme;
        mainWindow?.setBackgroundColor(payload.theme === 'dark' ? '#171b23' : '#f4f5f7'); persist(); break;
      case 'clicker': library.clicker = payload.on === true; persist(); break;
      case 'setup-seen': library.setupSeen = true; persist(); break;
      case 'desktop-shortcut': return await createDesktopShortcut();
      case 'display': library.displayId = Number(payload.id); persist(); break;
      case 'dismiss-error': lastError = ''; break;
      case 'verification-diagnostics':
      case 'copy-diagnostics': {
        if (name === 'verification-diagnostics' && !process.env.STAGEDECK_TEST_DATA) throw Error('Nepoznata komanda.');
        const pluginDirectory=path.join(app.getPath('appData'), process.platform==='win32'?'Elgato/StreamDeck/Plugins':'com.elgato.StreamDeck/Plugins',edition.plugin+'.sdPlugin');
        let plugin={installed:false};
        try{const manifest=JSON.parse(fs.readFileSync(path.join(pluginDirectory,'manifest.json'),'utf8'));const entry=process.platform==='win32'?(manifest.CodePathWin||manifest.CodePath):(manifest.CodePathMac||manifest.CodePath);plugin={installed:true,version:manifest.Version,entry,entryExists:fs.existsSync(path.join(pluginDirectory,entry))};}catch{}
        const report={version:app.getVersion(),platform:process.platform,os:os.release(),electron:process.versions.electron,error:lastError,powerPointError:pptError,powerPoint:ppt.diagnostics(),plugin,streamDeckConnected:devices.size>0,roles:outputPlan().assignments,displays:screen.getAllDisplays().map(d=>({id:d.id,label:d.label,bounds:d.bounds,scaleFactor:d.scaleFactor})),outputs:mirrors?.snapshot()||[], pro:proOn()?pro.settings.destinations.map(d=>({kind:d.kind,content:d.content,connected:pro.sinks.has(d.id)})):null, nativeOutputs:projectionPlan?.nativeOutputs||[]};
        if (name === 'verification-diagnostics') return {ok:true, report};
        clipboard.writeText(JSON.stringify(report,null,2));
        return {ok:true,message:'Detalji su kopirani.'};
      }
      case 'key-images': {
        if (!Array.isArray(payload.images) || payload.images.length !== 32 || !payload.images.every(i => typeof i === 'string' && i.startsWith('data:image/png;base64,') && i.length < 300000)) return { ok: false };
        keyImages = payload.images;
        if (wss) for (const client of wss.clients) if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'keys', images: keyImages }));
        return { ok: true };
      }
      case 'install-plugin': return await installPlugin();
      case 'import-profile': {
        const profile = path.join(resources(), 'dist', free ? 'free' : '', edition.profile);
        const packaged = path.join(resources(), 'installers', edition.profile);
        const message = await shell.openPath(fs.existsSync(profile) ? profile : packaged);
        if (message) throw Error(message); return { ok: true };
      }
      default: if (String(name).startsWith('pro-')) return await pro.command(name, payload); throw Error('Nepoznata komanda.');
    }
    publish(); return { ok: true };
  } catch (error) { return fail(error); }
}
async function identifyDisplays(){
 if(live||busy)throw Error('Identifikacija ekrana je dostupna kada nema aktivne prezentacije.');
 for(const win of identificationWindows)if(!win.isDestroyed())win.destroy();identificationWindows.clear();
 const windows=screen.getAllDisplays().map((display,i)=>{
  const win=new BrowserWindow({x:display.bounds.x+Math.round((display.bounds.width-340)/2),y:display.bounds.y+Math.round((display.bounds.height-180)/2),width:340,height:180,frame:false,alwaysOnTop:true,skipTaskbar:true,focusable:false,show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true}});
  identificationWindows.add(win);return {win,display,number:i+1};
 });
 await Promise.all(windows.map(({win,display,number})=>win.loadFile(path.join(__dirname,'../ui/identify.html'),{query:{number:String(number),label:display.label||t('Ekran'),language:language()}})));
 for(const {win} of windows)win.showInactive();
 setTimeout(()=>{for(const {win} of windows){identificationWindows.delete(win);if(!win.isDestroyed())win.destroy();}},2500).unref();
 return {ok:true};
}
async function installPlugin() {
  const installer = path.join(resources(), app.isPackaged ? 'installers' : free ? 'dist/free' : 'dist', edition.plugin + '.streamDeckPlugin');
  const message = await shell.openPath(installer);
  if (message) throw Error('Instaliraj Elgato Stream Deck aplikaciju, pa ponovi povezivanje. ' + message);
  return { ok: true, message: 'Potvrdi instalaciju u Elgato aplikaciji, pa uvezi XL profil.' };
}
async function createDesktopShortcut() {
  if (!app.isPackaged || preview) return { ok: false, message: 'Prečica je dostupna u instaliranoj aplikaciji.' };
  const desktop = app.getPath('desktop');
  if (process.platform === 'win32') {
    const ok = shell.writeShortcutLink(path.join(desktop, appName + '.lnk'), 'create', { target: process.execPath, cwd: path.dirname(process.execPath), description: appName, icon: path.join(resources(), 'app.asar.unpacked/assets/icon.ico'), iconIndex: 0 });
    if (!ok) throw Error('Prečicu nije moguće napraviti.');
  } else {
    const target = path.resolve(process.execPath, '../../..');
    const shortcut = path.join(desktop, appName + '.app');
    if (!fs.existsSync(shortcut)) fs.symlinkSync(target, shortcut);
  }
  return { ok: true, message: 'StageDeck prečica je na radnoj površini.' };
}

async function bridge() {
  const token = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(path.join(app.getPath('userData'), 'bridge.json'), JSON.stringify({ port: bridgePort, token }), { mode: 0o600 });
  server = http.createServer((req,res) => { res.writeHead(404); res.end(); });
  wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname !== '/deck' || url.searchParams.get('token') !== token || req.headers.origin) { socket.destroy(); return; }
    wss.handleUpgrade(req,socket,head,client => wss.emit('connection',client));
  });
  wss.on('connection', client => {
    const id = crypto.randomUUID();
    client.on('message', async raw => {
      try {
        const message = JSON.parse(raw.toString());
        if (message.type === 'hello') { devices.set(id, { name: 'Stream Deck', devices: message.devices || [] }); publish(); }
        else if (message.type === 'command' && ['toggle','next','previous','stop'].includes(message.command)) {
          const result = await command(message.command, message.payload);
          if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type: 'result', id: message.id, ...localResult(language(),result) }));
        }
      } catch { /* Ignore invalid local protocol frames. */ }
    });
    client.on('close', () => { devices.delete(id); publish(); });
    client.on('error', () => {});
    client.send(JSON.stringify({ type: 'state', state: state() }));
    if (keyImages.length) client.send(JSON.stringify({ type: 'keys', images: keyImages }));
  });
  server.on('error', error => { lastError = `Stream Deck veza nije dostupna: ${error.message}`; publish(); });
  server.listen(bridgePort, '127.0.0.1');
}
async function watchTick() {
  if (trialExpired()) return;
  if (watching || busy || !event().folder || event().locked || Date.now() - lastWatch < 2000) return;
  watching = true; lastWatch = Date.now();
  try {
    const current = event();
    const files = collectFiles([current.folder]);
    const fresh = files.filter(f => !current.slots.some(s => s && samePath(s.path, f)));
    if (fresh.length && countPresentations(current) < edition.limit) await addFiles(fresh);
    for (const slot of current.slots.filter(Boolean)) {
      if (!fs.existsSync(slot.path) || live?.id === slot.id) continue;
      const modified = fs.statSync(slot.path).mtimeMs;
      if (modified !== slot.modified) { slot.modified = modified; slot.thumbnail = ''; await thumbnail(slot); persist(); publish(); }
    }
  } catch { /* Existing slots retain missing-file indications. */ }
  finally { watching = false; }
}
function refreshMenu() {
  const namedRole = (role, label) => ({ role, label: t(label) });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(process.platform === 'darwin' ? [{ label: appName, submenu: [namedRole('about','O aplikaciji StageDeck'), { type: 'separator' }, namedRole('hide','Sakrij StageDeck'), namedRole('quit','Zatvori StageDeck')] }] : []),
    { label: t('Prezentacije'), submenu: [{ label: t('Dodaj prezentacije…'), accelerator: 'CmdOrCtrl+O', click: () => command('pick-files') }, { label: t('Zatvori prikaz'), click: () => command('stop') }] },
    { label: t('Uređivanje'), submenu: [namedRole('undo','Opozovi'), namedRole('redo','Ponovi'), { type: 'separator' }, namedRole('cut','Iseci'), namedRole('copy','Kopiraj'), namedRole('paste','Nalepi'), namedRole('selectAll','Izaberi sve')] },
    { label: t('Prikaz'), submenu: [namedRole('reload','Osveži'), namedRole('toggleDevTools','Alati za razvoj')] }
  ]));
}
app.whenReady().then(async () => {
  if (free) {
    checkTrial = require('./trial.cjs').startTrial(app.getPath('userData'));
    if (trialExpired()) return;
  }
  libraryFile = path.join(app.getPath('userData'), 'library.json');
  library = loadLibrary(libraryFile);
  // A manually copied full library must never be truncated or rewritten by Free.
  if (free && (library.events.length !== 1 || library.events.some(e => countPresentations(e) > edition.limit))) {
    dialog.showErrorBox(appName, t('Probna verzija podržava jedan događaj i jedan fajl. Biblioteka nije izmenjena.') + '\n' + libraryFile);
    app.quit();
    return;
  }
  library.theme ||= 'dark'; nativeTheme.themeSource = library.theme; persist();
  ipcMain.handle('state', () => operatorState());
  ipcMain.handle('command', async (_, name, payload) => localResult(language(), await command(name,payload)));
  ipcMain.handle('pdf:read', async (_, id) => { const slot = findSlot(id); if (!slot || slot.kind !== 'pdf') throw Error(presentMessage('PDF nije pronađen.')); return fs.promises.readFile(slot.path); });
  ipcMain.handle('pdf:thumbnail', (_, id, modified, data, total) => {
    const slot = findSlot(id);
    if (slot?.kind === 'pdf' && slot.modified === modified && typeof data === 'string' && data.startsWith('data:image/png;base64,') && data.length < 1500000 && Number.isInteger(total) && total > 0) { slot.thumbnail = data; slot.slides = total; if (live?.id === slot.id) live.total = total; persist(); publish(); }
  });
  ipcMain.on('pdf:position', (event, page, total) => {
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(total) || total < page) return;
    const pending = pendingPdfFrames.get(event.sender);
    if (pending) {
      pending.resolve({slide: page, total});
    } else if (live?.kind === 'pdf' && [...pdfWindows].some(w => w.webContents === event.sender)) {
      live.slide = page;
      publish();
    }
  });
  ipcMain.on('pdf:failed', (event, message) => {
    const error = Error('PDF nije moguće prikazati: ' + String(message).slice(0, 300));
    const pending = pendingPdfFrames.get(event.sender);
    if (pending) {
      pending.reject(error);
      return;
    }
    if (live?.kind !== 'pdf' || ![...pdfWindows].some(w => w.webContents === event.sender)) return;
    const slot = findSlot(live.id);
    command('stop').then(() => fail(error, slot));
  });
  refreshMenu();
  if (process.platform==='darwin' && fs.existsSync(displayRecovery())) await macDisplays('restore');
  ppt.trace=trace;
  covers=new OutputCovers(trace);
  mirrors=new MirrorOutputs(async error=>{if(await captureEndedOutside(error))return;lastError=error.message;if(!busy){busy=true;try{await stopLive();}catch(e){lastError+=' '+e.message;}finally{busy=false;publish();}}else publish();});
  mirrors.trace=trace;
  ipcMain.on('output:stop',event=>{if(mirrors.outputs.has(event.sender.id))command('stop');});
  pro=new ProMode({
    userData: app.getPath('userData'), pdfWindows, library: () => library, event, persist, publish, command, warn: error => { lastError = error.message; publish(); }, coverFirst: id => covers.raise(id),
    slots: () => event().slots.map(s => s && { ...s, missing: !fs.existsSync(s.path) }), show: () => ({ live, loading, busy }), roles: () => rolePlan(screen.getAllDisplays(), appControlId(), library).assignments,
    controlId: () => projectionPlan?.appControlId || appControlId(), language, translate: t, present: presentMessage, showControls: () => showControls(),
    sendMain: (...message) => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send(...message); }, captureFailed: error => mirrors.onFailure(error),
    // A waiting speaker must be noticed even when another app is in front.
    attention: () => { if (process.platform === 'darwin') app.dock?.bounce('informational'); else mainWindow?.flashFrame(true); },
    trace, windowShow: () => windowShow, raise: on => { if (mainWindow && !mainWindow.isDestroyed()) { proRaised = on; mainWindow.setAlwaysOnTop(on, 'screen-saver', 1); if (on) mainWindow.moveTop(); } },
    simulated: !app.isPackaged && process.env.STAGEDECK_FAKE_POWERPOINT === '1',
    port: Number(process.env.STAGEDECK_TEST_PRO_PORT || edition.stagePort), bind: process.env.STAGEDECK_TEST_PRO_PORT ? '127.0.0.1' : '0.0.0.0', address: process.env.STAGEDECK_TEST_PRO_PORT ? '127.0.0.1' : ''
  });
  const showControls=()=>{if(mainWindow&&!mainWindow.isDestroyed()){if(live)mainWindow.setAlwaysOnTop(true,'screen-saver',1);if(showNeedsOffice()){mainWindow.showInactive();mainWindow.moveTop();}else{mainWindow.show();mainWindow.focus();}}};
  ipcMain.on('output:controls',event=>{if(mirrors.outputs.has(event.sender.id))showControls();});
  globalShortcut.register('CommandOrControl+Shift+Space',showControls);
  createMainWindow(); await bridge(); pro.sync();
  // Prepare the Windows transport without opening PowerPoint or a document.
  ppt.warmup();
  if (process.platform === 'win32') {
    if (fs.existsSync(concealedOffice())) ppt.execute('reveal').then(result => { trace('office:revealed', String(result.revealed)); officeRevealed(); }, () => {});
    watchShow();
  }
  if (app.isPackaged && !preview && !free && process.platform==='darwin' && !library.desktopShortcutCreated) {
    try { await createDesktopShortcut(); library.desktopShortcutCreated=true; persist(); } catch(error) { fail(error); }
  }
  setInterval(() => { pollPpt(); watchTick(); }, 1500).unref();
  screen.on('display-added',()=>{publish();pro.sync();});
  screen.on('display-removed',(_,removed)=>{if(proOn()&&!pro.hosts(removed.id)){publish();pro.sync();return;}if(busy)screenChangePending=true;if(live&&!busy){lastError='Ekran je odvojen. Prikaz je zaustavljen; proveri raspored pre ponovnog pokretanja.';command('stop');}else publish();});
  screen.on('display-metrics-changed',()=>{publish();pro.sync();});
});
app.on('second-instance', () => { mainWindow?.show(); mainWindow?.focus(); });
// The Dock or Cmd+Tab brought StageDeck itself in front during a show.
app.on('did-become-active', () => { if (live?.kind === 'pptx') resumeOffice().catch(() => {}); });
app.on('activate', () => { if (!library || closingTrial) return; if (!mainWindow || mainWindow.isDestroyed()) createMainWindow(); else mainWindow.show(); });
let quitAllowed = false;
app.on('before-quit', e => {
  // Cmd+Q during a Pro show asks first: it would take every screen down.
  if (proOn() && (live || busy) && !quitAllowed && !app.isQuitting) {
    e.preventDefault(); mainWindow?.show();
    dialog.showMessageBox(mainWindow, { type: 'warning', message: t('Prezentacija je uživo. Zatvoriti StageDeck?'), detail: t('Svi ekrani će se ugasiti.'), buttons: [t('Nastavi šou'), t('Zatvori StageDeck')], defaultId: 0, cancelId: 0 }).then(({ response }) => { if (response === 1) { quitAllowed = true; app.quit(); } });
    return;
  }
  if(!app.isQuitting&&(busy||live||fs.existsSync(displayRecovery()))){e.preventDefault();app.isQuitting=true;(async()=>{while(busy)await new Promise(resolve=>setTimeout(resolve,50));await stopLive();if(process.platform==='darwin'&&fs.existsSync(displayRecovery()))await macDisplays('restore');})().catch(()=>{}).finally(()=>app.quit());return;}
  app.isQuitting = true; globalShortcut.unregisterAll();covers?.end();mirrors?.stop();pro?.close();closePdfOutputs();ppt.dispose(); wss?.close(); server?.close(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin' && !live) app.quit(); });
