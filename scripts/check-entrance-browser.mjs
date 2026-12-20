import { chromium, webkit } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const origin=process.env.CAC_ENTRANCE_ORIGIN ?? 'http://127.0.0.1:4317/';
const folder=process.env.CAC_QA_CAPTURE;
if(folder) await mkdir(folder,{recursive:true});
for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  try {
    const page=await browser.newPage({viewport:{width:1440,height:960},colorScheme:'light',hasTouch:true});
    page.setDefaultTimeout(7500);
    await page.route(url=>url.hostname!=='127.0.0.1',r=>r.abort());
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const button=name=>page.getByRole('button',{name,exact:true});
    const board=page.locator('.artboard');
    const layer=board.locator('[data-layer-kind=text]');
    const shot=async name=>{if(folder)await page.screenshot({path:folder+'/'+engine.name()+'-'+name+'.png'});};
    const frames=async(name,duration)=>{
      const start=Date.now();
      do {
        await shot(name+'-'+(Date.now()-start));
        await page.waitForTimeout(85);
      }while(Date.now()-start<duration);
      await shot(name+'-final');
    };
    await page.addInitScript(()=>{
      if(!localStorage.getItem('cac.saved-components.v1')){
        const projects=['Alpha','Beta'].map((id,i)=>({id,updatedAt:i+1,project:{
          fileName:id,motionEngine:'css',schemaVersion:2,
          layers:[{id:'text',kind:'text',name:'Label',visible:true,text:id}],
          states:[{id:'base',isBase:true,name:'Default',root:{},layers:{}}]
        }}));
        localStorage.setItem('cac.saved-components.v1',JSON.stringify(projects));
        localStorage.setItem('cac.active-component-id.v1','Alpha');
      }
      window.log=[];
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(...args){
        const a=animate.apply(this,args);
        const entry={name:this.classList[0],start:performance.now(),delay:args[1]?.delay};
        queueMicrotask(()=>{if(a.id==='cac-enter')window.log.push(entry);});
        a.addEventListener('finish',()=>{
          entry.end=performance.now();
          entry.delay=a.effect.getTiming().delay;
          entry.active=a.startTime+entry.delay;
        });
        a.addEventListener('cancel',()=>entry.cancelled=true);
        return a;
      };
    });
    const records=()=>page.evaluate(()=>window.log);
    const report=async(name,first,last)=>{
      const list=await records();
      const a=list.find(x=>x.name===first),b=list.filter(x=>x.name===last).at(-1);
      console.log(engine.name(),name,JSON.stringify(list.map(x=>[x.name,Math.round(x.start),Math.round(x.delay),Math.round(x.end||0)])));
      assert.ok(a && b?.end && list.every(x=>!x.cancelled));
      console.log(name,'ms',Math.round(b.end-a.start),'artwork ms',last==='artwork-presentation'?Math.round(b.end-b.active):'-');
      await page.evaluate(()=>window.log=[]);
    };
    const noReplay=async()=>assert.deepEqual(await records(),[]);
    const noCompile=async()=>assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(m=>m.name.startsWith('cac:compile:')).length),0);
    await page.goto(origin+'#library',{waitUntil:'domcontentloaded'});
    await page.locator('.cac-startup').waitFor();
    await frames('library',2600);
    await report('Library','hero','lib-card');
    const search=page.getByRole('searchbox');
    await search.fill('lantern');assert.equal(await page.locator('.lib-card').count(),1);
    await search.fill('');await noReplay();
    const saved=()=>page.evaluate(()=>localStorage.getItem('cac.saved-components.v1'));
    const snapshot=await saved();
    await page.locator('.nav-playground').first().click();
    await board.waitFor();
    const box=await board.boundingBox();
    await frames('workspace',1250);
    assert.deepEqual(await board.boundingBox(),box);
    const order=(await records()).map(x=>x.name);
    assert.deepEqual(order,['artboard','workbar','left-sidebar','inspector','canvas-hud','editor-floating-toolbar-anchor','artwork-presentation']);
    await report('Playground','artboard','artwork-presentation');
    await noCompile();
    assert.equal(await saved(),snapshot);
    const original=await layer.boundingBox();
    assert.ok(await button('Undo (Ctrl+Z)').isDisabled());
    for(const width of [240,260,280,300,320,375]){
      await page.locator('.workbody').evaluate((el,w)=>el.style.gridTemplateColumns='240px minmax(0,1fr) '+w+'px',width);
      const inspector=page.locator('.inspector');
      assert.equal((await inspector.boundingBox()).width,width);
      assert.ok(await inspector.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await page.locator('.workbody').evaluate(el=>el.style.removeProperty('grid-template-columns'));
    await button('My Files').click();await button('Open Beta').click();
    await shot('switch-loading');
    await board.getByText('Beta',{exact:true}).waitFor();
    await frames('switch',650);
    assert.deepEqual((await records()).map(x=>x.name),['artwork-presentation']);
    await report('switch','artwork-presentation','artwork-presentation');
    await button('Preview').click();await button('Design').click();
    await page.getByRole('tab',{name:'Prototype',exact:true}).click();
    await page.locator('.graph-board').waitFor();
    await page.getByRole('tab',{name:'Design',exact:true}).click();
    await layer.dblclick();
    const editor=page.getByRole('textbox',{name:'Canvas text'});
    await editor.fill('Edited');
    await editor.press('Control+Enter');
    await editor.waitFor({state:'hidden'});
    await board.getByText('Edited',{exact:true}).waitFor();
    const before=await layer.boundingBox();
    const x=before.x+before.width/2,y=before.y+before.height/2;
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+60,y+40,{steps:8});await page.mouse.up();
    const after=await layer.boundingBox();
    assert.ok(Math.abs(after.x-before.x-60)<1 && Math.abs(after.y-before.y-40)<1,JSON.stringify({before,after}));
    const corner=await page.locator('.artboard .is-selected .handle-se').boundingBox();
    assert.ok(corner);
    await page.mouse.move(corner.x+4,corner.y+4);await page.mouse.down();
    await page.mouse.move(corner.x+34,corner.y+34,{steps:5});await page.mouse.up();
    assert.ok((await layer.boundingBox()).width>after.width);
    await button('Undo (Ctrl+Z)').click();
    await button('Redo (Ctrl+Shift+Z)').click();
    await noReplay();await noCompile();
    await page.emulateMedia({colorScheme:'dark'});
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('.cac-startup').waitFor();
    await frames('direct',2900);
    await report('direct','artboard','artwork-presentation');
    await button('Personalize theme').click();await button('Create custom theme').click();
    await page.getByLabel('Primary seed hex value',{exact:true}).fill('#934e89');
    await button('Apply').click();await page.waitForFunction(()=>document.documentElement.dataset.palette.startsWith('custom:'));
    await noReplay();
    await page.setViewportSize({width:820,height:900});
    await page.evaluate(()=>location.hash='library');
    await page.locator('.hero').waitFor();await frames('tablet',1100);
    await page.evaluate(()=>location.hash='playground');await board.waitFor();
    await frames('tablet-board',1200);
    await page.evaluate(()=>location.hash='library');
    await page.locator('.hero').waitFor();
    await page.evaluate(()=>location.hash='playground');
    await board.waitFor();
    await page.evaluate(()=>location.hash='library');
    await page.locator('.hero').waitFor();
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.evaluate(()=>window.log=[]);
    for(const width of [240,260,280,300,320,375]){
      await page.setViewportSize({width,height:800});
      await page.evaluate(()=>location.hash='playground');await board.waitFor();
      await page.waitForFunction(w=>innerWidth===w,width);
      const layout=await page.evaluate(async()=>{
        await new Promise(requestAnimationFrame);
        return {width:innerWidth,scroll:document.documentElement.scrollWidth};
      });
      assert.ok(layout.scroll<=width,JSON.stringify(layout));
      if(width===375)await frames('reduced',450);
      await page.evaluate(()=>location.hash='library');await page.locator('.hero').waitFor();
    }
    await noReplay();
    await page.setViewportSize({width:1440,height:960});
    await page.evaluate(()=>location.hash='playground');await board.waitFor();
    await button('My Files').click();await button('Open Alpha').click();
    await board.getByText('Alpha',{exact:true}).waitFor();
    assert.deepEqual(await layer.boundingBox(),original);
    await noReplay();await noCompile();
    await button('Zoom in').tap();
    await page.locator('.zoom-hud-pct').getByText('125%').or(page.getByLabel('Zoom level 125%')).first().waitFor();
    assert.ok((await layer.boundingBox()).width>original.width);
    await button('Zoom out').tap();
    await noReplay();
    await page.emulateMedia({reducedMotion:'no-preference'});
    await button('New component').click();await button('Create component').click();
    await page.locator('.project-engine-dialog').waitFor({state:'hidden'});
    assert.equal(await board.locator('[data-layer-kind]').count(),0);
    await noReplay();
    await button('Pen Tool (P)').click();
    for(const [dx,dy] of [[-80,-40],[0,40],[80,-40]])await page.mouse.click(box.x+box.width/2+dx,box.y+box.height/2+dy);
    await page.keyboard.press('Enter');
    await board.locator('[data-layer-kind=path]').waitFor();
    await noReplay();await noCompile();assert.deepEqual(errors,[]);
    console.log(engine.name(),'passed');
  } finally {await browser.close();}
}
