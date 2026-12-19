const { outputLabels } = require('./i18n.cjs');
const path=require('node:path');const {spawn}=require('node:child_process');const readline=require('node:readline');
const {BrowserWindow,desktopCapturer,ipcMain,session,webContents,systemPreferences}=require('electron');
const {findWindowSource}=require('./window-source.cjs');
const {removeWindow,presentWindow}=require('./output-covers.cjs');
// The capture helper speaks to programmers; the operator needs to know what to do.
const captureError=message=>Error(/window not found/.test(message)?'PowerPoint je zatvorio prikaz. Pokreni prezentaciju ponovo.':message);
class MirrorOutputs{
 constructor(onFailure){
  this.outputs=new Map();this.onFailure=onFailure;this.generation=0;
  this.session=session.fromPartition('stagedeck-output-capture');
  this.session.setDisplayMediaRequestHandler((request,callback)=>{const owner=webContents.fromFrame(request.frame),output=owner&&this.outputs.get(owner.id);callback(output?.source?{video:output.source}:{});},{useSystemPicker:false});
  ipcMain.on('mirror:ready',(event,dimensions)=>{const output=this.outputs.get(event.sender.id);if(output&&dimensions.width>0&&dimensions.height>0){output.ready=true;output.dimensions=dimensions;output.resolve();}});
  ipcMain.on('mirror:failed',(event,message,reason)=>{if(!this.outputs.has(event.sender.id))return;const error=Error('PowerPoint izlaz je prekinut: '+String(message).slice(0,200));
   // Windows: the capture ended, which PowerPoint's show window closing also does.
   if(process.platform==='win32'&&reason==='ended')error.ended=true;
   this.failed(error);});
 }
 permission(){return process.platform!=='darwin'||systemPreferences.getMediaAccessStatus('screen')==='granted';}
 failed(error){const ready=[...this.outputs.values()].some(o=>o.ready);for(const output of this.outputs.values())output.reject(error);if(ready)this.onFailure(error);}
 async start(file,plan,handles={}){
  const targets=[...plan.slides.slice(plan.mirrorAll?0:1).map(display=>({display,role:'slides'})),...plan.notes.slice(plan.mirrorAll?0:1).map(display=>({display,role:'notes'}))];if(!targets.length)return;
  if(!this.permission())throw Error('Za PowerPoint izlaze dozvoli StageDeck u macOS Screen & System Audio Recording, pa ponovo pokreni aplikaciju.');
  this.held=null;const generation=++this.generation,ready=[],loaded=[];
  const native=process.platform==='darwin';let sources=[];
  if(!native){
   const deadline=Date.now()+6000;
   do{
    sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:0,height:0},fetchWindowIcons:false});
    if(targets.every(target=>findWindowSource(sources,handles[target.role])))break;
    await new Promise(resolve=>setTimeout(resolve,150));
   }while(Date.now()<deadline);
  }
  for(const target of targets){
   let source=null;
   if(!native){source=findWindowSource(sources,handles[target.role]);if(!source)throw Error('PowerPoint ['+target.role+']: prozor nije dostupan za prikaz. Zatvori otvorene Office dijaloge i ponovi GO.');}
   // On macOS a panel stays above other apps' full-screen Spaces without hiding StageDeck from the Dock.
   const window=new BrowserWindow({...target.display.bounds,...(native?{type:'panel'}:{}),frame:false,show:false,alwaysOnTop:true,backgroundColor:'#000000',autoHideMenuBar:true,skipTaskbar:true,title:`StageDeck · ${target.role} · ${target.display.id}`,webPreferences:{preload:path.join(__dirname,'mirror-preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false,session:this.session}});
   if(native){window.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true,skipTransformProcessType:true});window.setSimpleFullScreen(true);}else window.setFullScreen(true);
   window.setAlwaysOnTop(true,'screen-saver');
   // macOS slows down PowerPoint, and its videos, while its windows are fully covered.
   if(native)window.setOpacity(.999);
   const id=window.webContents.id;let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});promise.catch(()=>{});ready.push(promise);
   const output={window,id,role:target.role,displayId:target.display.id,source,sourceName:source?.name||'',ready:false,resolve,reject,sequence:0};this.outputs.set(id,output);
   window.on('page-title-updated',event=>event.preventDefault());
   window.webContents.setWindowOpenHandler(()=>({action:'deny'}));window.webContents.on('will-navigate',event=>event.preventDefault());
   window.on('closed',()=>{this.outputs.delete(id);if(!output.closing){const error=Error('PowerPoint izlaz je zatvoren.');output.reject(error);if(output.ready)this.onFailure(error);else this.failed(error);}});
   // A frame that arrives while the page still loads is delivered once it is ready.
   loaded.push(window.loadFile(path.join(__dirname,'../ui/mirror.html'),{query:{native:native?'1':'0',role:target.role,...(process.platform==='win32'?{platform:'win32'}:{}),...outputLabels(plan.language)}}).then(()=>{output.loaded=true;if(output.pending&&!window.isDestroyed())window.webContents.send('mirror:frame',output.pending);output.pending=null;}));
  }
  // The capture helper starts while the output pages load.
  if(native){
   const helper=path.join(__dirname,'native/window-capture').replace(/app\.asar([\\/])/,'app.asar.unpacked$1');
   const capture=()=>{const child=spawn(helper,[path.basename(file,path.extname(file)),[...new Set(targets.map(t=>t.role))].join(','),'60',...(plan.windowShow||[]).map(String)],{stdio:['ignore','pipe','pipe']});this.child=child;
   readline.createInterface({input:child.stdout}).on('line',line=>{
    if(generation!==this.generation)return;
    try{const frame=JSON.parse(line);if(frame.error){broken(captureError(frame.error));return;}if(frame.sequence===1)this.trace?.('mirror:first-frame',frame.role);
     for(const output of this.outputs.values()){
      if(output.role===frame.source)output.sourceName=frame.title;
      }
     if(frame.jpeg){frame.jpeg=Buffer.from(frame.jpeg,'base64');this.deliver(frame);}
    }catch(error){broken(error);}
   });
   let stderr='';child.stderr.on('data',chunk=>{stderr=(stderr+chunk).slice(-300);});
   child.on('error',error=>{if(this.child===child)broken(error);});child.on('exit',()=>{if(this.child===child)broken(Error('PowerPoint capture veza je zatvorena. '+stderr));});
   };
   // The capture broke, not the show: outputs keep their last picture while it starts again.
   let restarts=[];
   const broken=error=>{
    if(generation!==this.generation)return;
    const now=Date.now();restarts=restarts.filter(at=>now-at<20000);
    if(![...this.outputs.values()].every(o=>o.ready)||restarts.length>=3){this.failed(error);return;}
    restarts.push(now);this.trace?.('mirror:capture-restart',error.message);const old=this.child;this.child=null;old?.kill();
    setTimeout(()=>{if(generation===this.generation)capture();},150);
   };
   capture();
  }
  // Independent renderers load together; every output must still become ready.
  await Promise.all(loaded);this.trace?.('mirror:loaded');
  const timeout=setTimeout(()=>this.failed(Error('PowerPoint izlaz nije poslao sliku na vreme.')),15000);
  try{await Promise.all(ready);this.trace?.('mirror:ready');if(process.platform==='win32')await Promise.all([...this.outputs.values()].map(output=>presentWindow(output.window,this.trace)));else for(const output of this.outputs.values()){output.window.showInactive();output.window.moveTop();}}finally{clearTimeout(timeout);}
 }
 deliver(frame){
  if(this.held){this.held.set(frame.role,frame);if(frame.role==='slides')this.slidesAt=Date.now();return;}
  for(const output of this.outputs.values())if(output.role===frame.role){output.sequence=frame.sequence;if(output.loaded)output.window.webContents.send('mirror:frame',frame);else output.pending=frame;}
 }
 // A press past the last slide: the last picture stays until PowerPoint is back on it.
 hold(){this.held=new Map();}
 unhold(){const held=this.held;this.held=null;for(const frame of held?.values()||[])this.deliver(frame);}
 async settle(){if(!this.held)return;this.held.delete('slides');this.slidesAt=0;const deadline=Date.now()+1500;while(Date.now()<deadline&&!(this.slidesAt&&Date.now()-this.slidesAt>150))await new Promise(resolve=>setTimeout(resolve,30));}
 // Windows: the show ended in PowerPoint; a frame held over its black stays.
 showEnded(){for(const output of this.outputs.values())if(!output.window.isDestroyed())output.window.webContents.send('mirror:show-ended');}
 snapshot(){return [...this.outputs.values()].map(o=>({role:o.role,displayId:o.displayId,ready:o.ready,sourceName:o.sourceName,dimensions:o.dimensions,sequence:o.sequence}));}
 stop(){this.generation++;this.child?.kill();this.child=null;const outputs=[...this.outputs.values()];this.outputs.clear();return Promise.all(outputs.map(output=>{output.closing=true;output.reject(Error('Prikaz je zaustavljen.'));return removeWindow(output.window);}));}
 // Stops capture but leaves every visible output on its monitor showing its last
 // frame. The caller removes these windows once the next output is on screen.
 freeze(){this.generation++;this.child?.kill();this.child=null;const outputs=[...this.outputs.values()],frozen=[];this.outputs.clear();for(const output of outputs){output.closing=true;output.reject(Error('Prikaz je zaustavljen.'));if(output.window.isDestroyed())continue;if(output.ready){output.window.webContents.send('mirror:freeze');output.window.setTitle('StageDeck frozen output');frozen.push({displayId:output.displayId,window:output.window});}else removeWindow(output.window);}return frozen;}
}
module.exports={MirrorOutputs,captureError};
