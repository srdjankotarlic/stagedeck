const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const {execFileSync}=require('node:child_process');
const root=path.join(__dirname,'..');const read=file=>fs.readFileSync(path.join(root,file));
const version=JSON.parse(read('package.json')).version;

test('app, Elgato plugin and Windows bundle installer declare the same version',()=>{
  assert.equal(JSON.parse(read('package-lock.json')).version,version);
  assert.equal(JSON.parse(read('plugin/com.stagedeck.presentations.sdPlugin/manifest.json')).Version,version+'.0');
  const installer=read('scripts/install-windows-bundle.ps1').toString('utf8');
  assert.match(installer,new RegExp(`^\\$expected='${version.replace(/\./g,'\\.')}'$`,'m'),'install-windows-bundle.ps1 must expect the package version');
  assert.doesNotMatch(installer.replace(/^\$expected=.*$/m,''),/\b\d+\.\d+\.\d+\b/,'version numbers in installer messages must come from $expected');
});

test('Windows PowerShell 5.1 reads every non-ASCII script as UTF-8 (BOM required)',()=>{
  const files=execFileSync('git',['ls-files','*.ps1'],{cwd:root,encoding:'utf8'}).split('\n').filter(Boolean);
  assert.ok(files.length>0);
  for(const file of files){
    const bytes=read(file);const bom=bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf;
    if(bytes.some(b=>b>0x7f))assert.ok(bom,`${file} contains non-ASCII text without a UTF-8 BOM`);
  }
});

test('Windows command wrappers keep CRLF line endings',()=>{
  const attributes=read('.gitattributes').toString('utf8');
  assert.match(attributes,/^\*\.cmd text eol=crlf$/m);
});
