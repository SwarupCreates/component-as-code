import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
import { createServer, preview } from 'vite';
import { buildStarter } from './build-starter.mjs';
import { strictTsx } from './strict-typography-tsx.mjs';
import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseField } from './material-select-fixture.mjs';

const out=process.env.CAC_QA_CAPTURE;
if(out)await mkdir(out,{recursive:true});
const server=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false}});
const load=name=>server.ssrLoadModule('/src/playground/'+name+'.ts');
const {migrateGraph}=await load('interactionGraph');
const {createShapeDefaults}=await load('defaults');
const {compileProject}=await load('engineCompiler');
const {createStarterZip}=await load('starterZip');
const {normalizeProject}=await load('storage');
const layers=[],start={},end={};
const fx=(type,blur)=>({id:type,type,visible:true,x:12,y:8,opacity:1,color:'#ff0033',spread:1,blur});
function add(id,x,width,height,color,effects=[],opacity=1,shapeType='ellipse'){
  layers.push({id,name:id,kind:'shape',shapeType,visible:true});
  start[id]={...createShapeDefaults(),x,y:0,width,height,strokeWidth:0,cornerRadius:0,fill:color,
    fillPaint:{kind:'solid',color,opacity},effects};
}
add('inner',-195,110,110,'#0044ff',[fx('inner-shadow',10)]);
add('left',-36,72,140,'#000000',[],1,'rectangle');
add('right',36,72,140,'#ffffff',[],1,'rectangle');
add('glass',0,240,120,'#00ffff',[fx('background-blur',24)],.1);
add('soft',195,90,90,'#00aa55',[fx('layer-blur',14)]);
end.glass={effects:[fx('background-blur',4)]};
end.soft={effects:[fx('layer-blur',32)]};
end.inner={effects:[{...fx('inner-shadow',20),x:-16,color:'#ffee00'}]};
// Nested groups combine glyph and path silhouettes. Keep this second row outside the pixel probes.
layers.push({id:'outer',kind:'group',name:'Outer',childrenIds:['nested'],visible:true},
  {id:'nested',kind:'group',name:'Nested',parentId:'outer',childrenIds:['text','triangle'],visible:true},
  {id:'text',parentId:'nested',name:'Text',kind:'text',visible:true,text:'CAC',
    typography:{size:72,sizing:'fixed',lineHeight:1.2,align:'center',wrap:true,letterSpacing:0}},
  {id:'triangle',kind:'path',name:'Triangle',parentId:'nested',visible:true,geometry:{width:60,height:60,fillRule:'nonzero',
    subpaths:[{id:'p',closed:true,anchors:[[-30,-30],[0,30],[30,-30]].map(([x,y],i)=>({id:'p'+i,x,y,handleMode:'corner'}))}]}});
const paint={...createShapeDefaults(),strokeWidth:0,width:290,height:96,x:0,y:0,fill:'#256acc',fillPaint:{kind:'solid',color:'#256acc',opacity:1}};
start.outer={...paint,y:-155,effects:[{...fx('drop-shadow',8),opacity:.5,color:'#221133'}]};
start.nested={...paint,rotation:5,effects:[fx('layer-blur',2)]};
start.text={...paint,width:174,x:-49,effects:[{...fx('inner-shadow',4),x:3,y:3}]};
start.triangle={...paint,width:84,height:84,x:95,effects:[fx('inner-shadow',8),fx('layer-blur',3)]};
end.triangle={effects:[fx('layer-blur',3),fx('inner-shadow',8)]};
end.text={effects:[{...fx('layer-blur',6),id:'inner-shadow'}]};
const states=['rest','active'].map((id,i)=>({id,name:id,isBase:!i,root:{},layers:i?end:start,
  interactions:[{id:id+'Click',trigger:'on-click',action:'change-to',destinationStateId:i?'rest':'active',
    transition:{animation:'smart-animate',durationMs:700,easing:'linear',delayMs:0}}]}));
