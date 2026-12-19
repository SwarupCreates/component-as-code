import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { createServer, normalizePath } from 'vite';
import { chromium, webkit } from 'playwright-core';
import { fixture, verifyMotion } from './animated-typography-fixture.mjs';
import { strictTsx } from './strict-typography-tsx.mjs';

const font = process.env.CAC_QA_ROBOTO_FLEX_TTF;
assert.ok(font, 'Provide a licensed Roboto Flex reference TTF');
const capture = process.env.CAC_QA_CAPTURE;
if (capture) await mkdir(capture,{recursive:true});
const modules=new Map();
const server=await createServer({esbuild:{jsx:'automatic'},server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error',
  plugins:[{name:'generated-typography',enforce:'pre',
    resolveId(id){if(id.startsWith('/a4-'))return normalizePath(resolve('src',id.slice(1)))},
    load(id){return modules.get(id.split('/').pop())}}]});
await server.listen();
try {
  for(const engine of [chromium,webkit]){
    const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
    try{
      const page=await browser.newPage({viewport:{width:1280,height:900}});
      const errors=[];
      page.on('pageerror',e=>{console.error(e.message);errors.push(e.message)});
      await page.route('**/fonts/authored-roboto-flex.ttf',r=>r.fulfill({path:font,contentType:'font/ttf'}));
      await page.route('**/fixture.html',r=>r.fulfill({contentType:'text/html',body:'<style>body{display:grid;place-items:center;height:100vh;margin:0}</style><main></main>'}));
      await page.goto(server.resolvedUrls.local[0]+'fixture.html');
      await page.evaluate(async data=>{
        const {migrateGraph}=await import('/src/playground/interactionGraph.ts');
        const {prepareMotionFonts}=await import('/src/playground/textCompiler.ts');
        const {compileProject}=await import('/src/playground/engineCompiler.ts');
        const p=migrateGraph(data);
        await prepareMotionFonts(p);
        const loaded=await new FontFace('Roboto Flex','url(/fonts/authored-roboto-flex.ttf)',{weight:'100 1000'}).load();
        document.fonts.add(loaded);
        window.generate=(format,target)=>{
          const result=compileProject(p,format,target);
          if(result!==compileProject(p,format,target)||p.motionEngine!=='framer-motion')throw Error('cache or engine changed');
          return result;
        };
        const fallback=structuredClone(p);
        fallback.states[1].layers.whole={textFont:{family:'Inter',style:'italic',weight:700,axes:{XXXX:9}}};
        const result=compileProject(fallback,'jsx','css');
        if(!result.diagnostics.some(x=>x.includes('XXXX')) || !result.code.includes('XXXX'))throw Error('missing fallback');
        const local=structuredClone(p);
        const id='0123456789abcdef0123456789abcdef';
        local.states[1].layers.whole={textFont:{family:'Offline',style:'normal',weight:400,localAsset:{id,format:'ttf'}}};
        const missing=compileProject(local,'tsx','css');
        if(!missing.diagnostics.some(x=>x.includes('Local font unavailable')) ||
          !missing.localFonts.some(f=>f.id===id) || !missing.code.includes('CAC Local '+id))throw Error('lost variant font');
        if(performance.getEntriesByName('cac:compile:css:tsx').length!==1)throw Error('unexpected compile');
      },fixture);
      for(const target of ['framer-motion','animejs','css'])for(const format of ['tsx','jsx']){
        const result=await page.evaluate(([format,target])=>window.generate(format,target),[format,target]);
        const label=[engine.name(),target,format].join('-');
        console.log('checking',label);
        if(format==='tsx'&&engine===chromium) assert.deepEqual(strictTsx(result.code),[]);
        if(target==='css')assert.doesNotMatch(result.code,/from ['"](motion|animejs)/);
        const name='a4-'+label+'.'+format;
        modules.set(name,result.code+"\nimport {createRoot} from 'react-dom/client';\nimport {createElement} from 'react';\nwindow.root=createRoot(document.querySelector('main'));window.root.render(createElement("+result.componentName+"));");
        await page.evaluate(name=>import('/'+name),name);
        await verifyMotion(page,label,capture);
        await page.evaluate(()=>window.root.unmount());
        await page.emulateMedia({reducedMotion:'no-preference'});
        assert.deepEqual(errors,[]);

      }
    }finally{await browser.close()}
  }
}finally{await server.close()}
