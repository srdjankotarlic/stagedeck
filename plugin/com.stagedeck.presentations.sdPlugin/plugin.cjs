const fs=require('node:fs');const path=require('node:path');const os=require('node:os');const WebSocket=require('ws');
const args={};for(let i=2;i<process.argv.length;i+=2)args[process.argv[i]]=process.argv[i+1];
const contexts=new Map();let bridge,images=[],language='en',retry,inspector;
let info={};try{info=JSON.parse(args['-info']||'{}');}catch{}
const sd=new WebSocket(`ws://127.0.0.1:${args['-port']}`);
function send(event,context,payload){if(sd.readyState===WebSocket.OPEN)sd.send(JSON.stringify({event,context,payload}));}
function paint(context){const item=contexts.get(context);if(!item)return;const image=images[item.slot];if(image){send('setImage',context,{image,target:0});send('setTitle',context,{title:'',target:0});}else{send('setImage',context,{image:'images/key.png',target:0});send('setTitle',context,{title:bridge?.readyState===WebSocket.OPEN?`${language==='sr'?'Taster':'Key'} ${item.slot+1}`:language==='sr'?'Otvori\nStageDeck':'Open\nStageDeck',target:0});}}
function hello(){if(bridge?.readyState===WebSocket.OPEN)bridge.send(JSON.stringify({type:'hello',devices:(info.devices||[]).map(d=>({id:d.id,type:d.type,name:d.name}))}));}
// The app that is open gets the keys. The preview comes first: it is opened on purpose.
const support=process.platform==='darwin'?path.join(os.homedir(),'Library/Application Support'):process.env.APPDATA||path.join(os.homedir(),'AppData/Roaming');
const places=process.env.STAGEDECK_TEST_DATA?process.env.STAGEDECK_TEST_DATA.split(path.delimiter):['StageDeck Pro Preview','StageDeck'].map(name=>path.join(support,name));
let place=0;
function another(opened){place=opened?0:(place+1)%places.length;retry=setTimeout(connect,place&&!opened?0:2000);}
function connect(){
  clearTimeout(retry);let opened=false;
  const base=places[place];
  try{const config=JSON.parse(fs.readFileSync(path.join(base,'bridge.json'),'utf8'));bridge=new WebSocket(`ws://127.0.0.1:${config.port}/deck?token=${encodeURIComponent(config.token)}`);}catch{another(false);return;}
  bridge.on('open',()=>{opened=true;hello();});
  bridge.on('message',raw=>{try{const message=JSON.parse(raw.toString());if(message.type==='keys'){images=message.images;for(const context of contexts.keys())paint(context);}if(message.type==='state'){const next=message.state?.language==='sr'?'sr':'en';if(language!==next){language=next;if(inspector)send('sendToPropertyInspector',inspector,{language});if(!images.length)for(const context of contexts.keys())paint(context);}}if(message.type==='result'&&!message.ok&&message.id)send('showAlert',message.id,{});}catch{}});
  bridge.on('error',()=>{});
  bridge.on('close',()=>{images=[];for(const context of contexts.keys())paint(context);another(opened);});
}
sd.on('open',()=>{sd.send(JSON.stringify({event:args['-registerEvent'],uuid:args['-pluginUUID']}));connect();});
sd.on('message',raw=>{
  try{const msg=JSON.parse(raw.toString());
    if(msg.event==='willAppear'||msg.event==='didReceiveSettings'){
      const coordinates=msg.payload?.coordinates||contexts.get(msg.context)?.coordinates||{column:0,row:0};
      const configured=msg.payload?.settings?.slot;
      const slot=Number.isInteger(configured)&&configured>=0&&configured<32?configured:coordinates.row*8+coordinates.column;
      contexts.set(msg.context,{slot,coordinates});paint(msg.context);
    }
    if(msg.event==='propertyInspectorDidAppear'||(msg.event==='sendToPlugin'&&msg.payload?.request==='language')){inspector=msg.context;send('sendToPropertyInspector',inspector,{language});}
    if(msg.event==='propertyInspectorDidDisappear'&&msg.context===inspector)inspector=null;
    if(msg.event==='willDisappear')contexts.delete(msg.context);
    if(msg.event==='keyDown'){
      const item=contexts.get(msg.context);if(!item)return;
      if(bridge?.readyState===WebSocket.OPEN)bridge.send(JSON.stringify({type:'command',command:'toggle',payload:{index:item.slot},id:msg.context}));else send('showAlert',msg.context,{});
    }
    if(msg.event==='deviceDidConnect'){info.devices||=[];info.devices.push({id:msg.device,...msg.deviceInfo});hello();}
    if(msg.event==='deviceDidDisconnect'){info.devices=(info.devices||[]).filter(d=>d.id!==msg.device);hello();}
  }catch{}
});
sd.on('error',()=>{});sd.on('close',()=>process.exit(0));
