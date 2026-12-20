import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { selectVariant } from './variant-fixture.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
import { createServer, preview } from 'vite';
import { buildStarter } from './build-starter.mjs';
import { strictTsx } from './strict-typography-tsx.mjs';

import { project as typography } from './state-typography-fixture.mjs';
const out=process.env.CAC_QA_CAPTURE ?? 'node_modules/.cache/stroke';
if(out)await mkdir(out,{recursive:true});
const server=await createServer({appType:'custom',optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false}});
const load=name=>server.ssrLoadModule('/src/playground/'+name+'.ts');
const {migrateGraph}=await load('interactionGraph');
const {createShapeDefaults}=await load('defaults');
const {normalizeProject}=await load('storage');
const layers=[],start={},end={};
for(const [i,strokeAlignment] of ['inner','center','outer'].entries()){
  for(const [j,shapeType] of ['rounded-rectangle','star-5','text','path'].entries()){
    const id=strokeAlignment+j;
    const subpaths=[42,20].map((r,n)=>({id:'p'+n,closed:true,
      anchors:[[-r,-r],[r,-r],[r,r],[-r,r]].map(([x,y],k)=>({id:n+'a'+k,x,y,handleMode:'corner'}))}));
    layers.push({id,name:id,visible:true,...(j===2?{kind:'text',text:'O',
      font:{...typography.layers[0].font,family:'Google Sans Flex',axes:{wght:550}},
      typography:{size:90,sizing:'fixed',lineHeight:1,align:'center',wrap:true,letterSpacing:0}}:
      j===3?{kind:'path',geometry:{width:84,height:84,fillRule:'evenodd',subpaths}}:{kind:'shape',shapeType})});
    start[id]={...createShapeDefaults(),x:(i-1)*160,y:180-j*120,width:j===3?84:100,height:j===3?84:90,
      strokeAlignment,strokeWidth:[10,5,2,5][j],cornerRadius:16,fill:'#1144ff',stroke:'#ee0000',
      fillPaint:{kind:'solid',color:'#1144ff',opacity:j===0?.3:1},strokePaint:{kind:'solid',color:'#ee0000',opacity:1}};
    if(j===1){
      start[id].strokePaint={kind:'gradient',opacity:1,definition:(await load('nativePaint')).defaultGradient('linear','#ee0000')};
      start[id].fillPaint.opacity=0;
      start[id].rotation=8;
    }
    if(j===3)subpaths[0].anchors[0].outHandle={dx:30,dy:24};
    end[id]={strokeWidth:1,...(j===2?{textAxes:{wght:900}}:{})};
  }
}
layers.find(l=>l.id==='outer1').parentId='sub';
layers.push({id:'group',name:'Group',kind:'group',childrenIds:['sub'],visible:true},
  {id:'sub',name:'Nested',kind:'group',parentId:'group',childrenIds:['outer1'],visible:true});
start.group={...createShapeDefaults(),width:106,height:96,x:160,y:60,rotation:-10};
start.sub={...start.group,x:0,y:0,rotation:0,scale:.94,effects:[
  {id:'shade',type:'drop-shadow',visible:true,opacity:.85,color:'#005533',blur:4,spread:1,x:6,y:6}]};
Object.assign(start.outer1,{x:0,y:0});
const states=['rest','active'].map((id,i)=>({id,name:id,isBase:!i,root:{},layers:i?end:start,
  interactions:[{id:id+'Click',trigger:'on-click',action:'change-to',destinationStateId:i?'rest':'active',
    transition:{animation:'smart-animate',durationMs:700,easing:'linear',delayMs:0}}]}));
const project=migrateGraph({fileName:'Alignment',motionEngine:'css',layers,states});

