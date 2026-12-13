import { chromium, webkit } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';
const origin='http://127.0.0.1:4317/';
const capture=process.env.CAC_QA_CAPTURE;
if(capture) await mkdir(capture,{recursive:true});
for(const engine of [chromium,webkit]){
  const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
  try{
    const page=await browser.newPage({viewport:{width:960,height:820}});
    const shot=async name=>{if(capture)await page.screenshot({path:capture+'/'+engine.name()+'-'+name+'.png'});};
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,route=>route.abort());
    await page.goto(origin+'#playground',{waitUntil:'domcontentloaded'});
    await page.locator('.cac-startup').waitFor();
    await page.waitForFunction(()=>document.querySelector('.brand-mark')?.dataset.cacLogoPlaying==='true');
    await shot('brand');
    await page.setViewportSize({width:375,height:710});
    await page.waitForFunction(()=>+document.querySelector('.cac-startup')?.style.opacity<.85);
    await shot('transfer');
    assert.ok(await page.locator('.topbar').evaluate(el=>Number(getComputedStyle(el).zIndex)>9999));
    await page.locator('.cac-startup').waitFor({state:'hidden'});
    await page.waitForTimeout(550);
    await shot('landing');
    const mark=await page.locator('.brand-mark').boundingBox();
    assert.ok(mark.x>=0 && mark.x<70 && mark.y<70);
    await page.setViewportSize({width:960,height:820});
    await page.getByRole('button',{name:'Export code',exact:true}).click();
    const ring=page.locator('.export-generation-status .ring');
    await ring.waitFor();
    await ring.evaluate(el=>{
      const observer=new MutationObserver(()=>{
        if(el.querySelector('.progress-active').getAttribute('d').endsWith('Z') &&
          !el.querySelector('.progress-track').getAttribute('d')){
          window.sawCompleteRing=true;
          observer.disconnect();
        }
      });
      observer.observe(el,{attributes:true,subtree:true});
    });
    await shot('export');
    await page.waitForFunction(()=>document.querySelector('.export-generation-status .ring')?.dataset.completing);
    await shot('completing');
    await page.locator('.export-code-box[aria-busy=false]').waitFor();
    assert.equal(await page.evaluate(()=>window.sawCompleteRing),true);
    await page.getByRole('button',{name:'Close export modal'}).click();
    await page.evaluate(async()=> (await import('/scripts/progress-fixture.mjs')).mount());
    await page.locator('#demo svg').last().waitFor();
    const inspect=()=>page.evaluate(()=>{
      let minimum=Infinity;
      const samples=(p,n)=>{
        if(!p.getAttribute('d'))return [];
        const len=p.getTotalLength();
        return Array.from({length:n+1},(_,i)=>p.getPointAtLength(len*i/n));
      };
      for(const svg of document.querySelectorAll('#demo svg')){
        const [track,active]=svg.querySelectorAll('path');
        const value=svg.getAttribute('aria-valuenow');
        if(value==='0' && active.getAttribute('d'))throw Error('zero');
        if(value==='100' && track.getAttribute('d'))throw Error('full');
        if(value==='100' && svg.classList.contains('ring') && !active.getAttribute('d').endsWith('Z'))throw Error('seam');
        const a=samples(active,64),b=samples(track,80);
        const {width,height}=svg.viewBox.baseVal;
        for(const p of [...a,...b]) if(Math.min(p.x,p.y,width-p.x,height-p.y)<1.98)throw Error('clipped');
        for(const p of a)for(const q of b)minimum=Math.min(minimum,Math.hypot(p.x-q.x,p.y-q.y)-4);
      }
      return minimum;
    });
    for(const theme of ['light','dark','custom']){
      await page.emulateMedia({colorScheme:theme==='dark'?'dark':'light'});
      if(theme==='custom')await page.evaluate(()=>{
        const root=document.querySelector('#demo');
        root.style.setProperty('--md-sys-color-primary','#963d66');
        root.style.setProperty('--md-sys-color-secondary-container','#f5d7e7');
        root.style.setProperty('--md-sys-color-surface','#fff7fb');
      });
      await page.waitForTimeout(160);
      await shot(theme);
      const gap=await inspect();
      console.log(engine.name(),theme,'min visible gap',gap);
      assert.ok(gap>=3.95);
    }
    const sizes=await page.locator('#demo svg').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON()));
    for(let i=0;i<7;i++){
      await page.waitForTimeout(340);
      await shot('motion-'+i);
      assert.ok(await inspect()>=3.95);
    }
    assert.deepEqual(await page.locator('#demo svg').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().toJSON())),sizes);
    await page.evaluate(async()=>{
      const {progressPaths}=await import('/src/components/progressGeometry.ts');
      for(const svg of [...document.querySelectorAll('#demo svg')].slice(0,4)){
        const [track,active]=svg.querySelectorAll('path');
        const circle=svg.classList.contains('ring');
        const wavy=svg.getAttribute('aria-label').endsWith('1') || svg.getAttribute('aria-label').endsWith('3');
        const draw=(time,value)=>progressPaths(circle,wavy,svg.viewBox.baseVal.width,value,time);
        for(const time of [0,1,649,900,1200,1499,1500,1749,1750,2999,3000,4500,5999,6000]){
          for(const value of [undefined,.0001,.05,.89,.9999]){
            const paths=draw(time,value);
            if(/NaN|Infinity/.test(paths.active+paths.track))throw Error('invalid paths');
            if(!paths.active || !paths.track)continue;
            track.setAttribute('d',paths.track);
            active.setAttribute('d',paths.active);
            for(const a of [0,active.getTotalLength()])for(const b of [0,track.getTotalLength()]){
              const p=active.getPointAtLength(a),q=track.getPointAtLength(b);
              if(Math.hypot(p.x-q.x,p.y-q.y)<7.95)throw Error('cap clearance at '+time);
            }
          }
        }
      }
    });
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.waitForTimeout(100);
    const paths=()=>page.locator('#demo path').evaluateAll(ps=>ps.map(p=>p.getAttribute('d')));
    const frozen=await paths();await page.waitForTimeout(160);assert.deepEqual(await paths(),frozen);
    assert.deepEqual(errors,[]);
    console.log(engine.name(),'passed');
  } finally{await browser.close();}
}
