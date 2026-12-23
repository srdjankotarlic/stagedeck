const { _electron:electron, expect }=require('@playwright/test');
const { PDFDocument }=require('pdf-lib');
const assert=require('node:assert/strict');
const path=require('node:path'), fs=require('node:fs'), os=require('node:os');

(async()=>{
  const root=path.join(__dirname,'..');
  const data=fs.mkdtempSync(path.join(os.tmpdir(),'stagedeck-free-ui-'));
  const folder=path.join(data,'decks');
  fs.mkdirSync(folder);
  const pdf=await PDFDocument.create();
  pdf.addPage(); pdf.addPage();
  const paths=[];
  for(let i=1;i<=5;i++){
    const filename=path.join(folder,i+'.pdf');
    fs.writeFileSync(filename,await pdf.save());
    paths.push(filename);
  }
  const options={
    ...(process.env.STAGEDECK_TEST_EXE?{executablePath:process.env.STAGEDECK_TEST_EXE}:{args:[root,'--free']}),
    env:{...process.env,STAGEDECK_TEST_DATA:data,STAGEDECK_TEST_PORT:'49368',STAGEDECK_TEST_PRO_PORT:'49460'}
  };
  const app=await electron.launch(options);
  try {
    const page=await app.firstWindow();
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    const command=(name,payload)=>page.evaluate(([n,p])=>window.stage.command(n,p),[name,payload]);
    const state=()=>page.evaluate(()=>window.stage.getState());
    await page.waitForSelector('#edition');
    if (await page.locator('#close-setup').isVisible()) await page.locator('#close-setup').click();
    const start=await state();
    assert.equal(start.name,'StageDeck Trial');
    assert.equal(start.presentationLimit,1);
    assert.equal(start.free,true);
    assert.deepEqual(await command('import',{paths,index:31}),{ok:true,count:1,skipped:4});
    await expect(page.locator('#count')).toHaveText('1 / 1');
    await expect(page.locator('.slot:not(.empty)')).toHaveCount(1);
    assert.equal((await command('pick-files')).full,true);
    assert.equal((await command('move',{from:31,to:24})).ok,true);
    assert.equal((await command('import',{paths:[paths[4]],index:31})).skipped,1);
    await page.locator('#edition').click();
    await expect(page.locator('#upgrade-dialog')).toContainText('US$19.95');
    const out=path.join(root,'.test-output');
    fs.mkdirSync(out,{recursive:true});
    await page.screenshot({path:path.join(out,'free-upgrade.png')});
    // Intercept the external browser request; do not open checkout in this test.
    await app.evaluate(({shell})=>{shell.openExternal=async url=>{globalThis.testCheckout=url;};});
    await page.locator('#buy-pro').click();
    await expect.poll(()=>app.evaluate(()=>globalThis.testCheckout)).toBe('https://srdjankotarlic.itch.io/stagedeck/purchase');
    await app.evaluate(({dialog},file)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[file]});},paths[4]);
    assert.equal((await command('replace',{index:24})).count,1);
    assert.equal((await state()).current.slots[24].path,paths[4]);
    await command('remove',{index:24});
    assert.equal((await command('import',{paths:[paths[0]],index:31})).count,1);
    assert.equal((await command('event-new',{name:'Session two'})).full,true);
    await command('remove',{index:31});
    await app.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});},folder);
    assert.equal((await command('watch-folder')).skipped,4);
    await expect(page.locator('#count')).toHaveText('1 / 1');
    await command('unwatch');
    await command('language',{language:'sr'});
    await expect(page.locator('#edition')).toContainText('Uporedi izdanja');
    await command('language',{language:'en'});
    await page.screenshot({path:path.join(out,'free-grid.png')});
    assert.deepEqual(errors,[]);
    console.log('StageDeck Trial passed: one file, add, move, skip, replace, folder, EN/SR, upgrade and mocked checkout URL.');
  } finally {
    await app.close();
    fs.rmSync(data,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
