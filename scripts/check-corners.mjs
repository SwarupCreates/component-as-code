import { launchExportFixture } from './isolated-preview-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
import { createServer, preview } from 'vite';
import { buildStarter } from './build-starter.mjs';
import { strictTsx } from './strict-typography-tsx.mjs';


const out=process.env.CAC_QA_CAPTURE ?? 'node_modules/.cache/corners';
if(out)await mkdir(out,{recursive:true});
const server=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false}});
const load=name=>server.ssrLoadModule('/src/playground/'+name+'.ts');
const {migrateGraph}=await load('interactionGraph');
const {createShapeDefaults}=await load('defaults');
const {normalizeProject}=await load('storage');
const layers=[],start={},end={};

const {cornerFields,buildLayerVectorGeometry,resolveRenderedLayerProps}=await load('shapes');
const {compileProject}=await load('engineCompiler');
const {createStarterZip}=await load('starterZip');
for(const [i,type] of ['star-5','star-5','star-5','triangle','hexagon','path','rectangle','rectangle','rectangle','rectangle','rectangle','rectangle'].entries()){
  const id='item'+i;
  const layer={id,name:id,visible:true,kind:'shape',shapeType:type};
  if(type==='path')delete layer.shapeType;
  if(type==='path')Object.assign(layer,{kind:'path',geometry:{width:120,height:100,fillRule:'nonzero',subpaths:[{id:'poly',closed:true,
    anchors:[[-60,-50],[-40,50],[48,40],[60,-20],[0,-5]].map(([x,y],k)=>({x,y,id:'v'+k,handleMode:'corner'}))}]}});
  layers.push(layer);
  const props=start[id]={...createShapeDefaults(),x:(i%3-1)*170,y:(1.5-Math.floor(i/3))*136,width:120,height:100,
    strokeWidth:4,strokeAlignment:['inner','center','outer'][i%3],stroke:'#152166',strokePaint:{kind:'solid',color:'#152166',opacity:1},
    fillPaint:{kind:'solid',color:'#72baff',opacity:.8},cornerRadius:i===0?0:i<3?6:i<6?15:25,cornerRadii:{},cornerSmoothing:i===7?.6:i===8?1:0};
  const keys=cornerFields(layer,props).map(f=>f.id);
  assert.equal(keys.length,[10,10,10,3,6,5,4,4,4,4,4,4][i]);
  if(i===2||i===9)props.cornerRadii=Object.fromEntries(keys.map((key,j)=>[key,i===9?[0,12,32,46][j]:j%2?11:2]));
  if(i===10)props.effects=[{id:'a',type:'drop-shadow',visible:true,opacity:.8,color:'#081832',x:4,y:5,blur:5,spread:0}];
  if(i===11)props.effects=[{id:'b',type:'background-blur',visible:true,blur:8,spread:0,x:0,y:0,opacity:1,color:'#000000'}];
  end[id]={cornerRadius:i===0?9:3,cornerSmoothing:i===8?0:1,cornerRadii:{[keys[0]]:i===0?7:2}};
  for(const smoothing of [0,.25,.5,.6,.75,1]){
    const p=resolveRenderedLayerProps([{layers:{[id]:{...props,cornerRadius:10000,cornerSmoothing:smoothing}}}],0,layer);
    assert.doesNotMatch(buildLayerVectorGeometry(layer,p).d,/NaN|Infinity/);
  }
  if(i===1)assert.ok(cornerFields(layer,{...props,points:7}).every(f=>!keys.includes(f.id)));
}
// Curved edges are immutable. Near-coincident straight nodes must remain finite.
const custom=structuredClone(layers[5]);
const anchors=custom.geometry.subpaths[0].anchors;
anchors[0].outHandle={dx:7,dy:11};
anchors[1].handleMode='smooth';
anchors[3].x=anchors[2].x+1e-7;
anchors[3].y=anchors[2].y;
const before=JSON.stringify(custom);
const resolved=resolveRenderedLayerProps([{layers:start}],0,custom);
assert.deepEqual(resolved.pathGeometry.subpaths[0].anchors[0],anchors[0]);
assert.deepEqual(resolved.pathGeometry.subpaths[0].anchors[1],anchors[1]);
assert.doesNotMatch(buildLayerVectorGeometry(custom,resolved).d,/NaN|Infinity/);
assert.equal(JSON.stringify(custom),before);
const states=['rest','active'].map((id,i)=>({id,name:id,isBase:!i,root:{},layers:i?end:start,
  interactions:[{id:id+'Click',trigger:'on-click',action:'change-to',destinationStateId:i?'rest':'active',
    transition:{animation:'smart-animate',durationMs:700,easing:process.argv[2]==='spring'?'bouncy':'linear',delayMs:0}}]}));
