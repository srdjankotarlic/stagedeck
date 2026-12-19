const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {spawn}=require('node:child_process');const {WebSocketServer}=require('ws');
const waitFor=(test,ms=5000)=>new Promise((resolve,reject)=>{const start=Date.now();const timer=setInterval(()=>{if(test()){clearInterval(timer);resolve();}else if(Date.now()-start>ms){clearInterval(timer);reject(Error('Timed out'));}},20);});
for(const native of [false,true])test((native?'Windows native':'JavaScript')+' plugin registers, maps all XL coordinates, paints images and forwards presses',{skip:native&&process.platform!=='win32'},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'stagedeck-plugin-'));const sd=new WebSocketServer({port:0}),bridge=new WebSocketServer({port:0});
  await Promise.all([new Promise(r=>sd.on('listening',r)),new Promise(r=>bridge.on('listening',r))]);
  fs.writeFileSync(path.join(dir,'bridge.json'),JSON.stringify({port:bridge.address().port,token:'test-token'}));
  let registered=false,hello=false,command,sdClient;const events=[];
  sd.on('connection',socket=>{sdClient=socket;socket.on('message',raw=>{const m=JSON.parse(raw);events.push(m);if(m.event==='registerPlugin')registered=true;});});
  bridge.on('connection',(socket,req)=>{assert.ok(req.url.includes('test-token'));socket.on('message',raw=>{const m=JSON.parse(raw);if(m.type==='hello'){hello=true;socket.send(JSON.stringify({type:'keys',images:Array.from({length:32},(_,i)=>`image-${i}`)}));}if(m.type==='command')command=m;});});
  const child=spawn(native?path.join(__dirname,'../plugin/com.stagedeck.presentations.sdPlugin/windows/StageDeckPlugin.exe'):process.execPath,[...(native?[]:[path.join(__dirname,'../plugin/com.stagedeck.presentations.sdPlugin/plugin.cjs')]),'-port',String(sd.address().port),'-pluginUUID','test-plugin','-registerEvent','registerPlugin','-info',JSON.stringify({devices:[{id:'xl',type:2,name:'Stream Deck XL'}]})],{env:{...process.env,STAGEDECK_TEST_DATA:dir},stdio:'pipe'});
  t.after(()=>{child.kill();for(const c of sd.clients)c.terminate();for(const c of bridge.clients)c.terminate();sd.close();bridge.close();fs.rmSync(dir,{recursive:true,force:true});});
  await waitFor(()=>registered&&hello);
  sdClient.send(JSON.stringify({event:'sendToPlugin',context:'inspector',payload:{request:'language'}}));
  await waitFor(()=>events.some(m=>m.event==='sendToPropertyInspector'&&m.context==='inspector'&&m.payload.language==='en'));
  for(const c of bridge.clients)c.send(JSON.stringify({type:'state',state:{language:'sr'}}));
  await waitFor(()=>events.some(m=>m.event==='sendToPropertyInspector'&&m.context==='inspector'&&m.payload.language==='sr'));
  for(let i=0;i<32;i++)sdClient.send(JSON.stringify({event:'willAppear',context:'key-'+i,payload:{coordinates:{row:Math.floor(i/8),column:i%8},settings:{}}}));
  await waitFor(()=>Array.from({length:32},(_,i)=>events.some(m=>m.event==='setImage'&&m.context==='key-'+i&&m.payload.image==='image-'+i)).every(Boolean));
  sdClient.send(JSON.stringify({event:'willAppear',context:'last-key',payload:{coordinates:{row:3,column:7},settings:{}}}));
  await waitFor(()=>events.some(m=>m.event==='setImage'&&m.context==='last-key'&&m.payload.image==='image-31'));
  sdClient.send(JSON.stringify({event:'keyDown',context:'last-key',payload:{}}));await waitFor(()=>command);
  assert.equal(command.command,'toggle');assert.equal(command.payload.index,31);
  sdClient.send(JSON.stringify({event:'didReceiveSettings',context:'last-key',payload:{settings:{slot:4}}}));
  await waitFor(()=>events.some(m=>m.event==='setImage'&&m.payload.image==='image-4'));
});

test('the plugin finds the app that is open when the other one left its file behind',async t=>{
  const closed=fs.mkdtempSync(path.join(os.tmpdir(),'stagedeck-closed-')),open=fs.mkdtempSync(path.join(os.tmpdir(),'stagedeck-open-'));
  const sd=new WebSocketServer({port:0}),bridge=new WebSocketServer({port:0}),unused=new WebSocketServer({port:0});
  await Promise.all([sd,bridge,unused].map(server=>new Promise(r=>server.on('listening',r))));
  fs.writeFileSync(path.join(closed,'bridge.json'),JSON.stringify({port:unused.address().port,token:'old'}));await new Promise(r=>unused.close(r));
  fs.writeFileSync(path.join(open,'bridge.json'),JSON.stringify({port:bridge.address().port,token:'good'}));
  let hello=0;bridge.on('connection',socket=>socket.on('message',raw=>{if(JSON.parse(raw).type==='hello')hello++;}));
  const child=spawn(process.execPath,[path.join(__dirname,'../plugin/com.stagedeck.presentations.sdPlugin/plugin.cjs'),'-port',String(sd.address().port),'-pluginUUID','p','-registerEvent','registerPlugin','-info','{"devices":[]}'],{env:{...process.env,STAGEDECK_TEST_DATA:[closed,open].join(path.delimiter)},stdio:'ignore'});
  t.after(()=>{child.kill();for(const c of [...sd.clients,...bridge.clients])c.terminate();sd.close();bridge.close();for(const d of [closed,open])fs.rmSync(d,{recursive:true,force:true});});
  await waitFor(()=>hello===1);
});
