import { checkRenderedSymbols, officialSymbols } from './symbol-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
import { chooseField, fieldValue } from './material-select-fixture.mjs';

const output = process.env.CAC_QA_CAPTURE;
if (output) await mkdir(output, { recursive: true });
const transition = { animation: 'smart-animate', easing: 'bouncy', durationMs: 550, delayMs: 75,
  spring: { stiffness: 600, damping: 15, mass: 1 }, layerTiming: { label: { opacity: { durationMs: 123 } } } };
const states = ['Rest', 'Hover', 'Pressed'].map((id,i) => ({
  id, name: id, isBase: !i, root: {}, layers: { label: {
    width: 160, height: 60, rotation: i*4, textTypography: { size: 32+i*6 },
    textRuns: [{ id:'color',start:0,end:3,style:{ fill:['#46409b','#0e7357','#c92a64'][i] } }],
  } }, interactions: i ? [] : ['while-hovering','on-click'].map((trigger,n) => ({
    id: 'rule'+n, trigger, action: 'change-to', destinationStateId: n ? 'Pressed':'Hover', transition,
  })),
}));
const project = { schemaVersion:2, fileName:'Modes', motionEngine:'animejs', states, boardBackground:'#f5f4ff',
  layers:[{id:'label',kind:'text',name:'Label',visible:true,text:'CAC',typography:{
    size:42,lineHeight:1.2,wrap:false,sizing:'auto-width',align:'center',letterSpacing:0,
  }}] };
const icons = { 'on-click':'ads_click','on-drag':'open_with','while-hovering':'arrow_selector_tool',
  'while-pressing':'touch_app','key-gamepad':'keyboard','mouse-enter':'login','mouse-leave':'logout',
  'mouse-down':'arrow_downward','mouse-up':'arrow_upward','after-delay':'timer',none:'add' };
