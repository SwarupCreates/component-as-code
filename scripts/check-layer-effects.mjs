import { selectVariant } from './variant-fixture.mjs';
import { chooseField } from './material-select-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
import { createServer, preview } from 'vite';
import { buildStarter } from './build-starter.mjs';
import { strictTsx } from './strict-typography-tsx.mjs';

const out=process.env.CAC_QA_CAPTURE;
if(out)await mkdir(out,{recursive:true});
const server=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false}});
const load=name=>server.ssrLoadModule('/src/playground/'+name+'.ts');
const {migrateGraph}=await load('interactionGraph');
const {createShapeDefaults}=await load('defaults');
const {compileProject}=await load('engineCompiler');
const {createStarterZip}=await load('starterZip');
const {normalizeProject}=await load('storage');
const {ungroupLayers}=await load('hierarchy');
const shape=(id,parentId)=>({id,parentId,name:id,kind:'shape',shapeType:'ellipse',visible:true});
const group=(id,childrenIds,parentId)=>({...shape(id,parentId),kind:'group',childrenIds});
const layers=[group('outer',['inner','word']),group('inner',['red','blue'],'outer'),shape('red','inner'),shape('blue','inner'),
  {...shape('word','outer'),kind:'text',text:'Cac',typography:{size:54,sizing:'fixed',lineHeight:1.2,align:'center',wrap:true,letterSpacing:0}},
  shape('fresh'),shape('other')];
const shadow=(id,x,y,color,blur=6)=>({type:'drop-shadow',id,x,y,blur,color,opacity:.9,visible:true,spread:0});
const base=(x,y,width,height,color,effects)=>({...createShapeDefaults(),x,y,width,height,fill:color,
  fillPaint:{kind:'solid',color,opacity:1},effects});
const start={
  outer:base(0,0,340,200,'#eeeeee',[shadow('group',0,18,'#50c28a')]),
  inner:{...base(0,42,280,90,'#ffffff',[shadow('nested',0,-12,'#a548ff')]),rotation:7,scale:1.06},
  red:base(-65,0,86,72,'#212142',[shadow('a',-18,2,'#ff0033',4),shadow('two',6,10,'#ffbd00')]),
  blue:base(65,0,86,72,'#212142',[shadow('b',18,0,'#0044ff')]),
  word:base(0,-54,180,78,'#222222',[shadow('glyph',9,4,'#ff3399',0)]),
  fresh:base(-230,0,56,56,'#222222'),other:base(230,0,56,56,'#222222'),
};
const finish={red:{effects:[{...shadow('a',18,24,'#0011ee',16),spread:4,opacity:.5}]},
  blue:{effects:[]},fresh:{effects:[shadow('enter',0,20,'#ff11ef')]},outer:{effects:[shadow('group',0,30,'#224455')]}};
layers.push({...shape('triangle'),kind:'path',geometry:{width:60,height:60,fillRule:'nonzero',
  subpaths:[{id:'p',closed:true,anchors:[[-30,-30],[0,30],[30,-30]].map(([x,y],i)=>({id:'p'+i,x,y,handleMode:'corner'}))}]}});
start.triangle=base(-222,100,54,54,'#212142',[shadow('path',7,5,'#f08035')]);
for(const [id,x] of [['symbol',222],['svg',-220]]){
  const d='M0 0H20V6H6V20H0Z';
  layers.push({...shape(id),kind:'icon',graphic:{sourceKind:id,name:id,style:'outlined',filled:true,viewBox:'0 0 20 20',paths:[d],
    ...(id==='svg'?{nodes:[{tag:'path',attrs:{d,fill:'#181853'},children:[]}],preserveColors:true}:{})}});
  start[id]=base(x,id==='svg'?-100:100,50,50,'#212142',[shadow(id,8,7,'#3755ee')]);
}
const states=['rest','active'].map((id,i)=>({id,name:id,isBase:!i,root:{},layers:i?finish:start,
  interactions:[{id:id+'Click',trigger:'on-click',action:'change-to',destinationStateId:i?'rest':'active',
    transition:{animation:'smart-animate',durationMs:900,easing:'linear',delayMs:30,layerTiming:{outer:{easing:'bouncy',durationMs:800}}}}]}));
