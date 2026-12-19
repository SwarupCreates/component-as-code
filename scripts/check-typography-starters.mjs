import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium, webkit } from 'playwright-core';
import { createServer, preview } from 'vite';
import { extractStarter } from './build-starter.mjs';
import { fixture, verifyMotion } from './animated-typography-fixture.mjs';
import { launchExportFixture } from './isolated-preview-fixture.mjs';

const origin = process.env.CAC_TYPOGRAPHY_ORIGIN || 'http://127.0.0.1:4317';
const font = process.env.CAC_QA_ROBOTO_FLEX_TTF;
const dir = process.env.CAC_QA_CAPTURE || await mkdtemp(join(tmpdir(),'a5-'));
console.log(dir);
await mkdir(dir,{recursive:true});
const targets = ['framer-motion','animejs','css'].flatMap(engine=>['tsx','jsx'].map(format=>[engine,format]));
const mode = process.argv[2] || 'all';
const run = step => mode==='all'||mode===step;

function install(root){
  for(const args of [['install','--prefer-offline','--no-fund','--no-audit','--fetch-retries=1'],['run','build']])
    execFileSync('npm',args,{shell:process.platform==='win32',cwd:root,stdio:'inherit'});
}

async function prepare(page,data=fixture){
  await page.route('**/reference.ttf',route=>route.fulfill({path:font,contentType:'font/ttf'}));
  await page.goto(origin);
  return page.evaluate(async data=>{
    const { importLocalFont }=await import('/src/playground/localFontStore.ts');
    const { migrateGraph }=await import('/src/playground/interactionGraph.ts');
    const { prepareMotionFonts }=await import('/src/playground/textCompiler.ts');
    const { compileProject }=await import('/src/playground/engineCompiler.ts');
    const { createStarterZip }=await import('/src/playground/starterZip.ts');
    const { asset }=await importLocalFont(new File([await (await fetch('/reference.ttf')).blob()],'reference.ttf'));
    if(asset.embeddingRestricted) throw Error('Restricted asset');
    for(const l of data.layers)if(l.kind==='text')l.font={...asset.font,axes:l.font?.axes};
    const wrapped=data.layers.find(l=>l.id==='wrapped');
    wrapped.text+='\nffi e\u0301 שלום';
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
      return {uri,diagnostics:result.diagnostics,file:result.fileName,links:result.fontStylesheets};
    };
    localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'a5',project:p,updatedAt:1}]));
    localStorage.setItem('cac.active-component-id.v1','a5');
    return {axes:asset.font.metadata.axes.map(a=>a.tag)};
  },data);
}