for (const engine of [chromium,webkit]) {
  const browser=await engine.launch(engine===chromium ? {channel:'chrome'} : {});
  const page=await browser.newPage({viewport:{width:1500,height:960},reducedMotion:'reduce'});
  page.setDefaultTimeout(7000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const shot=async name=>{
    if (output) await page.screenshot({path:output+'/'+engine.name()+'-'+name+'.png'});
  };
  const button=name=>page.getByRole('button',{name,exact:true});
  const field=name=>page.getByRole('combobox',{name,exact:true});
  const graph=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('cac.saved-components.v1')).find(e=>e.id==='a').project.interactionGraph);
  const waitCount=n=>page.waitForFunction(n=>JSON.parse(localStorage.getItem('cac.saved-components.v1')).find(e=>e.id==='a')
    .project.interactionGraph?.connections.length===n,n);
  const node=i=>page.locator('.graph-node').nth(i);
  const pill=id=>page.locator('[data-connection="'+id+'"]');
  const prototype=()=>page.getByRole('tab',{name:'Prototype',exact:true}).click();
  const trigger=field('Interaction trigger');
  const symbol=loc=>loc.locator('[data-symbol]').first().getAttribute('data-symbol');
  try {
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
    await page.addInitScript(project=>{
      if(localStorage.getItem('cac.saved-components.v1')) return;
      localStorage.setItem('cac.saved-components.v1',JSON.stringify([
        {id:'a',project,updatedAt:2},{id:'b',project:{...project,fileName:'Alternate',motionEngine:'css'},updatedAt:1},
      ]));
      localStorage.setItem('cac.active-component-id.v1','a');
    },project);
    await page.goto('http://127.0.0.1:4317/#playground');
    await prototype();
    await pill('rule0').click();
    await page.evaluate(()=>document.fonts.ready);
    await checkRenderedSymbols(page,officialSymbols);
    await shot('light-icons');
    await trigger.click();
    for(const [key,sym] of Object.entries(icons)) {
      const option=page.locator('[role=listbox] [data-option-value="'+key+'"]');
      assert.equal(await symbol(option),sym);
    }
    await shot('trigger-menu');
    await trigger.press('Escape');
    for(const [key,sym] of Object.entries(icons)) {
      await chooseField(trigger,key);
      assert.equal(await symbol(pill('rule0')),sym);
      assert.equal(await symbol(trigger),sym);
      assert.equal(await symbol(page.locator('.interaction-card.is-open .interaction-summary-btn')),sym);
      if(key==='key-gamepad'){
        await chooseField(field('Gamepad button binding'),'0');
        assert.equal(await symbol(pill('rule0')),'sports_esports');
        assert.equal(await symbol(trigger),'sports_esports');
      }
    }
    await chooseField(trigger,'while-hovering');
    await field('Interaction action').click();
    for (const [key,sym] of Object.entries({'change-to':'swap_horiz',back:'arrow_back','play-pause':'play_pause','open-link':'open_in_new',none:'remove'}))
      assert.equal(await symbol(page.locator('[role=listbox] [data-option-value="'+key+'"]')),sym);
    await shot('action-menu');
    await field('Interaction action').press('Escape');
    await button('Duplicate variant').click();
    await waitCount(4);
    assert.deepEqual(await node(3).locator('[data-native-text]').first().innerHTML(),
      await node(0).locator('[data-native-text]').first().innerHTML());
    const duplicated=await graph();
    const copy=duplicated.connections[2];
    assert.deepEqual(duplicated.connections.map(c=>c.destinationStateId),['Hover','Pressed','Hover','Pressed']);
    assert.notEqual(copy.id,'rule0');
    assert.deepEqual(copy.transition,duplicated.connections[0].transition);
    await shot('duplicate');
    await button('Undo (Ctrl+Z)').click(); await waitCount(2);
    assert.equal(await page.locator('.graph-node').count(),3);
    await button('Redo (Ctrl+Shift+Z)').click(); await waitCount(4);
    assert.deepEqual(await graph(),duplicated);
    await pill(copy.id).click();
    await chooseField(trigger,'while-pressing');
    await pill(duplicated.connections[3].id).click();
    await chooseField(trigger,'on-drag');
    await page.waitForFunction(()=>document.querySelectorAll('.graph-pill [data-symbol=open_with]').length===1);
    await button('Zoom in').click();
    await shot('press-drag');
    await button('Fit all variants').click();
    await node(1).click();
    await button('Add interaction').click(); await waitCount(5);
    const draft=(await graph()).connections.at(-1);
    assert.equal(draft.trigger,'none');
    assert.equal(draft.suggestedTrigger,'while-hovering');
    assert.equal(await fieldValue(field('Transition easing')),'bouncy');
    await shot('suggested');
    await button('Apply Hover').click();
    assert.equal(await symbol(pill(draft.id)),'arrow_selector_tool');
    const start=await node(2).locator('.graph-port').boundingBox();
    const dest=await node(0).boundingBox();
    await page.mouse.move(start.x+start.width/2,start.y+start.height/2);
    await page.mouse.down(); await page.mouse.move(dest.x+dest.width/2,dest.y+dest.height/2,{steps:8}); await page.mouse.up();
    await waitCount(6);
    const drawn=(await graph()).connections.at(-1);
    assert.equal(drawn.destinationStateId,'Rest');
    assert.equal(drawn.suggestedTrigger,'while-hovering');
    await button('Apply Hover').click();
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
    await shot('dark-icons');
    await button('Personalize theme').click();
    await button('Create custom theme').click();
    await page.getByLabel('Theme name',{exact:true}).fill('Violet');
    const color=page.getByLabel('Primary seed hex value',{exact:true});
    await color.fill('#7b38cb'); await color.press('Enter');
    await button('Apply').click();
    await page.waitForFunction(()=>document.documentElement.dataset.palette.startsWith('custom:'));
    await button('Close personalization panel').click();
    await shot('custom-icons');
    const saved=await graph();
    assert.equal(saved.connections.find(c=>c.id===drawn.id).trigger,'while-hovering');
    assert.deepEqual(saved.connections.find(c=>c.id==='rule0'),duplicated.connections[0]);
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(m=>m.name.startsWith('cac:compile')).length),0);
    await button('My Files').click(); await button('Open Alternate').click();
    await page.getByLabel('Design variant',{exact:true}).waitFor();
    await button('My Files').click(); await button('Open Modes').click();
    await page.waitForFunction(()=>localStorage.getItem('cac.active-component-id.v1')==='a');
    await page.reload(); await prototype(); await pill(copy.id).waitFor();
    assert.deepEqual(await graph(),saved);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('cac.saved-components.v1')).find(e=>e.id==='a').project.motionEngine),'animejs');
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'INT-01C icons, independent duplication, defaults, history, switching, reload, themes, zero compiles passed');
  } catch(e) { await shot('c-failure'); throw e; }
  finally { await browser.close(); }
}
