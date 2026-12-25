import assert from 'node:assert/strict';
import {preview} from 'vite';
import {chromium,webkit} from 'playwright-core';
const server=await preview({configFile:false,build:{outDir:'dist-mobile'},preview:{host:'127.0.0.1',port:4418,strictPort:true}});
try {
 for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  try {
   const page=await browser.newPage({hasTouch:true,viewport:{width:1180,height:820},reducedMotion:'reduce'});
   page.setDefaultTimeout(10000);
   page.on('pageerror',error=>console.error(error.message));
   await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
   const suffix=process.env.CAC_TEST_ASSET;
   if(suffix){
     const v='0.2.0-nightly.111',name='CAC-'+v+'-'+suffix;
     await page.route('https://api.github.com/**',r=>r.fulfill({headers:{'access-control-allow-origin':'*'},json:[
       {tag_name:'v'+v,prerelease:true,published_at:'2026-12-25T00:00:00Z',assets:[name,'mobile-revision.json','MOBILE-SHA256SUMS.txt'].map(name=>({name}))}
     ]}));
     await page.goto('http://127.0.0.1:4418/');
     await page.locator('.personalize-fab').click();
     await page.getByRole('tab',{name:'Settings'}).click();
     await page.getByText('No compatible release published.').waitFor();
     assert.equal(await page.locator('.desktop-promotion,.update-dot').count(),0);
     await page.getByRole('button',{name:'Nightly',exact:true}).click();
     await page.locator('.release-settings a[href$="'+name+'"]').waitFor();
     await page.reload();
     await page.locator('.update-banner a[href$="'+name+'"]').waitFor();
     assert.equal(await page.evaluate(()=>localStorage.getItem('cac.updateChannel')),'nightly');
     await page.evaluate(()=>localStorage.removeItem('cac.updateChannel'));
     await page.goto('about:blank');
   }
   await page.goto('http://127.0.0.1:4418/#playground');
   const board=page.locator('.artboard');
   await board.waitFor();
   await page.locator('.cac-startup').waitFor({state:'hidden'});
   const box=await board.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
   await page.keyboard.press('r');
   await page.mouse.move(x-100,y-70);await page.mouse.down();await page.mouse.move(x+20,y+30,{steps:5});await page.mouse.up();
   const shape=board.locator('[data-layer-kind=shape]').last();
   await shape.waitFor();
   await page.keyboard.press('Escape');
   await page.touchscreen.tap(x-40,y-20);
   await board.locator('.is-selected .handle-se').first().waitFor();
   const before=await shape.boundingBox();
   await board.evaluate((el,{x,y})=>{
    function touch(type,positions){
     const event=new Event(type,{bubbles:true});
     Object.defineProperty(event,'touches',{value:positions.map(dx=>({clientX:x+dx,clientY:y}))});
     el.dispatchEvent(event);
    }
    touch('touchstart',[-50,50]);
    touch('touchmove',[-70,130]);
    touch('touchend',[]);
   },{x,y});
   await page.waitForTimeout(300);
   const after=await shape.boundingBox();
   assert.ok(Math.abs(after.width-before.width*2)<2,'pinch scale');
   assert.ok(Math.abs(after.x-(x+2*(before.x-x)+30))<2,'midpoint translation');
   for(const [width,height] of [[1180,820],[820,1180]]){
    await page.setViewportSize({width,height});
    await page.waitForTimeout(300);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    console.log(engine.name(),width,await board.boundingBox());
   }
   await page.reload();
   await shape.waitFor();
  } finally {await browser.close()}
 }
} finally {server.httpServer.close()}
