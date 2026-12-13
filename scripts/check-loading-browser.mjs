import { chromium, webkit } from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {chooseField} from './material-select-fixture.mjs';
const origin='http://127.0.0.1:4317/';
const capture=process.env.CAC_QA_CAPTURE;
if(capture) await mkdir(capture,{recursive:true});
for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  const page=await browser.newPage({viewport:{width:1280,height:800},colorScheme:'light'});
  page.setDefaultTimeout(9000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const shot=async(name,element=page)=>{if(capture)await element.screenshot({path:capture+'/'+engine.name()+'-'+name+'.png'});};
  const button=name=>page.getByRole('button',{name,exact:true});
  const field=page.getByRole('combobox',{name:'Export engine'});
  const modal=page.locator('.export-modal');
  const ready=()=>modal.locator('.export-code-box[aria-busy=false]').waitFor();
  const marks=()=>page.evaluate(()=>performance.getEntriesByType('measure').filter(m=>m.name.startsWith('cac:compile:')).length);
  try{
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
    await page.route(origin+'probe.html',r=>r.fulfill({contentType:'text/html',body:'<main style="--md-sys-color-primary:#5354be;--md-sys-color-secondary-container:#e6e3ff;--md-sys-color-primary-container:#ddd9ff;--md-sys-color-on-primary-container:#332d83"></main>'}));
    await page.goto(origin+'probe.html');
    const result=await page.evaluate(async()=> (await import('/scripts/loading-fixture.mjs')).runFixture());
    console.log(engine.name(),JSON.stringify(result));
    assert.deepEqual(result.results,[2]);
    for(const {duration,status,elapsed,visible,launched} of result.data){
      assert.ok(launched<50);
      if(typeof duration==='number') assert.ok(visible && status==='success' && elapsed>=Math.max(duration,1000) && elapsed<Math.max(duration,1000)+500);
      else assert.ok(!visible && elapsed<300 && status===(duration==='error'?'error':'cancelled'));
    }
    await page.addStyleTag({content:'.sr-only{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}'});
    await shot('inventory',page.locator('main'));
    assert.equal(await page.getByRole('progressbar',{name:'Measured'}).getAttribute('aria-valuenow'),'70');
    const shape=page.locator('.material-loader path').nth(1);
    const samples=[];
    for(let i=0;i<10;i++){
      samples.push(await shape.evaluate(el=>el.getTotalLength()));
      await shot('frame-'+i,page.locator('.material-loader').nth(1));
      await page.waitForTimeout(195);
    }
    console.log(engine.name(),'outline lengths',samples.map(n=>n.toFixed(1)).join(','));
    assert.ok(new Set(samples).size>2,'actual outline morphs');
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('.material-loader animate').first().waitFor({state:'detached'});
    assert.equal(await page.locator('.material-loader svg').first().evaluate(el=>getComputedStyle(el).animationName),'none');
    await page.emulateMedia({reducedMotion:'no-preference'});
    const fontFile=process.env.CAC_QA_ROBOTO_FLEX_TTF;
    let face;
    if(fontFile){
      await page.route('**/fixture.ttf',route=>route.fulfill({path:fontFile}));
      face=await page.evaluate(async()=>{
        const {importLocalFont}=await import('/src/playground/localFontStore.ts');
        return (await importLocalFont(new File([await (await fetch('/fixture.ttf')).blob()],'fixture.ttf'))).asset.font;
      });
    }
    await page.addInitScript(face=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.copied=t}});
      if(localStorage.getItem('cac.saved-components.v1'))return;
      const projects=['Alpha','Beta','Gamma'].map((id,i)=>({id,updatedAt:i+1,project:{
        fileName:id,motionEngine:i===1?'css':'framer-motion',schemaVersion:2,
        layers:[{id:'text',kind:'text',name:'Label',visible:true,text:id,font:id==='Gamma'?face:undefined}],
        states:[{id:'base',isBase:true,name:'Default',root:{},layers:{}}]
      }}));
      localStorage.setItem('cac.saved-components.v1',JSON.stringify(projects));
      localStorage.setItem('cac.active-component-id.v1','Alpha');
    },face);
    await page.goto(origin+'#playground',{waitUntil:'domcontentloaded'});
    const boot=page.locator('.cac-startup');
    await boot.waitFor();await shot('startup');await boot.waitFor({state:'hidden'});
    await button('My Files').click();
    await button('Open Beta').click();
    await page.locator('.my-file-row .material-loader').waitFor();
    await shot('opening',page.locator('.my-files'));
    await button('Open Gamma').click();
    await page.waitForFunction(()=>localStorage.getItem('cac.active-component-id.v1')==='Gamma');
    await page.locator('.artboard').getByText('Gamma',{exact:true}).waitFor();
    if(face){
      await page.reload();
      await boot.waitFor({state:'hidden'});
      await page.waitForFunction(()=>document.querySelector('.artboard [data-native-text]')?.style.fontFamily.includes('CAC Local'));
    }
    await button('My Files').click();
    await button('Open Gamma').click();
    assert.equal(await page.locator('.my-file-row .material-loader').count(),0);
    await button('My Files').click(); await button('Change animation engine').click();
    const dialog=page.locator('.project-engine-dialog');
    await button('CSS').click();await button('Apply engine').click();
    await shot('conversion',dialog);
    await dialog.waitFor({state:'hidden'});
    await button('Undo (Ctrl+Z)').click(); await button('Redo (Ctrl+Shift+Z)').click();
    await button('Preview').click();
    await page.locator('[data-preview-engine=css]').waitFor();
    await button('Design').click();assert.equal(await marks(),0);
    await button('Export code').click();await modal.locator('.material-progress').waitFor();
    await shot('generation',modal);await ready();
    await chooseField(field,'animejs');await page.waitForTimeout(180);await shot('switch',modal);
    await chooseField(field,'framer-motion');await ready();
    const code=modal.locator('pre code');
    assert.match(await code.textContent(),/motion\/react/);
    await button('JSX').click();await ready();
    const count=await marks();
    const before=Date.now();await button('TSX').click();
    assert.equal(await modal.locator('.export-generation-status').count(),0);
    await ready();
    console.log(engine.name(),'cached switch incl Playwright ms',Date.now()-before);
    assert.equal(await marks(),count);
    await button('Copy TSX').click();assert.equal(await page.evaluate(()=>window.copied),await code.textContent());
    const file=page.waitForEvent('download'); await button('Download TSX').click();
    assert.equal(await readFile(await (await file).path(),'utf8'),await code.textContent());
    const downloads=[];
    page.on('download',d=>downloads.push(d));
    if(face)await modal.getByRole('button',{name:/Include local fonts/}).click();
    const zip=button('Download ZIP');
    await zip.evaluate(b=>{b.click();b.click();});
    await modal.locator('.ring').waitFor();await shot('zip',modal);
    await modal.locator('.ring').waitFor({state:'hidden'});await page.waitForTimeout(300);
    assert.equal(downloads.length,1);
    assert.equal(downloads[0].suggestedFilename(),'Gamma-starter.zip');
    if(face){
      const archive=await readFile(await downloads[0].path());
      assert.ok(archive.includes(Buffer.from('public/fonts/manifest.json')));
      assert.ok(archive.includes(await readFile(fontFile)));
      console.log(engine.name(),'local font persisted and exact ZIP font bytes verified');
    }
    await button('Close export modal').click();
    await page.emulateMedia({colorScheme:'dark'});
    await page.setViewportSize({width:320,height:700});
    await button('New component').click();
    await button('Create component').evaluate(b=>{b.click();b.click();});
    await shot('creation',dialog);await dialog.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cac.saved-components.v1')).length),4);
    await page.reload({waitUntil:'domcontentloaded'});await boot.waitFor();await shot('startup-dark');await boot.waitFor({state:'hidden'});
    await page.setViewportSize({width:1280,height:800});
    await button('Personalize theme').click();await button('Create custom theme').click();
    await page.getByLabel('Theme name',{exact:true}).fill('Loading review');
    await page.getByLabel('Primary seed hex value',{exact:true}).fill('#934e89');
    await button('Apply').click();await page.waitForFunction(()=>document.documentElement.dataset.palette.startsWith('custom:'));
    await page.reload({waitUntil:'domcontentloaded'});await boot.waitFor();await shot('startup-custom');await boot.waitFor({state:'hidden'});
    await button('Export code').click();await modal.locator('.material-progress').waitFor();
    for(const width of [240,260,280,300,320,375]){
      await page.setViewportSize({width,height:700});
      assert.ok(await modal.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await shot('narrow-custom',modal);
    await button('Close export modal').click();
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'loading passed');
  } finally{await browser.close();}
}
