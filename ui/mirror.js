const video=document.querySelector('video'),canvas=document.querySelector('canvas'),native=new URLSearchParams(location.search).get('native')==='1';let stream,stopping=false,decoding=false,pending,ready=false,frozen=false;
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
 (async()=>{try{stream=await navigator.mediaDevices.getDisplayMedia({audio:false,video:{frameRate:{ideal:30,max:30}}});stream.getVideoTracks()[0].onended=()=>{if(!stopping)window.output.failed('PowerPoint video veza je prekinuta.');};video.srcObject=stream;await video.play();video.requestVideoFrameCallback(()=>window.output.ready({width:video.videoWidth,height:video.videoHeight}));}catch(error){window.output.failed(error.message);}})();
}
addEventListener('beforeunload',()=>{stopping=true;stream?.getTracks().forEach(t=>t.stop());});
// The next presentation is starting: hold the last frame on screen and stop capturing.
// Windows: a newly shown canvas can reach the screen black for a few frames, so
// it is laid under the paused video and the video goes once the canvas is drawn.
const frames=count=>new Promise(done=>{const tick=()=>--count?requestAnimationFrame(tick):done();requestAnimationFrame(tick);});
window.output.onFreeze(async()=>{frozen=true;pending=null;stopping=true;
 if(!native&&video.videoWidth){canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d',{alpha:false}).drawImage(video,0,0);
  if(new URLSearchParams(location.search).get('platform')==='win32'){video.pause();canvas.classList.add('over');canvas.hidden=false;await frames(3);}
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
