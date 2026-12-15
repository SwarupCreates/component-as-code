import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium, webkit } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const {version}=JSON.parse(await readFile('package.json','utf8'));
import {checkRenderedSymbols,officialSymbols as icons} from './symbol-fixture.mjs';
const output=process.env.CAC_QA_CAPTURE;
const next='1.2.3-rc.1';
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
        const page=await browser.newPage({viewport:{width:1360,height:880},reducedMotion:'reduce'});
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
          requests++;
          return offline?route.abort():route.fulfill({json:[row,{...row,tag_name:'v2.0.0-canary.1'}]});
        });
        await page.goto(server.resolvedUrls.local[0]+'#library',{waitUntil:'domcontentloaded'});
        await el('.personalize-fab').waitFor();
        await el('.cac-startup').waitFor({state:'hidden'});
        await checkRenderedSymbols(page,icons);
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
        await tab('Theme').focus();
        await page.keyboard.press('ArrowRight');
        await el('.release-settings').getByText(next,{exact:true}).waitFor();
        assert.equal(requests,1);
        const content=await el('.release-settings').innerText();
        for(const term of [version,'2.0.0-canary.1','Changelog','Example release'])assert.ok(content.includes(term),term);
        assert.ok(content.includes('<img src=x'));
        assert.equal(await el('.release-notes img,.release-notes script').count(),0);
        assert.equal(await page.evaluate(()=>window.noteExecuted),undefined);
        assert.equal(await el('.release-settings h2').count(),0);
        if(native){
          assert.equal(await el('.update-dot').count(),2);
          await shot('settings-fixture');
          await button('Update now').click();
          const progress=el('.update-transfer svg');
          await progress.waitFor();
          assert.equal(await progress.getAttribute('aria-valuenow'),null);
          await page.evaluate(()=>window.measure());
          await el('[aria-valuenow="50"]').waitFor();
          assert.match(await el('.update-transfer').innerText(),/bytes/);
          await shot('progress-fixture');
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
          await button('Close personalization panel').click();
          await page.setViewportSize({width:375,height:740});
          await el('.mobile-menu').click();
          await el('.nav-personalize').click();
          await tab('Settings').click();
          await shot('mobile');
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