const project=migrateGraph({fileName:'ShadowFixture',motionEngine:'framer-motion',layers,states});
assert.equal(ungroupLayers(project,['outer']).ok,false);
assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(project))).states[0].layers.red.effects,start.red.effects);
assert.equal(createShapeDefaults().effects,undefined);
const screenshot=(page,label)=>out&&page.screenshot({path:out+'/'+label+'.png',clip:{x:310,y:185,width:660,height:350}});
async function motion(page,selector,label){
  const hit=page.locator(selector).first();
  await hit.waitFor();
  await page.waitForTimeout(200);
  const read=(reverse=false)=>hit.evaluate((el,reverse)=>{const frames=[...el.querySelectorAll('filter')].map(f=>({
    id:f.id,dx:[...f.querySelectorAll('feOffset')].map(e=>+e.getAttribute('dx')),
    y:+f.querySelector('feOffset').getAttribute('dy'),blur:f.querySelector('feGaussianBlur').getAttribute('stdDeviation'),
    spread:f.querySelector('feMorphology')?.getAttribute('radius') ?? '0',color:f.querySelector('feFlood').getAttribute('flood-color')
  }));if(reverse)el.click();return frames;},reverse);
  const click=()=>hit.evaluate(el=>el.click());
  const initial=await read();
  assert.equal(new Set(initial.map(f=>f.id)).size,8,JSON.stringify(initial));
  assert.deepEqual(initial[2].dx,[-18,6]);
  await screenshot(page,label+'-start');
  await click();
  await page.waitForTimeout(315);
  const mid=await read(true);
  assert.ok(mid[2].dx[0]>-18&&mid[2].dx[0]<18&&+mid[2].spread>0&&+mid[2].blur>2,JSON.stringify(mid));
  await page.waitForTimeout(110);
  const reverse=await read();
  assert.ok(Math.abs(reverse[2].dx[0]-mid[2].dx[0])<10,JSON.stringify({label,mid:mid[2],reverse:reverse[2]}));
  await page.waitForTimeout(980);
  assert.deepEqual(await read(),initial);
  await click();await page.waitForTimeout(1150);
  const end=await read();
  assert.deepEqual(end[2].dx,[18]);
  assert.equal(end[2].spread,'4');
  assert.equal(end[2].color,'#0011ee');
  assert.equal(end[4].y,20);
  await screenshot(page,label+'-end');
  console.log(label,'passed',mid[2].dx[0],mid[0].y);
}
const browsers=[];
try{
  for(const type of [chromium,webkit])browsers.push(await type.launch(type===chromium?{channel:'chrome'}:{}));
  if(!['ui','selection'].includes(process.argv[2]))for(const engine of ['css','animejs','framer-motion'])for(const format of ['tsx','jsx']){
    const result=compileProject(project,format,engine);
    if(format==='tsx')assert.deepEqual(strictTsx(result.code),[]);
    if(engine==='css')assert.doesNotMatch(result.code,/from ['"](motion|animejs)/);
    const root=await buildStarter(Buffer.from(createStarterZip(result,format)),engine,format);
    const app=await preview({root,preview:{port:0,host:'127.0.0.1'}});
    try{
      await Promise.all(browsers.map(async browser=>{
        const page=await browser.newPage({viewport:{width:1280,height:720}});
        page.setDefaultTimeout(5000);
        page.on('pageerror',err=>console.error(err.message));
        await page.goto(app.resolvedUrls.local[0]);
        await motion(page,'[data-playback-state]',browser.browserType().name()+'-'+engine+'-'+format);
        await page.close();
      }));
    }finally{await app.close()}
  }
  if(process.argv[2]!=='exports')for(const browser of browsers)await inspector(browser);
}finally{
  await Promise.all(browsers.map(b=>b.close()));
  await server.close();
}

async function inspector(browser){
  const name=browser.browserType().name();
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(6000);
  page.on('pageerror',err=>console.error(err.message));
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
  await page.addInitScript(project=>{
    if(localStorage.getItem('cac.saved-components.v1'))return;
    localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'fixture',updatedAt:1,project}]));
    localStorage.setItem('cac.active-component-id.v1','fixture');
  },project);
  await page.goto('http://127.0.0.1:4317/#playground');
  const row=id=>page.locator('.layer-panel [data-layer-id="'+id+'"] .layer-row').first();
  const surface=id=>page.locator('.artboard [data-layer-id="'+id+'"]');
  const section=page.locator('.layer-effects');
  const button=label=>page.getByRole('button',{name:label,exact:true});
  const count=()=>page.locator('.artboard filter').count();
  const check=async n=>page.waitForFunction(n=>document.querySelectorAll('.artboard filter').length===n,n);
  if(process.argv[2]==='selection'){
    await row('outer').click();
    if(await button('Expand outer').count())await button('Expand outer').click();
    if(await button('Expand inner').count())await button('Expand inner').click();
    for(const theme of ['light','dark','custom']){
      if(theme==='custom'){
        await button('Personalize theme').click();
        await button('Create custom theme').click();
        await page.getByLabel('Theme name',{exact:true}).fill('Selections');
        await page.getByLabel('Primary seed hex value',{exact:true}).fill('#473fad');
        await button('Apply').click();
        await page.waitForFunction(()=>document.documentElement.dataset.palette.startsWith('custom:'));
        await page.keyboard.press('Escape');
      }else await page.emulateMedia({colorScheme:theme});
      await page.locator('.artboard').click({position:{x:42,y:60}});
      const background=page.getByLabel('Board background hex value',{exact:true});
      await background.fill(theme==='dark'?'#181a1d':theme==='custom'?'#c1b4e6':'#fdfdfd');
      await background.press('Enter');
      for(const zoom of ['100','125','80']){
        await page.locator('.zoom-hud-pct').click();
        if(zoom!=='100')await button(zoom==='125'?'Zoom in':'Zoom out').click();
        await button('Zoom level '+zoom+'%').waitFor();
        for(const id of ['fresh','triangle','outer','word','red']){
          await row(id).click();
          const frame=page.locator('.artboard [data-selection-for="'+id+'"].is-selected');
          await frame.waitFor();
          const bounds=await frame.boundingBox(),art=await surface(id).boundingBox();
          for(const key of ['x','y','width','height'])assert.ok(Math.abs(bounds[key]-art[key])<1,JSON.stringify({id,bounds,art}));
          assert.ok(await frame.evaluate(el=>getComputedStyle(el).boxShadow==='none' &&
            getComputedStyle(el).outlineStyle==='solid' && !el.closest('[data-effect-surface],[data-backdrop-source]')));
          assert.equal(await frame.locator('.handle').count(),4);
          if(id!=='red')assert.ok(Math.abs((await frame.locator('.handle-se').boundingBox()).width-8)<.5);
          if(out&&id==='red'&&zoom==='125')await screenshot(page,name+'-selection-'+theme);
        }
        await row('fresh').click();await row('other').click({modifiers:['Control']});
        assert.equal(await page.locator('.artboard .multi-selection-box').count(),1);
        assert.equal(await page.locator('.artboard .canvas-layer.is-selected').count(),0);
      }
      console.log(name,theme,'selection bounds, chrome isolation, constant handles and multi-selection passed');
    }
    await page.close();return;
  }
  await row('fresh').click();
  await selectVariant(page,'active');
  await row('other').click();
  await chooseField(section.locator('.effect-add'),'drop-shadow');
  assert.equal(await surface('other').locator('filter').count(),1);
  await selectVariant(page,'rest');
  assert.equal(await surface('other').locator('filter').count(),0);
  await row('fresh').click();
  await check(8);
  assert.deepEqual(await surface('fresh').locator('.shape-surface').evaluate(el=>[getComputedStyle(el).boxShadow,getComputedStyle(el).filter]),['none','none']);
  await row('other').click({modifiers:['Control']});
  await chooseField(section.locator('.effect-add'),'drop-shadow');
  await check(10);
  await button('Undo (Ctrl+Z)').click();await check(8);
  await button('Redo (Ctrl+Shift+Z)').click();await check(10);
  await row('fresh').click();
  await section.locator('.effect-head .effect-name').click();
  const x=section.locator('input[aria-label="Shadow X"]');
  await x.fill('16');await x.press('Enter');
  await row('other').click({modifiers:['Control']});
  await section.locator('.effect-head .effect-name').click();
  assert.equal(await x.getAttribute('placeholder'),'Mixed');
  for(const width of [240,260,280,300,320,375]){
    const bounds=await section.evaluate((node,w)=>{
      const panel=node.closest('.inspector');
      panel.closest('.workbody').style.gridTemplateColumns='minmax(13rem, 16.75rem) minmax(0, 1fr) '+w+'px';
      const box=panel.getBoundingClientRect();
      return [box.width,...[...node.querySelectorAll('button,input')].filter(e=>{
        const r=e.getBoundingClientRect();return r.width&&(r.left<box.left-1||r.right>box.right+1);
      }).map(e=>e.outerHTML)];
    },width);
    assert.deepEqual(bounds,[width]);
    if(out&&(width===240||width===375))await section.screenshot({path:out+'/'+name+'-'+width+'.png'});
  }
  if(out){
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
    await section.screenshot({path:out+'/'+name+'-dark.png'});
    await button('Personalize theme').click();
    await button('Create custom theme').click();
    await page.getByLabel('Theme name',{exact:true}).fill('Effect check');
    const seed=page.getByLabel('Primary seed hex value',{exact:true});
    await seed.fill('#473fad');await seed.press('Enter');
    await button('Apply').click();
    await page.waitForFunction(()=>document.documentElement.dataset.palette.startsWith('custom:'));
    await page.keyboard.press('Escape');
    await button('Close personalization panel').waitFor({state:'hidden'});
    await section.screenshot({path:out+'/'+name+'-custom.png'});
  }
  await button('Hide shadow').click();await check(8);
  await button('Show shadow').click();await check(10);
  await button('Remove shadow').click();await check(8);
  await row('fresh').click();
  await chooseField(section.locator('.effect-add'),'drop-shadow');await check(9);
  await chooseField(section.locator('.effect-add'),'drop-shadow');
  assert.equal(await surface('fresh').locator('feOffset').count(),2);
  await page.keyboard.press('Control+d');await check(10);
  await page.waitForTimeout(1200);
  await page.reload();await check(10);
  console.log(name,'inspector, mixed selection, history, persistence, duplication passed',await count());
  await row('outer').click();
  assert.equal(await section.locator('.effect-head').count(),1);
  await page.getByRole('tab',{name:'Prototype',exact:true}).click();
  await page.waitForSelector('.graph-art filter',{state:'attached'});
  await page.getByRole('tab',{name:'Design',exact:true}).click();
  await button('Preview').click();
  await page.waitForSelector('.preview-hit');
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(e=>e.name.startsWith('cac:compile')).length),0);
  await page.close();
  const clean=await browser.newPage({viewport:{width:1280,height:720}});
  await clean.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
  clean.on('pageerror',err=>console.error(err.message));
  await clean.addInitScript(project=>{
    localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'fixture',updatedAt:1,project}]));
    localStorage.setItem('cac.active-component-id.v1','fixture');
  },project);
  await clean.goto('http://127.0.0.1:4317/#playground');
  await clean.waitForSelector('.artboard [data-layer-id="outer"]');
  await clean.getByRole('button',{name:'Preview',exact:true}).click();
  await motion(clean,'.preview-hit',name+'-live');
  await clean.emulateMedia({reducedMotion:'reduce'});
  await clean.waitForTimeout(150);
  await clean.locator('.preview-hit').evaluate(el=>el.click());
  await clean.waitForTimeout(150);
  assert.equal(await clean.locator('.preview-hit filter').nth(2).locator('feOffset').first().getAttribute('dx'),'-18');
  console.log(name,'Prototype, compilation guard and live reduced motion passed');
  await clean.close();
}
