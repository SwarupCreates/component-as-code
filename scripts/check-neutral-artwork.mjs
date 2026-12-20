import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
for(const type of [chromium,webkit]){
 const browser=await type.launch(type===chromium?{channel:'chrome'}:{});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
  await page.goto('http://127.0.0.1:4317/#playground');
  const board=page.locator('.artboard');
  await board.waitFor();
  await page.locator('.cac-startup').waitFor({state:'hidden'});
  const box=await board.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  const click=(a,b)=>page.mouse.click(x+a,y+b);
  await page.keyboard.press('r');
  await page.mouse.move(x-190,y-80);await page.mouse.down();await page.mouse.move(x-50,y+30,{steps:4});await page.mouse.up();
  const rect=board.locator('[data-layer-kind=shape]').last();
  await rect.waitFor();
  const grip=board.locator('.is-selected .handle-se');
  const corner=await grip.boundingBox();
  const initial=(await rect.boundingBox()).width;
  await page.mouse.move(corner.x+4,corner.y+4);await page.mouse.down();await page.mouse.move(corner.x+24,corner.y+24,{steps:5});await page.mouse.up();
  assert.ok((await rect.boundingBox()).width>initial);
  await page.keyboard.press('p');
  for(const point of [[20,30],[80,-80],[160,30],[20,30]])await click(...point);
  const paths=board.locator('[data-layer-kind=path] .shape-vector-surface > path');
  await paths.first().waitFor();
  await page.keyboard.press('Escape');await page.keyboard.press('p');
  await click(-60,100);await click(120,110);await page.keyboard.press('Enter');
  await paths.nth(1).waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.save-status[data-save-status="saved"]').waitFor();
  await page.reload();await paths.nth(1).waitFor();
  const project=await page.evaluate(()=>JSON.parse(localStorage.getItem('cac.saved-components.v1')).find(e=>e.id===localStorage.getItem('cac.active-component-id.v1')).project);
  const data=project.states.find(s=>s.isBase).layers;
  const shape=project.layers.filter(l=>l.kind==='shape').at(-1);
  const [closed,open]=project.layers.filter(l=>l.kind==='path');
  for(const layer of [shape,closed]){
    const props=data[layer.id];
    assert.equal(props.fill.toUpperCase(),'#EEEEEE');assert.equal(props.stroke.toUpperCase(),'#000000');
    assert.equal(props.strokeWidth,layer===shape?2:3);
    assert.equal(props.effects?.length??0,0);assert.equal(props.opacity,1);
  }
  assert.equal(data[open.id].fillPaint.kind,'none');
  assert.deepEqual(await paths.first().evaluate(el=>[getComputedStyle(el).fill,getComputedStyle(el).stroke]),['rgb(238, 238, 238)','rgb(0, 0, 0)']);
  if(process.env.CAC_QA_CAPTURE)await board.screenshot({path:process.env.CAC_QA_CAPTURE+'/'+type.name()+'-neutral.png'});
  console.log(type.name(),'neutral rectangle, resize, closed and open vectors, rendered paint and reload passed');
 }finally{await browser.close();}
}