assert.equal(normalizeProject(JSON.parse(JSON.stringify(project))).states[0].layers.outer0.strokeAlignment,'outer');
async function run(browser,url,label){
  const page=await browser.newPage({viewport:{width:1280,height:720}});
  page.setDefaultTimeout(6000);
  page.on('pageerror',e=>console.error(e.message));
  await page.route(/^https:\/\//,route=>route.abort());
  await page.goto(url);
  await page.evaluate(()=>document.fonts.ready);

  const box=await page.locator('svg:has(mask[id$="-alignment"])').first().boundingBox();
  const clip={x:Math.round(box.x-30),y:Math.round(box.y-15),width:480,height:480};
  await page.waitForTimeout(400);
  const name=browser.browserType().name()+'-'+label;
  const capture=async suffix=>{
    const png=await page.screenshot({clip,path:out+'/'+name+suffix+'.png'});
    return page.evaluate(async data=>{
      const img=new Image();img.src='data:image/png;base64,'+data;await img.decode();
      const canvas=document.createElement('canvas');canvas.width=canvas.height=480;
      const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
      const pixels=ctx.getImageData(0,0,480,480).data;
      const red=(x,y)=>pixels[4*(x+y*480)]-pixels[4*(x+y*480)+1]>85;
      return [0,160,320].map(offset=>{
        const line=y=>Array.from({length:70},(_,i)=>i).filter(x=>red(offset+x,y));
        let ink=0;
        for(let y=250;y<350;y++)for(let x=offset+30;x<offset+130;x++)
          if(pixels[(x+y*480)*4]<90)ink++;
        return [line(60)[0],line(60).length,line(420).length,ink,red(offset+80,300)];
      });
    },png.toString('base64'));
  };
  const first=await capture('');
  console.log(name,'initial',first);
  for(const [i,[edge,width,hole,ink,counter]] of first.entries()){
    assert.ok(Math.abs(edge-(30-5*i))<=1 && width===10 && Math.abs(hole-10)<=2 && ink>400 && !counter,JSON.stringify(first));
  }
  await page.mouse.click(clip.x+80,clip.y+60);
  for(const step of ['mid','thin']){
    await page.waitForTimeout(step==='mid'?260:600);
    const sample=await capture('-'+step);
    console.log(name,step,sample.map(s=>[s[1],s[3]]));
    if(step==='mid')assert.ok(sample.every((v,i)=>v[1]>1 && v[1]<10 && v[3]>first[i][3]),JSON.stringify(sample));
    if(step==='thin')assert.ok(sample.every((v,i)=>v[1]<=2 && v[3]>first[i][3]),JSON.stringify(first));
  }
  if(label==='css-tsx'){
    // Same DOM and transform workload, toggling only the extra mask and glyph passes.
    console.log(name,'frame intervals (ms)',await page.evaluate(async()=>{
      const el=document.querySelector('[data-playback-state]');
      const masks=[...el.querySelectorAll('g[mask]')].map(n=>[n,n.getAttribute('mask')]);
      const copies=el.querySelectorAll('div[aria-hidden=true]:has([data-native-text])');
      const intervals=[];
      for(const on of [false,true]){
        for(const [n,mask] of masks)on?n.setAttribute('mask',mask):n.removeAttribute('mask');
        for(const n of copies)n.style.display=on?'':'none';
        const frames=[];
        for(let i=0;i<35;i++){
          el.style.translate=i%3+'px';
          frames.push(await new Promise(requestAnimationFrame));
        }
        intervals.push((frames[34]-frames[4])/30);
      }
      return intervals;
    }));
  }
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
    const check=async(root,kind)=>{
      const masks=root.locator('mask[id$="-alignment"]');
      await masks.first().waitFor({state:'attached',timeout:15000});
      assert.ok(await masks.count()>=6);
      assert.ok(await root.locator('filter[id$="-glyph"]').count()>=3);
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
    await page.locator('.export-code-box code').filter({hasText:'GlyphStroke'}).waitFor();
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
  await row('inner0').click({timeout:15000});
  const section=page.getByRole('group',{name:'Stroke alignment'});
  await section.waitFor();
  await page.waitForTimeout(500);
  for(const width of [240,260,280,300,320,375]){
    await section.evaluate((el,w)=>el.closest('.workbody').style.gridTemplateColumns='260px minmax(0,1fr) '+w+'px',width);
    const size=await section.evaluate(el=>{
      const panel=el.closest('.inspector'),body=panel.querySelector('.inspector-body');
      return [panel.offsetWidth,body.scrollWidth-body.clientWidth,document.documentElement.scrollHeight-innerHeight,
        [...panel.querySelectorAll('*')].filter(e=>/scroll|auto/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight).length];
    });

    assert.deepEqual(size.slice(0,3),[width,0,0]);
    await section.scrollIntoViewIfNeeded();
    const rect=await section.boundingBox(),panel=await page.locator('.inspector').boundingBox();
    assert.ok(rect.x>=panel.x && rect.x+rect.width<=panel.x+width);
    if(width===240)await page.locator('.inspector').screenshot({path:out+'/'+name+'-inspector.png'});
  }
  const pressed=()=>section.locator('[aria-pressed=true]').getAttribute('aria-label');
  await section.getByRole('button',{name:'Inner stroke'}).press('ArrowRight');
  assert.equal(await pressed(),'Center stroke');
  await page.getByRole('button',{name:'Undo (Ctrl+Z)'}).click();
  assert.equal(await pressed(),'Inner stroke');
  await page.getByRole('button',{name:'Redo (Ctrl+Shift+Z)'}).click();
  assert.equal(await pressed(),'Center stroke');
  await row('outer0').click({modifiers:['Control']});
  assert.equal(await section.locator('[aria-pressed=true]').count(),0);
  await section.getByRole('button',{name:'Inner stroke'}).click();
  assert.equal(await pressed(),'Inner stroke');
  await page.waitForTimeout(1200);
  await page.reload();
  await row('outer0').click({timeout:15000});
  assert.equal(await pressed(),'Inner stroke');
  await row('inner2').click();
  await section.getByRole('button',{name:'Outer stroke'}).click();
  assert.equal(await pressed(),'Outer stroke');
  await selectVariant(page,'active');
  await row('inner2').click();
  assert.equal(await pressed(),'Outer stroke');
  await section.getByRole('button',{name:'Center stroke'}).click();
  assert.equal(await pressed(),'Center stroke');
  await selectVariant(page,'rest');
  await row('inner2').click();
  assert.equal(await pressed(),'Outer stroke');
  await page.keyboard.press('ControlOrMeta+d');
  await page.waitForTimeout(400);
  assert.equal(await pressed(),'Outer stroke');
  assert.equal(await page.locator('.layer-panel [data-layer-kind=text]').count(),4);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(e=>e.name.startsWith('cac:compile')).length),0);
  console.log(name,'widths, mixed selection, history, keyboard and reload passed');
  await page.close();
}
const browsers=[];
try{
  for(const type of [chromium,webkit])browsers.push(await type.launch(type===chromium?{channel:'chrome'}:{}));
  if(['ui','surfaces'].includes(process.argv[2])){for(const browser of browsers)await inspect(browser);}
  else {
  const font=process.env.CAC_QA_ROBOTO_FLEX_TTF;
  assert.ok(font,'Provide the licensed Roboto Flex reference TTF used by the typography tests');
  const origin='http://127.0.0.1:4317';
  const page=await browsers[0].newPage();
  await page.route('**/reference.ttf',route=>route.fulfill({path:font,contentType:'font/ttf'}));
  await page.goto(origin);
  await page.evaluate(async data=>{
    const { importLocalFont }=await import('/src/playground/localFontStore.ts');
    const { migrateGraph }=await import('/src/playground/interactionGraph.ts');
    const { prepareMotionFonts }=await import('/src/playground/textCompiler.ts');
    const { compileProject }=await import('/src/playground/engineCompiler.ts');
    const { createStarterZip }=await import('/src/playground/starterZip.ts');
    const { asset }=await importLocalFont(new File([await (await fetch('/reference.ttf')).blob()],'reference.ttf'));
    if(asset.embeddingRestricted) throw Error('Restricted asset');
    for(const l of data.layers)if(l.kind==='text')l.font={...asset.font,axes:l.font?.axes};
    const p=migrateGraph(data);
    await prepareMotionFonts(p);
    const original=JSON.stringify(p);
    window.zip=async({engine,format,include})=>{
      const result=compileProject(p,format,engine);
      if(result!==compileProject(p,format,engine)||JSON.stringify(p)!==original)throw Error('cache or mutation');
      const bytes=createStarterZip(result,format,include?{licensedFontBytes:new Map([[asset.id,asset.bytes]])}:undefined);
      const uri=await new Promise(resolve=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.readAsDataURL(new Blob([bytes]));
      });
      return {uri,code:result.code};
    };
  },project);
  for(const engine of ['css','animejs','framer-motion'])for(const format of ['tsx','jsx']){
    if(process.argv[2]==='quick' && (engine!=='css'||format!=='tsx'))continue;
    const result=await page.evaluate(args=>window.zip(args),{engine,format,include:true});

    if(format==='tsx')assert.deepEqual(strictTsx(result.code),[]);
    const root=await buildStarter(Buffer.from(result.uri.split(',')[1],'base64'),engine,format);
    const app=await preview({root,preview:{port:0,host:'127.0.0.1'}});
    try{await Promise.all(browsers.map(b=>run(b,app.resolvedUrls.local[0],engine+'-'+format)))}
    finally{await app.close()}
  }
  }
}finally{await Promise.all(browsers.map(b=>b.close()));await server.close()}