const project=migrateGraph({fileName:'Glass',motionEngine:'css',layers,states});
assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(project))).states[0].layers.glass.effects,start.glass.effects);
async function verify(page,label,selector){
  const target=page.locator(selector).first();
  const glass=target.locator('[data-effect-backdrop]').first();
  await glass.waitFor();
  await page.waitForTimeout(350);
  const box=await glass.boundingBox();
  const cx=Math.round(box.x+box.width/2),cy=Math.round(box.y+box.height/2);
  const clip={x:cx-270,y:cy-90,width:540,height:180};
  const snap=async suffix=>page.screenshot({clip,path:out?out+'/'+label+suffix+'.png':undefined});
  const png=await snap('');
  if(out)await page.screenshot({path:out+'/'+label+'-stack.png',clip:{...clip,height:320}});
  if(selector==='[data-playback-state]'){
    const metrics=await page.evaluate(async encoded=>{
      const img=new Image();img.src='data:image/png;base64,'+encoded;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=540;canvas.height=180;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
      const red=(x,y=90)=>ctx.getImageData(x,y,1,1).data[0];
      return {inside:red(25),center:red(75),outside:red(15),glass:red(266),edge:red(266,26),
        halo:red(511),far:red(534),host:Math.abs(red(164)-red(169))};
    },png.toString('base64'));
    console.log(label,metrics);
    assert.ok(metrics.inside>180 && metrics.center<15 && metrics.outside>30);
    assert.ok(metrics.edge<10 && metrics.host>65,'external stripes must stay sharp');
    assert.ok(metrics.glass>35 && metrics.glass<120);
    assert.ok(metrics.halo>10 && metrics.halo<metrics.far-10);
  }
  const read=()=>target.evaluate(el=>[Number(el.querySelector('[data-effect-backdrop] feGaussianBlur').getAttribute('stdDeviation')),
    ...Array.from(el.querySelectorAll('filter:not([id$="-glass"]) feGaussianBlur'),b=>Number(b.getAttribute('stdDeviation')))]);
  const original=await read();
  console.log(label,box,original);
  assert.deepEqual(original,[12,5,7,4,1,2,4,1.5]);
  if(selector==='[data-playback-state]'){
    await target.evaluate(el=>el.click());await page.waitForTimeout(235);
    const mid=await read();
    assert.ok(mid[0]<12 && mid[0]>2 && mid[1]>5 && mid[1]<10 && mid[2]>7 && mid[2]<16,JSON.stringify(mid));
    assert.deepEqual(mid.slice(-3),[3,1.5,4]);
    await target.evaluate(el=>el.click());await page.waitForTimeout(900);
    assert.deepEqual(await read(),original);
  }
  return png;
}
async function run(browser,url,label){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>console.error(e.message));
  await page.goto(url);
  await page.waitForSelector('[data-effect-backdrop]');
  await page.evaluate(()=>{
    let el=document.querySelector('[data-playback-state]');
    while(el){el.style.background='transparent';el=el.parentElement}
    document.body.style.background='repeating-linear-gradient(90deg,#eee 0 5px,#555 5px 10px)';
  });
  await verify(page,browser.browserType().name()+'-'+label,'[data-playback-state]');
  await page.close();
}
async function inspect(browser){
  const page=await browser.newPage({viewport:{width:1440,height:800}});
  const name=browser.browserType().name();
  page.setDefaultTimeout(6000);
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
  await page.addInitScript(project=>{
    if(localStorage.getItem('cac.saved-components.v1'))return;
    localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'fixture',updatedAt:1,project}]));
    localStorage.setItem('cac.active-component-id.v1','fixture');
  },project);
  await page.goto('http://127.0.0.1:4317/#playground');
  const row=id=>page.locator('.layer-panel [data-layer-id="'+id+'"] .layer-row').first();
  if(process.argv[2]==='surfaces'){
    const check=async (root,kind)=>{
      const plane=root.locator('[data-effect-backdrop]').first();
      await plane.waitFor({state:'attached',timeout:15000});
      const summary=await plane.evaluate(el=>{
        const p=el.parentElement.parentElement;
        return [el.querySelector('feGaussianBlur').getAttribute('stdDeviation'),p.querySelectorAll('feGaussianBlur').length];
      });
      assert.deepEqual(summary,['12',8]);
      console.log(name,kind,summary);
    };
    await page.getByRole('tab',{name:'Prototype',exact:true}).click();
    await check(page.locator('.graph-art').first(),'prototype');
    await page.getByRole('tab',{name:'Design',exact:true}).click();
    await page.getByRole('button',{name:'Preview',exact:true}).click();
    await check(page.locator('.preview-hit'),'preview');
    await page.getByRole('button',{name:'Export code',exact:true}).click();
    const popup=page.context().waitForEvent('page');
    await launchExportFixture(page);
    const preview=await popup;
    await check(preview,'harness');
    assert.equal(await preview.evaluate(()=>self.origin),'null');
    await preview.close();
    // The Library is curated. Supply a disposable entry in this browser context only.
    await page.route('**/src/library/registry.ts*',async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:await response.text()+
        '\ntiltCardEntry.createProject=()=>('+JSON.stringify(project)+');'});
    });
    await page.goto('http://127.0.0.1:4317/#library');
    await page.reload();
    await check(page.locator('[data-component-id="tilt-card"] .lib-playground-hit'),'library');
    await page.close();
    return;
  }
  await row('glass').click();
  const section=page.locator('.layer-effects');
  const btn=label=>section.getByRole('button',{name:label,exact:true});
  const select=section.getByRole('combobox',{name:'Effect type'});
  const values=section.locator('.effect-name');
  await btn('Background blur settings').click();
  await page.waitForTimeout(650);
  await verify(page,name+'-design','.artboard');
  const height=()=>section.evaluate(el=>el.offsetHeight);
  for(const width of [240,260,280,300,320,375]){
    await section.evaluate((el,w)=>el.closest('.workbody').style.gridTemplateColumns='260px minmax(0,1fr) '+w+'px',width);
    const size=await section.evaluate(el=>{
      const panel=el.closest('.inspector'),body=panel.querySelector('.inspector-body');
      return [panel.offsetWidth,body.scrollWidth-body.clientWidth,document.documentElement.scrollHeight-innerHeight,
        [...panel.querySelectorAll('*')].filter(e=>/scroll|auto/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight).length];
    });
    assert.deepEqual(size,[width,0,0,1]);
    const add=section.locator('.effect-add');
    const icon=section.locator('.effect-type').first();
    const alignment=async button=>button.evaluate(el=>{
      const r=el.getBoundingClientRect(),i=el.querySelector('.symbol').getBoundingClientRect();
      return [Math.abs(i.left+i.width/2-r.left-r.width/2),Math.abs(i.top+i.height/2-r.top-r.height/2)];
    });
    await add.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    const geometry=()=>section.evaluate(el=>[el.offsetHeight,el.querySelector('.effect-row').getBoundingClientRect().top,el.closest('.inspector-body').scrollHeight]);
    const before=await geometry();
    for(const ctrl of [icon,add]){
      assert.ok((await alignment(ctrl)).every(d=>d<=.5));
      await ctrl.hover();assert.ok((await alignment(ctrl)).every(d=>d<=.5));
      await ctrl.click();await page.waitForTimeout(350);
      assert.ok((await alignment(ctrl)).every(d=>d<=.5));
      const list=page.getByRole('listbox',{name:ctrl===add?'Add effect options':'Effect type options'});
      assert.equal(await list.getByRole('option').count(),4);
      assert.ok(await list.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return !el.closest('.inspector')&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;
      }));
      assert.deepEqual(await geometry(),before);
      if(out&&ctrl===add&&width===320)await page.screenshot({path:out+'/'+name+'-add.png'});
      if(ctrl===add&&width===260)await page.mouse.click(12,12);
      else await ctrl.press('Escape');
      await list.waitFor({state:'hidden'});
    }
    if(out&&width===240)await section.screenshot({path:out+'/'+name+'-compact.png'});
  }
  await chooseField(select,'inner-shadow');
  await page.waitForTimeout(650);
  const big=await height();
  await section.evaluate(el=>{
    window.heights=[];
    window.observer=new ResizeObserver(()=>window.heights.push(el.offsetHeight));
    window.observer.observe(el);
  });
  await chooseField(select,'layer-blur');
  await page.waitForTimeout(650);
  const small=await height();
  const samples=await page.evaluate(()=>{window.observer.disconnect();return window.heights});
  assert.ok(samples.some(mid=>big>mid && mid>small),JSON.stringify([big,samples,small]));
  const add=section.locator('.effect-add');
  const toggle=btn('Effects');
  await toggle.click();await page.waitForTimeout(700);
  const collapsed=await height();
  await add.click();await page.waitForTimeout(450);
  assert.equal(await height(),collapsed);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  await add.press('ArrowDown');await add.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  await page.waitForTimeout(650);
  assert.equal(await select.nth(1).getAttribute('data-select-value'),'inner-shadow');
  assert.equal(await section.locator('.effect-name[aria-expanded=true]').count(),2);
  assert.equal(await section.locator('h5').count(),1);
  for(const w of [240,260,280,300,320,375]){
    await section.evaluate((el,w)=>el.closest('.workbody').style.gridTemplateColumns='260px minmax(0,1fr) '+w+'px',w);
    await page.waitForTimeout(160);
    const bad=await section.evaluate(el=>{
      const box=el.getBoundingClientRect();
      return [...el.querySelectorAll('button,input')].filter(e=>{
        const r=e.getBoundingClientRect();return r.width&&(r.left<box.left-1||r.right>box.right+1);
      }).map(e=>e.outerHTML);
    });
    assert.deepEqual(bad,[]);
    const probes=await page.locator('.inspector .precision-scrub .symbol:is([data-symbol="arrow_range"],[data-symbol="height"],[data-symbol="line_weight"])').evaluateAll(nodes=>nodes.map(node=>{
      const box=node.getBoundingClientRect();
      const field=node.closest('.prop-num-field').querySelector('input');
      const rect=field.getBoundingClientRect();
      return [field.ariaLabel,node.dataset.symbol,Math.abs(box.top+box.height/2-rect.top-rect.height/2)];
    }));
    if(w===240)console.log(name,'position probes',probes);
    for(const [label,symbol,offset] of probes){
      assert.ok(offset<=1,JSON.stringify([label,symbol,offset]));
    }
    for(const [expected,icon] of Object.entries({'X':'arrow_range','Y':'height','Stroke thickness':'line_weight','Shadow X':'arrow_range','Shadow Y':'height'})){
      assert.ok(probes.some(([label,symbol])=>label===expected&&symbol===icon));
    }
    if(out && w===320)await page.locator('.inspector .prop-num-field:has([data-symbol="line_weight"])').first().screenshot({path:out+'/'+name+'-stroke-symbol.png'});
    if(out && [240,320].includes(w))await section.screenshot({path:out+'/'+name+'-stack-'+w+'.png'});
  }
  const grip=section.locator('.effect-grip');
  const drag=async cancel=>{
    await section.evaluate(e=>e.scrollIntoView({block:'center'}));
    await page.waitForTimeout(400);
    const from=await grip.first().boundingBox(), dest=await grip.last().boundingBox();
    await page.mouse.move(from.x+12,from.y+14);await page.mouse.down();
    await page.mouse.move(dest.x+12,dest.y+170,{steps:15});
    await section.locator('[data-insert]').waitFor();
    if(cancel)await page.keyboard.press('Escape');
    await page.mouse.up();await page.waitForTimeout(350);
  };
  await drag(true);
  assert.equal(await values.first().innerText(),'Layer blur');
  await drag(false);
  assert.equal(await values.first().innerText(),'Inner shadow');
  await page.getByRole('button',{name:'Undo (Ctrl+Z)'}).click();
  assert.equal(await values.first().innerText(),'Layer blur');
  await page.getByRole('button',{name:'Redo (Ctrl+Shift+Z)'}).click();
  assert.equal(await values.first().innerText(),'Inner shadow');
  await page.emulateMedia({reducedMotion:'reduce'});
  await grip.first().press('ArrowDown');
  assert.equal(await values.first().innerText(),'Layer blur');
  await grip.last().press('ArrowUp');
  await page.waitForTimeout(250);
  assert.equal(await values.first().innerText(),'Inner shadow');
  await btn('Hide effect').click();await btn('Show effect').click();
  await page.waitForTimeout(1000);
  await page.reload();await row('glass').click();
  assert.equal(await values.first().innerText(),'Inner shadow');
  assert.equal(await values.last().innerText(),'Layer blur');
  await btn('Remove effect').click();await page.waitForTimeout(550);
  assert.equal(await select.count(),1);
  await page.getByRole('button',{name:'Undo (Ctrl+Z)'}).click();await page.waitForTimeout(550);
  assert.equal(await select.count(),2);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(e=>e.name.startsWith('cac:compile')).length),0);
  console.log(name,'switch, independent expansion, pointer cancel, reorder, keyboard, visibility, restore, undo, inspector widths passed');
  await page.close();
}
const browsers=[];
try{
  for(const type of [chromium,webkit])browsers.push(await type.launch(type===chromium?{channel:'chrome'}:{}));
  if(['ui','surfaces'].includes(process.argv[2])){for(const browser of browsers)await inspect(browser);}
  else for(const engine of ['css','animejs','framer-motion'])for(const format of ['tsx','jsx']){
    if(process.argv[2]==='quick' && (engine!=='css'||format!=='tsx'))continue;
    const result=compileProject(project,format,engine);
    assert.ok(result.diagnostics.some(d=>d.includes('earlier siblings')));
    if(format==='tsx')assert.deepEqual(strictTsx(result.code),[]);
    const root=await buildStarter(Buffer.from(createStarterZip(result,format)),engine,format);
    const app=await preview({root,preview:{port:0,host:'127.0.0.1'}});
    try{await Promise.all(browsers.map(b=>run(b,app.resolvedUrls.local[0],engine+'-'+format)))}
    finally{await app.close()}
  }
}finally{await Promise.all(browsers.map(b=>b.close()));await server.close()}
