import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
import { createServer, preview, build } from 'vite';
import { buildStarter } from './build-starter.mjs';

const origin = 'http://127.0.0.1:4317/';
const out = process.env.CAC_QA_CAPTURE;
if (out) await mkdir(out,{ recursive:true });
const server = await createServer({appType:'custom', optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false}});
const load = name => server.ssrLoadModule('/src/'+name+'.ts');
const { migrateGraph, setStartingVariant } = await load('playground/interactionGraph');
const { createShapeDefaults } = await load('playground/defaults');
const { createPullCordLanternProject } = await load('library/templates/lanternTemplate');
const { generateComponentCode } = await load('playground/codegen');
const { createStarterZip } = await load('playground/starterZip');
const lantern = migrateGraph(createPullCordLanternProject());
const states = ['active','rest','over','pressed','timer','loopA','loopB','reverse','done'].map((id,i)=>({
  id,name:id,isBase:i===0,root:{},layers:{card:i===0?createShapeDefaults():{opacity:[1,.95,.25,.4,.5,.6,.7,.8,.9][i]}},interactions:[],
}));
function add(from,trigger,to,extra={}) {
  const interactions=states.find(s=>s.id===from).interactions;
  interactions.push({id:from+'-'+interactions.length,trigger,action:'change-to',
    ...(to?{destinationStateId:to}:{}),transition:{animation:'smart-animate',durationMs:300,easing:'linear'},...extra});
}
const key=(from,k,to,extra)=>add(from,'key-gamepad',to,{key:k,...extra});
add('rest','while-hovering','over');
add('rest','while-hovering','done');
add('rest','while-pressing','pressed');
add('rest','on-click','active');
add('rest','on-click','done');
add('pressed','on-drag','done');
add('over','on-click','active');
add('active','on-click','done',{transition:{animation:'smart-animate',durationMs:300,easing:'quick'}});
add('done','on-click','rest');
key('active','b',null,{action:'back'});
key('rest','b',null,{action:'back'});
key('rest','t','timer');
key('rest','d','done',{transition:{animation:'instant',durationMs:0,easing:'quick',delayMs:160}});
key('rest','x','loopA');
key('rest','s','rest');
key('rest','o',null,{action:'open-link',url:'https://example.org/'});
key('rest','u',null,{action:'open-link',url:'javascript:void(0)'});
key('rest','r','reverse',{gamepadButton:1});
add('reverse','mouse-leave','rest');
add('reverse','mouse-enter','active');
add('reverse','while-hovering','done');
add('done','mouse-leave','rest');
add('reverse','mouse-down','pressed');
add('pressed','mouse-up','rest');
add('timer','after-delay','done',{delayMs:220});
add('timer','on-click','rest');
key('timer','p',null,{action:'play-pause'});
add('loopA','after-delay','loopB',{delayMs:0});
add('loopB','after-delay','loopA',{delayMs:0});
const graph=setStartingVariant(migrateGraph({fileName:'GraphFixture',states,layers:[{id:'card',kind:'shape',name:'Card',visible:true}]}),'rest');
const browsers = [];
const servers = [];
async function serve(root){
  const app=await preview({root,logLevel:'error',preview:{port:0,host:'127.0.0.1'}});
  servers.push(app);
  return 'http://127.0.0.1:'+app.httpServer.address().port+'/';
}
async function open(browser,url,project,reduce=false) {
  const page=await browser.newPage({viewport:{width:1400,height:900},reducedMotion:reduce?'reduce':'no-preference'});
  page.setDefaultTimeout(4500);
  const errors=[],warnings=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.text().includes('Stopped immediate')) warnings.push(m.text());});
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
  await page.addInitScript(project=>{
    // Make the simulated device available when playback registers its polling loop.
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[]});
    window.links=[];
    window.open=(...args)=>window.links.push(args);
    if(project){
      localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'fixture',updatedAt:1,project}]));
      localStorage.setItem('cac.active-component-id.v1','fixture');
    }
  },project);
  await page.goto(url);
  if(project) await page.getByRole('button',{name:'Preview',exact:true}).click();
  const button=page.locator(project?'.preview-hit':'[data-playback-state]').first();
  await button.waitFor();
  const state=async id=>{
    try { await page.waitForFunction(([sel,id])=>document.querySelector(sel)?.dataset.playbackState===id,
      [project?'.preview-hit':'[data-playback-state]',id]); }
    catch {throw Error('expected '+id+' got '+await button.getAttribute('data-playback-state')+JSON.stringify(errors));}
  };
  const event=(type,extra={})=>button.dispatchEvent(type,{pointerId:1,isPrimary:true,button:0,pointerType:'mouse',...extra});
  const click=()=>button.dispatchEvent('click',{detail:1});
  const shot=async label=>{if(out) await page.screenshot({path:out+'/'+browser.browserType().name()+'-'+label+'.png'});};
  const close=async()=>{
    assert.deepEqual(errors,[]);
    if(project) assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(m=>m.name.startsWith('cac:compile')).length),0);
    await page.close();
  };
  return {page,button,state,event,click,shot,close,warnings};
}