if(run('build')||mode==='confirm'){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    const info=await prepare(page);
    console.log(info);
    for(const tag of ['wght','wdth','slnt','opsz'])assert.ok(info.axes.includes(tag));
    for(const [engine,format,include=true] of [...targets,['css','tsx',false]]){
      const name=include?engine+'-'+format:'omitted';
      const {uri,file,links,diagnostics}=await page.evaluate(params=>window.zip(params),{engine,format,include});
      const archive=Buffer.from(uri.split(',')[1],'base64');
      const root=join(dir,name);
      if(mode==='confirm'){
        const fresh=await mkdtemp(join(tmpdir(),'cac-verify-'));
        await extractStarter(archive,fresh);
        for(const path of ['src/components/'+file,'index.html','package.json','public/fonts/fonts.css','public/fonts/manifest.json'])
          assert.ok((await readFile(join(root,path))).equals(await readFile(join(fresh,path))),path);
      }else await extractStarter(archive,root);
      const read=f=>readFile(join(root,f),'utf8');
      const code=await read('src/components/'+file);
      console.log(name,archive.length,Buffer.byteLength(code),links,diagnostics);
      assert.match(code,/from ['"]react['"]/);
      assert.doesNotMatch(code,/file:\/\/|[a-z]:[\\]|localhost|127\.0\.0\.1|\/src\/playground/i);
      const deps=Object.keys(JSON.parse(await read('package.json')).dependencies);
      assert.deepEqual(deps.sort(),['react','react-dom',...(engine==='css'?[]:[engine==='animejs'?'animejs':'motion'])].sort());
      const [face]=JSON.parse(await read('public/fonts/manifest.json'));
      assert.deepEqual([face.family,face.style,face.weight,face.included],['Roboto Flex','normal','100 1000',include]);
      assert.ok(code.includes(face.alias)&&(await read('public/fonts/fonts.css')).includes('./'+face.fileName));
      if(!include){
        assert.match(await read('README.md'),/Supply each licensed file/);
        await assert.rejects(readFile(join(root,face.path)),{code:'ENOENT'});
        continue;
      }
      assert.deepEqual(await readFile(join(root,face.path)),await readFile(font));
      if(mode!=='confirm')install(root);
    }
  }finally{await browser.close()}
}

if(run('runtime')){
  for(const engine of [chromium,webkit]){
    const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
    try{
      for(const [target,format] of targets){
        const name=target+'-'+format;
        const root=join(dir,name);
        const app=await preview({root,configFile:false,preview:{host:'127.0.0.1',port:0}});
        const page=await browser.newPage({viewport:{width:1280,height:900}});
        try{
          const url=app.resolvedUrls.local[0];
          const fonts=[],external=[],errors=[];
          page.on('pageerror',err=>errors.push(err.message));
          await page.route('**/*',route=>{
            const src=route.request().url();
            if(!src.startsWith(url)){external.push(src);return route.abort()}
            if(src.endsWith('.ttf'))fonts.push(src);
            return route.continue();
          });
          await page.goto(url);
          await page.locator('[data-native-text]').first().waitFor({timeout:5000});
          const check=()=>page.evaluate(async()=>{
            await document.fonts.ready;
            return [...document.fonts].some(face=>face.family.includes('CAC Local')&&face.status==='loaded');
          });
          assert.ok(await check());
          assert.ok(await page.locator('[data-native-text]').evaluateAll(nodes=>nodes.some(n=>n.textContent.includes('ffi e\u0301 שלום'))));
          await verifyMotion(page,engine.name()+'-'+name,dir);
          assert.equal(fonts.length,1);
          assert.ok(external.every(s=>s.startsWith('https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali')));
          assert.deepEqual(errors,[]);
        }finally{
          await page.close();
          await new Promise(resolve=>app.httpServer.close(resolve));
        }
      }
    }finally{await browser.close()}
  }
}

if(run('compare')){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:1500,height:1000}});
    page.setDefaultTimeout(9000);
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
    await prepare(page);
    await page.goto(origin+'/#playground');
    await page.reload();
    const button=name=>page.getByRole('button',{name,exact:true});
    await button('Preview').click();
    async function sample(view,selector,label){
      const host=view.locator(selector).first();
      const text=host.locator('[data-native-text]').filter({hasText:'WAVE'});
      await text.waitFor({timeout:10000});
      await view.evaluate(()=>document.fonts.ready);
      const read=()=>text.evaluate(el=>[getComputedStyle(el).fontVariationSettings,el.offsetWidth,el.offsetHeight]);
      const frame=async phase=>view.screenshot({clip:await text.boundingBox(),path:join(dir,label+phase+'.png')});
      const start=await read(),before=await frame('start');
      await host.evaluate(el=>el.click());
      await view.waitForTimeout(390);
      const mid=await read(),during=await frame('mid');
      await view.waitForTimeout(900);
      const finish=await read(),after=await frame('end');
      console.log(label,start,mid,finish);
      const weight=a=>Number(a[0].match(/"wght" ([\d.]+)/)?.[1]);
      assert.ok(weight(start)===300&&weight(mid)>300&&weight(mid)<800&&weight(finish)===800);
      assert.notDeepEqual(before,during);
      assert.notDeepEqual(after,during);
      return [start.slice(1),finish.slice(1)];
    }
    const sizes=await sample(page,'.preview-hit','live');
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(m=>m.name.startsWith('cac:compile')).length),0);
    await button('Export code').click();
    const popup=page.waitForEvent('popup');
    await launchExportFixture(page);
    const tab=await popup;
    assert.deepEqual(await sample(tab,'main [data-playback-state]','isolated'),sizes);
    assert.equal(await tab.evaluate(()=>window.origin),'null');
    const headers=(await page.request.get(origin+'/export-preview.html')).headers();
    assert.match(headers['content-security-policy'],/sandbox allow-scripts;/);
    const app=await preview({root:join(dir,'framer-motion-tsx'),configFile:false,preview:{host:'127.0.0.1',port:0}});
    try{
      const starter=await browser.newPage({viewport:{width:1280,height:900}});
      await starter.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
      await starter.goto(app.resolvedUrls.local[0]);
      assert.deepEqual(await sample(starter,'[data-playback-state]','independent'),sizes);
      await starter.close();
    }finally{await app.close()}
  }finally{await browser.close()}
}

