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