async function exercise(browser,url,project,label,reduce){
  console.log(browser.browserType().name(),label,reduce?'reduced':'motion');
  const {page,button,state,event,click,shot,close,warnings}=await open(browser,url,project,reduce);
  const press=k=>page.keyboard.press(k);
  const wait=ms=>page.waitForTimeout(ms);
  const opacity=()=>button.evaluate(el=>Math.min(...[...el.querySelectorAll('*')].map(n=>+getComputedStyle(n).opacity)));
  const settled=async value=>{
    for(let i=0;i<50;i++){
      if(Math.abs(await opacity()-value)<.003) return;
      await wait(30);
    }
    throw Error('expected opacity '+value+' got '+await opacity()+' '+(await button.innerHTML()).slice(0,550));
  };
  await state('rest'); await settled(.95);
  await press('b'); await state('rest');
  await press('r'); await event('pointerover'); await state('done');
  await event('pointerout'); await state('rest'); await settled(.95);
  const start=Date.now();
  await event('pointerover'); await state('over');
  if(!reduce){
    await wait(110);
    const mid=await opacity();
    assert.ok(mid>.25 && mid<.95,'intermediate opacity '+mid);
    if (out) await page.screenshot({path:out+'/'+browser.browserType().name()+'-'+label+'-interrupted.png'});
  }
  await event('pointerout'); await state('rest');
  await event('pointerover'); await state('over'); await settled(.25);
  console.log('interruption sequence ms',Date.now()-start);
  await shot(label+'-hover');
  await click(); await state('active'); await settled(1);
  await click(); await state('done'); await settled(.9);
  await shot(label+'-done');
  await click(); await state('rest');
  await event('pointerover',{pointerType:'touch'}); await state('rest');
  await event('pointerdown'); await state('pressed');
  await event('pointerup'); await state('rest'); await click(); await state('rest');
  await event('pointerdown'); await state('pressed');
  await event('pointercancel'); await state('rest');
  await event('pointerdown'); await state('pressed');
  await page.evaluate(()=>window.dispatchEvent(new PointerEvent('pointerup',{pointerId:1})));
  await state('rest');
  await event('pointerdown'); await event('lostpointercapture'); await state('rest');
  await event('pointerdown'); await state('pressed');
  await event('pointermove',{clientX:40}); await state('done'); await event('pointerup'); await click(); await state('done');
  await button.dispatchEvent('click'); await state('rest');
  await press('r'); await state('reverse'); await event('pointerout'); await state('rest');
  await page.evaluate(()=>Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[{index:0,buttons:[{pressed:false},{pressed:true}]}]}));
  await state('reverse');
  await event('pointerdown'); await state('pressed'); await event('pointerup'); await state('rest');
  await wait(50); await state('rest');
  await press('s'); await state('rest');
  await press('o'); await press('u');
  assert.deepEqual(await page.evaluate(()=>window.links),[['https://example.org/','_blank','noopener,noreferrer']]);
  await press('d'); await press('t'); await state('timer');
  await press('p'); await wait(275); await state('timer');
  await press('p'); await state('done'); await button.dispatchEvent('click'); await state('rest');
  await press('t'); await state('timer'); await click(); await wait(260); await state('rest');
  await button.dispatchEvent('click'); await state('active'); await press('b'); await state('rest');
  const stopped=page.waitForEvent('console',{predicate:m=>m.text().includes('Stopped immediate')});
  await press('x'); await stopped; await wait(60); assert.equal(warnings.length,1);
  await close();
}
try {
  for(const type of [chromium,webkit]) browsers.push(await type.launch(type===chromium?{channel:'chrome'}:{}));
  for(const browser of browsers){
    const probe=await browser.newPage();
    await probe.route(origin+'probe.html',route=>route.fulfill({contentType:'text/html',body:'<main></main>'}));
    await probe.goto(origin+'probe.html');
    const metrics=await probe.evaluate(async()=> (await import('/scripts/playback-lifecycle.mjs')).lifecycle());
    console.log(browser.browserType().name(),'cleanup',metrics);
    assert.deepEqual(metrics,{disabled:[0,0,0,0],pending:[4,2,1,0],switched:['b',3,0,0,0],restarted:'a',unmounted:[0,0,0,0]});
    await probe.close();
  }
  for(const engine of ['framer-motion','animejs','css']){
    const project={...graph,motionEngine:engine};
    await Promise.all(browsers.map(async browser=>{
      await exercise(browser,origin+'#playground',project,engine+'-preview',false);
      const {page,button,state,shot,close}=await open(browser,origin+'#playground',{...lantern,motionEngine:engine},true);
      const [off,lit,a,b]=lantern.states.map(s=>s.id);
      await state(off);
      const bounds=await button.boundingBox();
      await page.mouse.move(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
      for(const [held,target] of [[a,lit],[b,off]]){
        await page.mouse.down(); await state(held); await shot(engine+'-'+held);
        await page.mouse.up(); await state(target); await shot(engine+'-'+target);
      }
      await close();
    }));
    for(const format of ['tsx','jsx']){
      const artifact=generateComponentCode(project,format);
      assert.ok(!artifact.code.includes('startingVariantId') && !artifact.code.includes('positions:'));
      const root=await buildStarter(Buffer.from(createStarterZip(artifact,format)),engine,format);
      const url=await serve(root);
      await Promise.all(browsers.map(browser=>exercise(browser,url,null,engine+'-'+format,format==='jsx')));
      if(format==='tsx'){
        const main=root+'/src/main.tsx';
        await writeFile(main,(await readFile(main,'utf8')).replace('<ExportedComponent />','<ExportedComponent /><ExportedComponent />'));
        await build({root,logLevel:'error',build:{outDir:'twins'}});
        const twin=await preview({root,logLevel:'error',build:{outDir:'twins'},preview:{port:0,host:'127.0.0.1'}});
        servers.push(twin);
        for(const browser of browsers){
          const {page,state,button,close}=await open(browser,'http://127.0.0.1:'+twin.httpServer.address().port+'/',null);
          await button.dispatchEvent('click'); await state('active');
          await page.keyboard.press('b'); await state('rest');
          await page.keyboard.press('r'); await state('reverse');
          assert.equal(await page.locator('[data-playback-state]').nth(1).getAttribute('data-playback-state'),'rest');
          await close();
        }
      }
    }
  }
  console.log('Graph playback passed');
} finally {
  await Promise.all(browsers.map(b=>b.close()));
  for(const app of servers) app.httpServer.close();
  await server.close();
}
