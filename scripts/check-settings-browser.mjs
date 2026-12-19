import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium, webkit } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const {version}=JSON.parse(await readFile('package.json','utf8'));
import {checkRenderedSymbols,officialSymbols as icons} from './symbol-fixture.mjs';
const output=process.env.CAC_QA_CAPTURE;
const next='1.2.3';
const row={tag_name:'v'+next,published_at:'2026-12-15T00:00:00Z',body:'### Example release\n- Test fixture for Windows x64. <img src=x onerror="window.noteExecuted=true">',
  assets:['latest.json','latest.json.sig','CAC-'+next+'-windows-x64-setup.exe'].map(name=>({name}))};

for (const native of [false,true]) {
  // Replace the platform boundary only in this disposable server.
  const server=await createServer({mode:native?'desktop':'development',logLevel:'error',
    server:{host:'127.0.0.1',port:0,hmr:false},plugins:native?[{
      name:'fixture',enforce:'pre',load(id){
        if(id.endsWith('/src/nativeUpdates.ts'))return `
          export const desktop={version:async()=>${JSON.stringify(version)},verify:async()=>{},
          download:progress=>new Promise(resolve=>{
            progress(2048); window.measure=()=>progress(4096,8192); window.finish=resolve;
          }), install:async()=>{throw Error('Test installer blocked')}};
        `;
      }
    }]:[]});
  await server.listen();
  try {
    for(const engine of [chromium,webkit]){
      const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
      try{
        const page=await browser.newPage({viewport:{width:1360,height:880},reducedMotion:native?'reduce':'no-preference',hasTouch:true});
        page.setDefaultTimeout(9000);
        const el=s=>page.locator(s);
        const button=name=>page.getByRole('button',{name,exact:true});
        const tab=name=>page.getByRole('tab',{name,exact:true});
        const shot=async name=>{
          await page.waitForTimeout(330);
          if(output)await page.screenshot({path:join(output,engine.name()+'-'+name+'.png')});
        };
        let requests=0,offline=false;
        await page.route('https://api.github.com/**',route=>{
          if(route.request().url().includes('/releases/tags/'))return route.abort();
          requests++;
          return offline?route.abort():route.fulfill({json:[row,{...row,tag_name:'v2.0.0-nightly.1',
            assets:row.assets.map(a=>({name:a.name.replace(next,'2.0.0-nightly.1')}))}]});
        });
        await page.goto(server.resolvedUrls.local[0]+'#library',{waitUntil:'domcontentloaded'});
        await el('.personalize-fab').waitFor();
        await el('.cac-startup').waitFor({state:'hidden'});
        await checkRenderedSymbols(page,icons);
        assert.equal(await el('.desktop-promotion').count(),native?0:1);
        if(native){
          await el('.update-banner').waitFor();
          assert.equal(requests,1);
          await el('.personalize-fab .update-dot').waitFor();
          const boxes=await Promise.all(['.update-title','.update-action','.update-actions .icon-button'].map(s=>el(s).boundingBox()));
          assert.ok(Math.max(...boxes.map(b=>b.y))<Math.min(...boxes.map(b=>b.y+b.height)));
          await shot('banner-fixture');
          await button('Release notes').click();
          await el('.settings-label .update-dot').waitFor();
          await el('.release-settings').waitFor();
          await button('Close personalization panel').click();
          await button('Dismiss update').click();
          await el('.personalize-fab .update-dot').waitFor();
        }else assert.equal(requests,0);
        await el('.personalize-fab').click();
        await tab('Theme').click();
        await button('Dark theme').click();
        await page.waitForTimeout(400);
        await tab('Theme').focus();
        const pill=el('.personalize-head .release-tabs .segmented-active-pill');
        const node=await pill.elementHandle();
        const start=await pill.boundingBox();
        await page.keyboard.press('ArrowRight');
        const samples=await node.evaluate(async indicator=>{
          const result=[];
          const until=performance.now()+650;
          while(performance.now()<until){
            await new Promise(resolve=>requestAnimationFrame(resolve));
            if(!indicator.isConnected)throw Error('Remounted indicator');
            const {x,y,width}=indicator.getBoundingClientRect();
            result.push({x,y,width});
          }
          return result;
        });
        const end=await tab('Settings').boundingBox();
        const last=samples.at(-1);
        assert.ok(samples.every(s=>Math.abs(s.y-start.y)<=1),JSON.stringify([start,last,end]));
        assert.ok(Math.abs(last.x-end.x)<1 && Math.abs(last.width-end.width)<1,JSON.stringify([start,last,end]));
        if(!native) assert.ok(samples.some(s=>s.x>start.x+1 && s.x<end.x-1 && Math.abs(s.width-start.width)>1),JSON.stringify([start,end,samples.slice(0,8)]));
        console.log(engine.name(),native?'reduced':'spring',start,last);
        await el('.release-settings dd').getByText(next,{exact:true}).waitFor();
        const notes=el('.release-settings > details');
        assert.equal(await el('.release-settings details[open]').count(),0);
        await notes.locator('summary').press('Enter');
        await notes.locator('.release-notes').waitFor();
        assert.equal(requests,1);
        const content=await el('.release-settings').innerText();
        if(!native)assert.ok(content.toLowerCase().includes(version.includes('-nightly.')?'nightly':'stable'));
        for(const term of [version,'Changelog','Example release'])assert.ok(content.includes(term),term);
        assert.ok(content.includes('<img src=x'));
        assert.equal(await el('.release-notes img,.release-notes script').count(),0);
        assert.equal(await page.evaluate(()=>window.noteExecuted),undefined);
        assert.equal(await el('.release-settings h2').count(),0);
        await notes.locator('summary').click();
        await notes.locator('.release-notes').waitFor({state:'hidden'});
        const history=el('.release-settings section details').first();
        await history.locator('summary').click();
        await history.locator('.release-notes').waitFor();
        await history.locator('summary').click();
        await page.emulateMedia({reducedMotion:'reduce'});
        if(native){
          assert.equal(await el('.update-dot').count(),2);
          assert.ok(!content.includes('2.0.0-nightly.1'));
          await button('Nightly').click();
          await page.getByText('2.0.0-nightly.1',{exact:true}).first().waitFor();
          assert.equal(await page.evaluate(()=>localStorage.getItem('cac.updateChannel')),'nightly');
          await button('Stable').click();
          await button('Update now').waitFor();
          assert.ok(!(await el('.release-settings').innerText()).includes('2.0.0-nightly.1'));
          await shot('settings-fixture');
          await button('Update now').click();
          const progress=el('.update-transfer svg');
          await progress.waitFor();
          assert.equal(await progress.getAttribute('aria-valuenow'),null);
          await page.emulateMedia({reducedMotion:'no-preference'});
          await shot('ota-unknown');
          await page.evaluate(()=>window.measure());
          await el('[aria-valuenow="50"]').waitFor();
          assert.match(await el('.update-transfer').innerText(),/bytes/);
          await shot('progress-fixture');
          for (const width of [170,132]) {
            await progress.evaluate((svg,w)=>{svg.style.maxWidth=w+'px'},width);
            await page.waitForFunction(w=>document.querySelector('.update-transfer svg').viewBox.baseVal.width===w,width);
            const metrics=await progress.evaluate(svg=>[
              svg.getBoundingClientRect().height,svg.getScreenCTM().a,
              svg.querySelector('circle').r.baseVal.value,
              svg.querySelector('.progress-active').getBBox().height,
            ]);
            assert.ok(metrics.every((v,i)=>Math.abs(v-[10,1,2,6][i])<.05),JSON.stringify(metrics));
          }
          await page.evaluate(()=>window.finish());
          await button('Install and restart').waitFor();
          assert.equal(await el('.update-dot').count(),2);
        }else{
          assert.equal(await el('.update-dot,.update-banner,[data-symbol="install_desktop"]').count(),0);
          await shot('web-settings');
          offline=true;
          await button('Refresh releases').click();
          await el('.release-settings [role=status]').waitFor();
          await tab('Theme').click();
          await button('Light theme').click();
          await button('Create custom theme').click();
          await page.getByLabel('Primary seed hex value',{exact:true}).fill('#934e89');
          await button('Apply').click();
          await tab('Settings').click();
          await shot('custom');
          await page.reload();
          await el('.personalize-fab').click();
          await tab('Settings').click();
          await el('.release-settings [role=status]').waitFor();
          assert.ok((await notes.locator('summary').innerText()).includes(version));
          await button('Close personalization panel').click();
          await page.setViewportSize({width:375,height:740});
          await el('.mobile-menu').click();
          await el('.nav-personalize').click();
          await tab('Settings').click();
          await shot('mobile');
          await el('.release-settings > details summary').tap();
          await el('.release-settings > details .release-notes').waitFor();
          for(const width of [375,320,300,280,260,240]){
            await page.setViewportSize({width,height:740});
            await page.waitForTimeout(100);
            for(const s of ['.release-settings','.personalize-head']){
              assert.ok(await el(s).evaluate(e=>e.scrollWidth<=e.clientWidth+1),s+' '+width);
            }
          }
        }
        console.log(engine.name(),native?'update fixture':'web settings',icons.length,'icons passed');
      }finally{await browser.close()}
    }
  }finally{await server.close()}
}
