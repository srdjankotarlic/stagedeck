const fs=require('node:fs');const path=require('node:path');const crypto=require('node:crypto');const AdmZip=require('adm-zip');
const root=path.join(__dirname,'..'),plugin=path.join(root,'plugin/com.stagedeck.presentations.sdPlugin');
const free=process.argv.includes('--free');
const name=free?'StageDeck Free':'StageDeck';
const uuid=free?'com.stagedeck.free.presentations':'com.stagedeck.presentations';
const out=path.join(root,'dist',free?'free':'');
const profileId=free?'1CB94915-6437-4D26-98F6-511F97032749':'7BFF6B54-87A8-4D2D-B0A5-FECED0B3D662',pageId='a5365633-6263-486b-92cb-88358e9e20b1',defaultId='329c7ec1-180b-42dc-b589-5e4abe02b920';
const manifest={Device:{Model:'20GAT9902',UUID:''},Name:name+' XL',Pages:{Current:pageId,Default:defaultId,Pages:[pageId]},Version:'3.0'};
const makeActions=()=>Object.fromEntries(Array.from({length:32},(_,i)=>[`${i%8},${Math.floor(i/8)}`,{ActionID:crypto.randomUUID(),LinkedTitle:true,Name:'Presentation',Settings:{slot:i},State:0,States:[{FontSize:10,ShowTitle:false,Title:'',TitleAlignment:'bottom'}],UUID:uuid+'.slot'}]));
const actions=makeActions();
const zip=new AdmZip();
for(const directory of [`${profileId}.sdProfile/`,`${profileId}.sdProfile/Profiles/`,`${profileId}.sdProfile/Profiles/${pageId.toUpperCase()}/`,`${profileId}.sdProfile/Profiles/${defaultId.toUpperCase()}/`])zip.addFile(directory,Buffer.alloc(0));
zip.addFile(`${profileId}.sdProfile/manifest.json`,Buffer.from(JSON.stringify(manifest)));zip.addFile(`${profileId}.sdProfile/Profiles/${pageId.toUpperCase()}/manifest.json`,Buffer.from(JSON.stringify({Controllers:[{Actions:actions,Type:'Keypad'}],Icon:'',Name:''})));
zip.addFile(`${profileId}.sdProfile/Profiles/${defaultId.toUpperCase()}/manifest.json`,Buffer.from(JSON.stringify({Controllers:[{Actions:makeActions(),Type:'Keypad'}],Icon:'',Name:''})));
fs.mkdirSync(out,{recursive:true});
const profileName=name+' XL.streamDeckProfile';
zip.writeZip(path.join(out,profileName));
// The plugin is standalone; it must not depend on the app's node_modules.

const {execFileSync}=require('node:child_process');
const staged=path.join(out,'plugin',uuid+'.sdPlugin');
fs.rmSync(path.dirname(staged),{recursive:true,force:true});fs.mkdirSync(path.dirname(staged),{recursive:true});fs.cpSync(plugin,staged,{recursive:true});
fs.mkdirSync(path.join(staged,'node_modules'),{recursive:true});
fs.cpSync(path.dirname(require.resolve('ws/package.json')),path.join(staged,'node_modules/ws'),{recursive:true});
fs.rmSync(path.join(staged,'profiles'),{recursive:true,force:true});
fs.mkdirSync(path.join(staged,'profiles'));
fs.copyFileSync(path.join(out,profileName),path.join(staged,'profiles',profileName));
const settings=JSON.parse(fs.readFileSync(path.join(staged,'manifest.json'),'utf8'));
if(free){
 // The bundled JS bridge runs on both platforms via Stream Deck's Node runtime.
 settings.UUID=uuid;
 settings.Name=settings.Category=name;
 settings.Actions[0].UUID=uuid+'.slot';
 settings.Profiles[0].Name='profiles/'+name+' XL';
 fs.rmSync(path.join(staged,'windows'),{recursive:true,force:true});
 const source=path.join(staged,'plugin.cjs');
 fs.writeFileSync(source,fs.readFileSync(source,'utf8').replaceAll('StageDeck',name));
}else if(process.platform==='win32'){
 settings.CodePath=settings.CodePathWin;delete settings.Nodejs;
 settings.OS=settings.OS.filter(os=>os.Platform==='windows');
 fs.rmSync(path.join(staged,'node_modules'),{recursive:true,force:true});
}else{
 settings.OS=settings.OS.filter(os=>os.Platform==='mac');
 fs.rmSync(path.join(staged,'windows'),{recursive:true,force:true});
}
delete settings.CodePathWin;
fs.writeFileSync(path.join(staged,'manifest.json'),JSON.stringify(settings,null,2));
execFileSync(process.execPath,[path.join(root,'node_modules/@elgato/cli/bin/streamdeck.mjs'),'pack',staged,'--output',out,'--force','--no-update-check','--no-file-list'],{stdio:'inherit'});
console.log('Built standalone plugin and 32-key XL profile.');
