import assert from 'node:assert/strict';
import { chromium,webkit } from 'playwright-core';
import { preview } from 'vite';
import { readFileSync } from 'node:fs';
const base='/component-as-code/';
const server=await preview({base,preview:{host:'127.0.0.1',port:0}});
const root=process.env.CAC_LIVE_WEB==='1'?'https://swarupcreates.github.io/component-as-code/':server.resolvedUrls.local[0];
const out=process.env.CAC_QA_CAPTURE;
const version=JSON.parse(readFileSync('package.json')).version;
try{
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{});
 try{
 const p=await browser.newPage({reducedMotion:'reduce'});
 p.setDefaultTimeout(12000);
 p.on('pageerror',e=>console.error(e.message));
 const settings=async()=>{
   await p.locator('.personalize-fab').click();
   await p.getByRole('tab',{name:'Settings'}).click();
   await p.getByRole('group',{name:'Web channel'}).waitFor();
   assert.equal(await p.locator('.update-banner,.update-dot,[data-symbol="install_desktop"]').count(),0);
 };
 const select=async name=>p.getByRole('group',{name:'Web channel'}).getByRole('button',{name,exact:true}).click();
 let bad=false;
 await p.route('https://api.github.com/**',route=>{
   const tag=route.request().url().split('/tags/')[1];
   if(!tag)return route.abort();
   const name='CAC-'+tag.slice(1)+'-windows-x64-setup.exe';
   return route.fulfill({json:{tag_name:tag,draft:false,prerelease:tag.includes('nightly'),assets:[name,...(tag.includes('nightly')?['arm64.apk','ipad-unsigned.ipa'].map(s=>'CAC-'+tag.slice(1)+'-'+s):[])]
     .map(name=>({name,size:123,state:'uploaded',browser_download_url:bad?'https://example.org/setup.exe':
     'https://github.com/SwarupCreates/component-as-code/releases/download/'+tag+'/'+name}))}});
 });
 const ready=async channel=>{
   await p.waitForURL(url=>url.pathname===base+channel+'/');
   await p.locator('.cac-startup').waitFor({state:'hidden'});
   await p.locator('.personalize-fab:visible,.mobile-menu:visible').first().waitFor();
 };
 await p.goto(root+'#library');await ready('nightly');
 const card=p.locator('.desktop-promotion');
 await card.locator('a[href$="setup.exe"]').waitFor();
 assert.ok((await card.locator('a').getAttribute('href')).includes('/v'+version+'/'));
 if(!process.env.CAC_LIVE_WEB){
   for(const [label,suffix] of [['Android','arm64.apk'],['iPadOS','ipad-unsigned.ipa'],['Windows','setup.exe']]){
     await card.getByRole('button',{name:label,exact:true}).click();
     assert.ok((await card.locator('a').getAttribute('href')).endsWith(suffix));
   }
 }
 if(out)await card.screenshot({path:out+'/'+engine.name()+'-card.png'});
 await p.goto(root+'#playground');await ready('nightly');
 const rename=async name=>{
   await p.getByRole('button',{name:/File name:/}).click();
   const input=p.getByRole('textbox',{name:'Component file name'});
   await input.fill(name);await input.press('Enter');
 };
 await p.evaluate(()=>{
   const write=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
     if(k==='cac.saved-components.v1')throw Error('full');
     return write.call(this,k,v);
   };
   window.restore=()=>{Storage.prototype.setItem=write;};
 });
 await rename('Nightly only');
 await p.locator('.save-status[data-save-status="error"]').waitFor();
 await settings();await select('Stable');
 await p.locator('.release-settings [role=alert]').filter({hasText:'could not be saved'}).waitFor();
 assert.equal(await p.evaluate(()=>localStorage.getItem('cac.webChannel')),null);
 await p.evaluate(()=>window.restore());
 await select('Stable');await ready('stable');
 const saved=await p.evaluate(()=>localStorage.getItem('cac.saved-components.v1'));
 assert.ok(saved.includes('Nightly only'));
 await rename('Stable only');
 await p.locator('.save-status[data-save-status="saved"]').waitFor();
 assert.equal(await p.evaluate(()=>localStorage.getItem('cac.saved-components.v1')),saved);
 assert.ok(await p.evaluate(()=>localStorage.getItem('cac.stable.saved-components.v1').includes('Stable only')));
 await p.goto(root+'#library');await ready('stable');
 await card.locator('a[href*="/v0.1.0/"]').waitFor();
 await settings();
 if(out)await p.locator('.release-settings').screenshot({path:out+'/'+engine.name()+'-stable.png'});
 await select('Nightly');await ready('nightly');
 assert.equal(await p.evaluate(()=>localStorage.getItem('cac.webChannel')),'nightly');
 bad=true;
 await p.setViewportSize({width:340,height:740});
 await p.goto(root+'#library');await ready('nightly');
 await card.waitFor();await p.waitForTimeout(500);
 assert.equal(await card.locator('a').getAttribute('href'),'https://github.com/SwarupCreates/component-as-code/releases');
 assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth));
 await p.setViewportSize({width:1280,height:800});
 await p.goto(root+'#playground');await ready('nightly');
 await p.getByRole('button',{name:/File name: Nightly only/}).waitFor();
 console.log(engine.name(),'channel selection, save failure, isolated workspaces, preference, installer and fallback passed');
 }finally{await browser.close();}
}
}finally{await server.close();}
