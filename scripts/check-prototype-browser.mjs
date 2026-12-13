import { chromium, webkit } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chooseField } from './material-select-fixture.mjs';

const output = process.env.CAC_QA_CAPTURE;
if (output) await mkdir(output,{recursive:true});
for (const engine of [chromium,webkit]) {
  const browser = await engine.launch(engine === chromium ? {channel:'chrome'} : {});
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},hasTouch:true,reducedMotion:'reduce'});
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror',e => { errors.push(e.message); console.log(e.message); });
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
    const font = process.env.CAC_QA_ROBOTO_FLEX_TTF;
    if (font) await page.route('**/test.ttf',r=>r.fulfill({path:font}));
    const shot = async name => {
      if (output) await page.screenshot({path:output+'/'+engine.name()+'-'+name+'.png'});
    };
    const button = name => page.getByRole('button',{name,exact:true});
    const mode = name => page.getByRole('tab',{name,exact:true}).click();
    const board = page.locator('.graph-board');
    const nodes = page.locator('.graph-node');
    const node = i => nodes.nth(i);
    const pills = page.locator('.graph-pill');
    const center = async el => { const b=await el.boundingBox(); return [b.x+b.width/2,b.y+b.height/2]; };
    const saved = () => page.evaluate(()=>JSON.parse(localStorage.getItem('cac.saved-components.v1'))[0].project);
    const count = n => page.waitForFunction(n=>JSON.parse(localStorage.getItem('cac.saved-components.v1'))[0].project.interactionGraph?.connections.length===n,n);
    const drag = async (a,b,cancel=false) => {
      await page.mouse.move(...a); await page.mouse.down(); await page.mouse.move(...b,{steps:6});
      if (cancel) await page.keyboard.press('Escape');
      await page.mouse.up();
    };
    const connect = async (i,j,cancel=false) => drag(await center(node(i).locator('.graph-port')),await center(node(j)),cancel);
    try {
      await page.goto('http://127.0.0.1:4317/');
      await page.evaluate(async font=>{
        let face;
        if (font) {
          const {importLocalFont} = await import('/src/playground/localFontStore.ts');
          face=(await importLocalFont(new File([await (await fetch('/test.ttf')).blob()],'test.ttf'))).asset.font;
        }
        const project={schemaVersion:2,fileName:'Signal',motionEngine:'css',boardBackground:'#f3f5ff',
          layers:[{id:'label',kind:'text',visible:true,name:'Signal',text:'Signal',font:face,
            runs:[{id:'a',start:0,end:1,style:{fill:'#8244cf'}}],
            typography:{size:48,lineHeight:1.2,sizing:'auto-width',align:'center',letterSpacing:0,wrap:false}}],
          states:[{id:'rest',name:'Default',isBase:true,root:{},layers:{label:{width:160,height:64,fill:'#283881'}},interactions:[]}]};
        localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'test',project,updatedAt:1}]));
        localStorage.setItem('cac.active-component-id.v1','test');
      },!!font);
      await page.goto('http://127.0.0.1:4317/#playground');
      await page.reload();
      await page.getByLabel('Design variant').waitFor();
      assert.equal(await page.locator('.state-strip').count(),0);
      await shot('design');
      await mode('Prototype');
      await board.waitFor();
      await node(0).locator('[data-native-text]').first().waitFor();
      await page.waitForFunction(()=>document.fonts.status==='loaded');
      assert.equal(await nodes.count(),1);
      const c = await center(node(0));
      (await center(board)).forEach((v,i)=>assert.ok(Math.abs(v-c[i])<2));
      if (font) await page.waitForFunction(()=>Array.from(document.fonts).some(face=>
        face.family.includes('CAC Local') && face.status==='loaded'));
      await shot('single');
      for(const [i,name] of [[1,'Hover'],[2,'Pressed']]){
        await button('Duplicate variant').click();
        await button('State '+(i+1)).click();
        const input=page.getByLabel('Variant name',{exact:true});
        await input.fill(name); await input.press('Enter');
      }
      await button('Start from Hover').click();
      await count(0);
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cac.saved-components.v1'))[0].project.interactionGraph?.startingVariantId !== 'rest');
      const initial=await saved();
      const [x,y]=await center(node(1));
      await drag([x,y],[x,y+114]);
      await page.waitForFunction(()=>Object.values(JSON.parse(localStorage.getItem('cac.saved-components.v1'))[0].project.interactionGraph.positions).some(p=>p.y>0));
      assert.deepEqual((await saved()).states,initial.states);
      await connect(0,1,true);
      assert.equal(await pills.count(),0);
      if (engine === chromium) {
        const touch = await page.context().newCDPSession(page);
        const [sx,sy] = await center(node(0).locator('.graph-port'));
        const [tx,ty] = await center(node(1));
        for (const [type,touchPoints] of [['touchStart',[{x:sx,y:sy}]],['touchMove',[{x:tx,y:ty}]],['touchEnd',[]]]) {
          await touch.send('Input.dispatchTouchEvent',{type,touchPoints});
        }
        await touch.detach();
      } else await connect(0,1);
      await pills.first().waitFor();
      await count(1);
      assert.equal((await saved()).interactionGraph.connections[0].trigger,'none');
      await shot('draft');
      await pills.first().click();
      await chooseField(page.getByLabel('Interaction trigger').last(),'while-hovering');
      for(const [i,j,t] of [[0,2,'on-click'],[1,0,'mouse-leave'],[1,2,'while-pressing']]){
        await connect(i,j);
        await chooseField(page.getByLabel('Interaction trigger').last(),t);
      }
      await count(4);
      await pills.filter({hasText:'Hover'}).click();
      await shot('branch');
      await page.locator('.interaction-card.is-open .danger').click();
      await count(3);
      await button('Undo (Ctrl+Z)').click(); await count(4);
      await button('Redo (Ctrl+Shift+Z)').click(); await count(3);
      await button('Undo (Ctrl+Z)').click(); await count(4);
      const before=await saved();
      const b=await board.boundingBox();
      await drag([b.x+50,b.y+40],[b.x+105,b.y+60]);
      await button('Zoom in').click(); await button('Zoom out').click();
      await button('Fit selected variant').click(); await button('Fit all variants').click();
      assert.deepEqual((await saved()).interactionGraph,before.interactionGraph);
      await node(1).dblclick();
      await page.getByLabel('Design variant').waitFor();
      await page.locator('.layer-panel .layer-row.child').first().click();
      await page.getByLabel('Rotation',{exact:true}).fill('18');
      await page.getByLabel('Rotation',{exact:true}).press('Enter');
      await mode('Prototype');
      await node(1).locator('[data-native-text]').first().waitFor();
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem('cac.saved-components.v1'))[0].project.states[1].layers.label?.rotation===18);
      assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(e=>e.name.startsWith('cac:compile')).length),0);
      await page.emulateMedia({colorScheme:'dark'});
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
      await shot('dark');
      await page.setViewportSize({width:820,height:960});
      await button('Fit all variants').tap();
      await shot('tablet');
      await page.setViewportSize({width:375,height:812});
      await button('Fit all variants').tap();
      await shot('phone');
      await button('Edit in Design').tap();
      await page.setViewportSize({width:1440,height:900});
      await page.reload(); await mode('Prototype');
      await pills.nth(3).waitFor();
      assert.deepEqual((await saved()).interactionGraph,before.interactionGraph);
      assert.equal((await saved()).states[1].layers.label.rotation,18);
      assert.equal((await saved()).motionEngine,'css');
      assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(e=>e.name.startsWith('cac:compile')).length),0);
      await node(2).click(); await button('Delete variant').click();
      await page.getByRole('dialog').getByRole('button',{name:'Delete',exact:true}).click();
      assert.equal(await nodes.count(),2);
      await button('Undo (Ctrl+Z)').click();
      assert.equal(await nodes.count(),3);
      assert.deepEqual(errors,[]);
      console.log(engine.name(),'graph passed');
    } catch(e) { await shot('failure'); throw e; }
  } finally { await browser.close(); }
}
