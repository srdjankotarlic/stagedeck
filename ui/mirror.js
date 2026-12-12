const video=document.querySelector('video'),canvas=document.querySelector('canvas'),native=new URLSearchParams(location.search).get('native')==='1';let stream,stopping=false,decoding=false,pending,ready=false,frozen=false;
// Windows: PowerPoint paints its show black for a moment when the show ends or
// its window closes, and the capture can stop on that black frame. The last
// frame that was not black is kept in the canvas under the video. A black frame
// brings it to the front for up to 250 ms (a black slide then shows), and when
// the capture ends, or StageDeck sees the show end in PowerPoint, it stays.
const hold=!native&&new URLSearchParams(location.search).get('platform')==='win32'?{held:false,good:false,blackShown:false,ending:false,timer:0,probe:null,
 start(){canvas.classList.add('over');canvas.hidden=false;this.probe=Object.assign(document.createElement('canvas'),{width:64,height:36}).getContext('2d',{willReadFrequently:true});this.probe.imageSmoothingQuality='high';
  const tick=()=>{if(stopping)return;this.frame();video.requestVideoFrameCallback(tick);};video.requestVideoFrameCallback(tick);},
 frame(){
  const width=video.videoWidth,height=video.videoHeight;if(!width)return;
  this.probe.drawImage(video,0,0,64,36);const data=this.probe.getImageData(0,0,64,36).data;let black=true;
  for(let i=0;i<data.length&&black;i+=4)black=data[i]<=12&&data[i+1]<=12&&data[i+2]<=12;
  if(!black){if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}canvas.getContext('2d',{alpha:false}).drawImage(video,0,0);this.good=true;this.blackShown=this.ending=false;this.show(false);}
  else if(this.good&&!this.blackShown&&!this.held){this.show(true);if(!this.ending)this.timer=setTimeout(()=>{this.blackShown=true;this.show(false);},250);}
 },
 show(held){this.held=held;canvas.classList.toggle('held',held);if(!held)clearTimeout(this.timer);},
 end(){clearTimeout(this.timer);video.pause();if(this.good&&!this.blackShown){this.held=true;canvas.classList.add('held');}},
 showEnded(){this.ending=true;clearTimeout(this.timer);}
}:null;
if(hold)window.output.onShowEnded(()=>hold.showEnded());
if(native){
 canvas.hidden=false;
 async function draw(frame){
  if(frozen)return;if(decoding){pending=frame;return;}decoding=true;
  try{const image=new Image();image.src='data:image/jpeg;base64,'+frame.jpeg;await image.decode();if(canvas.width!==frame.width||canvas.height!==frame.height){canvas.width=frame.width;canvas.height=frame.height;}canvas.getContext('2d',{alpha:false}).drawImage(image,0,0,frame.width,frame.height);canvas.dataset.sequence=frame.sequence;
   if(!ready){ready=true;window.output.ready({width:frame.width,height:frame.height});}
  }catch(error){window.output.failed(error.message);}finally{decoding=false;if(pending){const next=pending;pending=null;draw(next);}}
 }
 window.output.onFrame(draw);
}else{
 video.hidden=false;
 (async()=>{try{stream=await navigator.mediaDevices.getDisplayMedia({audio:false,video:{frameRate:{ideal:30,max:30}}});stream.getVideoTracks()[0].onended=()=>{if(stopping)return;hold?.end();window.output.failed('PowerPoint video veza je prekinuta.',hold?'ended':undefined);};video.srcObject=stream;await video.play();video.requestVideoFrameCallback(()=>window.output.ready({width:video.videoWidth,height:video.videoHeight}));hold?.start();}catch(error){window.output.failed(error.message);}})();
}
addEventListener('beforeunload',()=>{stopping=true;stream?.getTracks().forEach(t=>t.stop());});
// The next presentation is starting: hold the last frame on screen and stop capturing.
// Windows: a newly shown canvas can reach the screen black for a few frames, so
// it is laid under the paused video and the video goes once the canvas is drawn.
// A frame held in front of PowerPoint's black stays as it is.
// A hidden window gets no animation frames: the wait then ends after 250 ms.
const frames=count=>new Promise(done=>{const tick=()=>--count?requestAnimationFrame(tick):done();requestAnimationFrame(tick);setTimeout(done,250);});
window.output.onFreeze(async()=>{frozen=true;pending=null;stopping=true;
 if(!native&&video.videoWidth){if(!hold?.held){canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d',{alpha:false}).drawImage(video,0,0);}
  if(hold){video.pause();canvas.classList.add('over');canvas.hidden=false;await frames(3);}
  canvas.hidden=false;video.hidden=true;}
 stream?.getTracks().forEach(t=>t.stop());});
document.addEventListener('keydown',event=>{if(event.key==='Escape')window.output.stop();});

let controlsTimer;document.addEventListener('mousemove',()=>{document.body.classList.add('controls-visible');clearTimeout(controlsTimer);controlsTimer=setTimeout(()=>document.body.classList.remove('controls-visible'),2200);});document.getElementById('show-controls').onclick=()=>window.output.controls();document.getElementById('close-output').onclick=()=>window.output.stop();

function showLanguage({language,controls,close,title}){
 document.documentElement.lang=language==='sr'?'sr-Latn':'en';
 if(controls)document.getElementById('show-controls').textContent=controls;
 if(close)document.getElementById('close-output').textContent=close;
 if(title)document.title=title;
}
showLanguage(Object.fromEntries(new URLSearchParams(location.search)));
window.output.onLanguage(showLanguage);