if(run('remote')){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    await page.route('**/fonts/authored-roboto-flex.ttf',route=>route.fulfill({path:font,contentType:'font/ttf'}));
    await page.goto(origin);
    const urls=await page.evaluate(async data=>{
      const { migrateGraph }=await import('/src/playground/interactionGraph.ts');
      const { prepareMotionFonts }=await import('/src/playground/textCompiler.ts');
      const { compileProject }=await import('/src/playground/engineCompiler.ts');
      data.states[1].layers.fixed.textFont={family:'Inter',weight:700,style:'italic'};
      const project=migrateGraph(data);
      await prepareMotionFonts(project);
      return compileProject(project,'tsx','css').fontStylesheets;
    },fixture);
    console.log(urls);
    assert.ok(urls.some(u=>u.includes('Roboto+Flex:opsz,slnt,wdth,wght@8..144,-10..0,25..151,100..1000')));
    assert.ok(urls.some(u=>u.includes('Inter:ital')&&u.includes('@1,')&&/,(700|100\.\.900)&/.test(u)));
    const host=await browser.newPage();
    host.on('response',res=>console.log(res.status(),new URL(res.url()).host));
    host.on('requestfailed',req=>console.log(req.failure()));
    await host.setContent(urls.map(url=>'<link rel="stylesheet" href="'+url+'">').join('')+
      '<span style="font:80px Roboto Flex">WAVE</span><i style="font:italic 700 30px Inter">Test</i><div style="font-family:Noto Sans Bengali">বাংলা</div>');
    const faces=await host.evaluate(async()=>{
      await document.fonts.ready;
      return [...document.fonts].filter(face=>face.status==='loaded').map(f=>[f.family,f.weight,f.style]);
    });
    console.log(faces);
    assert.ok(faces.some(([name,weight])=>name.includes('Roboto Flex')&&weight==='100 1000'));
    const span=host.locator('span');
    for(const [tag,a,b] of [['wght',300,800],['wdth',75,130],['opsz',10,55],['slnt',0,-8]]){
      const glyph=async value=>{
        await span.evaluate((el,[tag,value])=>el.style.fontVariationSettings='"'+tag+'" '+value,[tag,value]);
        return span.screenshot();
      };
      assert.ok(!(await glyph(a)).equals(await glyph(b)),tag);
      console.log(tag,'remote glyph changed');
    }
  }finally{await browser.close()}
}