const project=migrateGraph({fileName:'Corners',motionEngine:'css',layers,states});


assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(project))).states[0].layers.item9.cornerRadii,start.item9.cornerRadii);
async function run(browser,url,label){
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  const name=browser.browserType().name()+'-'+label+(process.argv[2]==='spring'?'-spring':'');
  page.setDefaultTimeout(7000);
  await page.goto(url);
  const path=page.locator('svg:has(mask[id$="-alignment"]) path[id$="-path"]').first();
  await path.waitFor({state:'attached'});
  await page.waitForTimeout(400);
  const box=await page.locator('svg:has(mask[id$="-alignment"])').first().boundingBox();
  const clip={x:Math.round(box.x-24),y:Math.round(box.y-18),width:510,height:544};
  const capture=async suffix=>{
    const d=await path.getAttribute('d');
    await page.screenshot({clip,path:out+'/'+name+suffix+'.png'});
    return d;
  };
  const first=await capture('');
  const checkClip=()=>page.evaluate(()=>{
    const marker=document.querySelector('[data-effect-backdrop]');
    return marker && marker.querySelector('path').getAttribute('d')===
      marker.parentElement.querySelector('[data-effect-surface] svg path[d]').getAttribute('d');
  });
  assert.ok(await checkClip());
  const click=()=>page.mouse.click(box.x+60,box.y+50);
  await click();await page.waitForTimeout(240);
  const mid=await capture('-mid');
  assert.ok(await checkClip());
  await page.waitForTimeout(process.argv[2]==='spring'?2200:650);
  const last=await capture('-last');
  console.log(name,[first,mid,last].map(s=>s.slice(0,40)));
  assert.equal(new Set([first,mid,last]).size,3);
  await click();await page.waitForTimeout(210);await click();await page.waitForTimeout(process.argv[2]==='spring'?2300:850);
  assert.equal(await path.getAttribute('d'),last);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  await page.waitForTimeout(200);
  await click();await page.waitForTimeout(150);
  assert.equal(await path.getAttribute('d'),first);
  await page.close();
}
async function inspect(browser){
  const page=await browser.newPage({viewport:{width:1440,height:800}});
  const name=browser.browserType().name();
  page.setDefaultTimeout(6000);
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
  if(process.argv[2]==='compare'){
    for(let i=0;i<12;i++){
      const props=project.states[0].layers['item'+i];
      if(i<9)props.strokeAlignment='center';
      if(i>=6 && i<9)props.cornerRadius=36;
      if(i>=9){
        props.cornerRadii={};
        props.cornerRadius=24;
        props.effects=[];
        props.strokeWidth=10;
      }
    }
  }
  await page.addInitScript(project=>{
    if(localStorage.getItem('cac.saved-components.v1'))return;
    localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'fixture',updatedAt:1,project}]));
    localStorage.setItem('cac.active-component-id.v1','fixture');
  },project);
  await page.goto('http://127.0.0.1:4317/#playground');
  await page.locator('.artboard').waitFor({timeout:15000});
  await page.locator('.cac-startup').waitFor({state:'hidden'});
  const row=id=>page.locator('.layer-panel [data-layer-id="'+id+'"] .layer-row').first();


  if(process.argv[2]==='compare'){
    await page.waitForTimeout(500);
    const box=await page.locator('.artboard [data-layer-id=item0]').first().boundingBox();
    await page.screenshot({clip:{x:box.x-25,y:box.y-18,width:510,height:544},path:out+'/'+name+'-compare.png'});
    await page.close();
    return;
  }
  if(process.argv[2]==='surfaces'){
    const check=async(root,kind)=>{
      const masks=root.locator('mask[id$="-alignment"]');
      await masks.first().waitFor({state:'attached',timeout:15000});
      assert.ok(await masks.count()>=6);
      const d=await root.locator('path[id$="-path"]').first().getAttribute('d');
      assert.ok(d.split('C').length>=30);
      await page.waitForTimeout(400);
      await page.screenshot({path:out+'/'+name+'-'+kind+'.png'});
      console.log(name,kind);
    };
    await check(page.locator('.artboard'),'design');
    await page.getByRole('tab',{name:'Prototype',exact:true}).click();
    await check(page.locator('.graph-art').first(),'prototype');
    await page.getByRole('tab',{name:'Design',exact:true}).click();
    await page.getByRole('button',{name:'Preview',exact:true}).click();
    await check(page.locator('.preview-hit'),'preview');
    await page.getByRole('button',{name:'Export code',exact:true}).click();
    await page.locator('.export-code-box code').filter({hasText:'CornerSvg'}).waitFor();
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
  await row('item9').click({timeout:15000});
  const button=name=>page.getByRole('button',{name,exact:true});
  const field=name=>page.getByRole('spinbutton',{name,exact:true});
  const section=page.locator('.corner-row');
  await section.waitFor();
  await page.waitForTimeout(550);
  for(const width of [240,260,280,300,320,375]){
    await section.evaluate((el,w)=>el.closest('.workbody').style.gridTemplateColumns='260px minmax(0,1fr) '+w+'px',width);
    await section.scrollIntoViewIfNeeded();
    const measure=()=>section.evaluate(el=>[el.getBoundingClientRect().top,el.closest('.inspector-body').scrollHeight,el.querySelector('.material-slider').offsetWidth]);
    const before=await measure();
    await button('Individual corners').click();
    await field('Top right radius').hover();
    await page.locator('.corner-marker').waitFor();
    assert.deepEqual(await measure(),before);
    if(width===240)await page.screenshot({path:out+'/'+name+'-panel.png'});
    await page.keyboard.press('Escape');
    await button('Corner smoothing').click();
    await button('iOS').click();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
    assert.deepEqual(await measure(),before);
  }
  await button('Individual corners').click();
  await field('Top left radius').fill('19');
  await field('Top left radius').press('Enter');
  await page.keyboard.press('Escape');
  await button('Undo (Ctrl+Z)').click();
  await button('Redo (Ctrl+Shift+Z)').click();
  await page.waitForTimeout(1200);
  await page.reload();await row('item9').click();
  await button('Individual corners').click();
  assert.equal(Number(await field('Top left radius').inputValue()),19);
  await page.keyboard.press('Escape');
  await row('item1').click();
  const slider=section.locator('.material-slider');
  await slider.scrollIntoViewIfNeeded();
  const rect=await slider.boundingBox();
  const drag=async cancel=>{
    await page.mouse.move(rect.x+5,rect.y+rect.height/2);
    await page.mouse.down();
    await page.mouse.move(rect.x+rect.width*.8,rect.y+rect.height/2,{steps:8});
    assert.equal((await slider.boundingBox()).width,rect.width);
    if(cancel)await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    await page.mouse.up();
  };
  const value=async()=>Number(await field('Corner radius').inputValue());
  await drag(true);
  assert.equal(await value(),6);
  await drag(false);
  assert.ok(await value()>6);
  await button('Undo (Ctrl+Z)').click();
  assert.equal(await value(),6);
  await row('item3').click({modifiers:['Control']});
  assert.ok(await slider.getAttribute('data-mixed'));
  await field('Corner radius').fill('4');
  await field('Corner radius').press('Enter');
  assert.equal(await value(),4);
  await button('Undo (Ctrl+Z)').click();
  assert.ok(await slider.getAttribute('data-mixed'));
  console.log(name,'widths, marker, popover, reload passed');
  await page.close();
}
if(process.argv[2]==='perf'){
  for(const rounded of [false,true,false,true]){
    const states=[{layers:{item1:{...start.item1,cornerRadii:rounded?{}:undefined,cornerSmoothing:rounded?.6:undefined}}}];
    const begin=performance.now();
    for(let i=0;i<2500;i++){
      const props=resolveRenderedLayerProps(states,0,layers[1]);
      buildLayerVectorGeometry(layers[1],props);
    }
    console.log('star generation, ms/path',rounded,(performance.now()-begin)/2500);
  }
}
const browsers=[];
try{
  if(process.argv[2]!=='perf'){
  for(const type of [chromium,webkit])browsers.push(await type.launch(type===chromium?{channel:'chrome'}:{}));
  if(['ui','surfaces','compare'].includes(process.argv[2])){for(const b of browsers)await inspect(b);}
  else for(const engine of ['css','animejs','framer-motion'])for(const format of ['tsx','jsx']){
    if(process.argv[2]==='quick' && (engine!=='css'||format!=='tsx'))continue;
    if(process.argv[2]==='spring' && format==='jsx')continue;
    const result=compileProject(project,format,engine);
    if(format==='tsx')assert.deepEqual(strictTsx(result.code),[]);
    const root=await buildStarter(Buffer.from(createStarterZip(result,format)),engine,format);
    const app=await preview({root,preview:{port:0,host:'127.0.0.1'}});
    try{await Promise.all(browsers.map(b=>run(b,app.resolvedUrls.local[0],engine+'-'+format)))}
    finally{await app.close()}
  }
  }
}finally{await Promise.all(browsers.map(b=>b.close()));await server.close()}