if(run('fallback')){
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    const local=structuredClone(fixture);
    local.layers.find(l=>l.id==='wrapped').text='Wrapped first line\nSecond line';
    local.states[0].interactions[0].transition.easing='quick';
    local.states[1].interactions[0].transition.easing='gentle';
    local.states[1].layers.wrapped.textTypography.lineHeightUnit='auto';
    local.states[0].interactions[0].transition.layerTiming.fixed={
      easing:'custom-spring',spring:{stiffness:160,damping:19,mass:1},durationMs:850};
    await prepare(page,local);
    const {uri,links}=await page.evaluate(async()=>{
      const {convertSvgToReactComponent}=await import('/src/playground/svgToReact.ts');
      const svg=convertSvgToReactComponent('<svg xmlns="http://www.w3.org/2000/svg" onload="attack()"><path d="M0 0L10 10" onclick="attack()"/><script>attack()</script></svg>');
      if(!svg||!svg.includes('path')||/attack|onload|onclick|<script/i.test(svg))throw Error('unsafe SVG');
      const {compileTextFrames}=await import('/src/playground/textCompiler.ts');
      const {compileProject}=await import('/src/playground/engineCompiler.ts');
      const p=JSON.parse(localStorage.getItem('cac.saved-components.v1'))[0].project;
      const layer=p.layers.find(l=>l.id==='whole');
      layer.font={family:'Lato',weight:400,style:'normal'};
      for(const patch of [{weight:700},{style:'italic'},{family:'Montserrat'},{axes:{XXXX:5}}]){
        p.states[1].layers.whole={textFont:{...layer.font,...patch}};
        const {states,warnings}=compileTextFrames(p,layer);
        if(states[0].frame.key===states[1].frame.key||!warnings.some(w=>w.includes('discretely')))throw Error(JSON.stringify(patch));
      }
      p.states[1].layers.whole={textFont:{...layer.font,localAsset:{id:'a'.repeat(32),format:'ttf'}}};
      if(!compileProject(p,'tsx','css').diagnostics.some(w=>w.includes('Local font unavailable')))throw Error('missing asset warning');
      return window.zip({engine:'css',format:'jsx',include:false});
    });
    assert.deepEqual(links,[]);
    const root=await mkdtemp(join(dir,'restore-'));
    await extractStarter(Buffer.from(uri.split(',')[1],'base64'),root);
    const [face]=JSON.parse(await readFile(join(root,'public/fonts/manifest.json'),'utf8'));
    assert.equal(face.included,false);
    await install(root);
    const app=await preview({root,configFile:false,preview:{host:'127.0.0.1',port:0}});
    try{
      const host=await browser.newPage();
      const url=app.resolvedUrls.local[0];
      const blocked=[];
      await host.route('**/*',r=>{
        if(r.request().url().startsWith(url))return r.continue();
        blocked.push(r.request().url());
        return r.abort();
      });
      const whole=host.locator('[data-native-text]').filter({hasText:'WAVE'});
      const loaded=async()=>{
        await whole.waitFor({timeout:5000});
        return host.evaluate(async()=>{
          await document.fonts.ready;
          return [...document.fonts].some(f=>f.family.includes('CAC Local')&&f.status==='loaded');
        });
      };
      await host.goto(url);
      assert.equal(await loaded(),false);
      await copyFile(font,join(root,'dist/fonts',face.fileName));
      await host.reload();
      assert.ok(await loaded());
      const click=()=>host.locator('button').evaluate(b=>b.click());
      const timing=el=>getComputedStyle(el).transitionTimingFunction;
      await click();
      await host.waitForTimeout(320);
      const quick=await whole.evaluate(timing);
      const custom=await host.locator('[data-native-text]').filter({hasText:'Fixed'}).evaluate(timing);
      await host.waitForTimeout(900);
      assert.match(await whole.evaluate(el=>getComputedStyle(el).fontVariationSettings),/"wght" 800/);
      assert.equal(await host.locator('[data-native-text]').filter({hasText:'Wrapped'}).evaluate(el=>getComputedStyle(el).lineHeight),'normal');
      await click();
      await host.waitForTimeout(250);
      const gentle=await whole.evaluate(timing);
      assert.equal(new Set([quick,custom,gentle]).size,3);
      for(const value of [quick,custom,gentle])assert.match(value,/linear\(/);
      await host.waitForTimeout(1000);
      assert.match(await whole.evaluate(el=>getComputedStyle(el).fontVariationSettings),/"wght" 300/);
      assert.deepEqual(blocked,[]);
      console.log('Static boundaries, SVG, missing and restored local-only font, Quick/Gentle/custom and auto line height passed');
      await host.close();
    }finally{await app.close()}
  }finally{await browser.close()}
}

if(run('instances')){
  const root=join(dir,'animejs-jsx');
  const server=await createServer({root,plugins:[{name:'twins',enforce:'pre',transform(code,id){
    if(id.endsWith('/src/main.jsx'))return code.slice(0,code.indexOf('createRoot('))+
      'window.roots=[1,2].map(()=>{const host=document.body.appendChild(document.createElement("div"));'+
      'const root=createRoot(host);root.render(<ExportedComponent />);return root;});';
  }}],server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
  await server.listen();
  try{
    const url=server.resolvedUrls.local[0];
    for(const engine of [chromium,webkit]){
      const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
      try{
        const page=await browser.newPage();
        const errors=[];
        page.on('pageerror',err=>errors.push(err.message));
        await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
        await page.goto(url);
        const buttons=page.locator('[data-playback-state]');
        await buttons.nth(1).waitFor({timeout:6000});
        const weights=()=>page.locator('[data-native-text]').filter({hasText:'WAVE'}).evaluateAll(nodes=>
          nodes.map(el=>Number(getComputedStyle(el).fontVariationSettings.match(/"wght" ([\d.]+)/)[1])));
        await buttons.first().evaluate(el=>el.click());
        await page.waitForTimeout(410);
        const [a,b]=await weights();
        assert.ok(a>300&&a<800&&b===300);
        await page.evaluate(()=>window.roots[0].unmount());
        await buttons.first().evaluate(el=>el.click());
        await page.waitForTimeout(1250);
        assert.deepEqual(await weights(),[800]);
        assert.deepEqual(errors,[]);
        console.log(engine.name(),'independent twins and mid-motion unmount passed');
      }finally{await browser.close()}
    }
  }finally{await server.close()}
}
