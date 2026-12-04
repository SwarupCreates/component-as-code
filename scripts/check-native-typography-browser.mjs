import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine.name()==='chromium'?{channel:'chrome'}:{});
 try{
 const ctx=await browser.newContext({viewport:{width:1440,height:920},reducedMotion:'reduce'});
 let urls=[];await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
 await ctx.route('https://fonts.googleapis.com/css2?*',r=>{urls.push(r.request().url());return r.fulfill({contentType:'text/css',body:'/* offline fixture */'});});
 const page=await ctx.newPage();page.setDefaultTimeout(9000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const btn=name=>page.getByRole('button',{name,exact:true});
 const field=name=>page.getByRole('spinbutton',{name,exact:true});
 const set=async(name,value)=>{const f=field(name);await f.fill(value);await f.press('Enter');};
 const pick=async(name,choice)=>{const c=page.getByRole('combobox',{name,exact:true});const id=await c.getAttribute('aria-controls');await c.click();await page.locator('[id="'+id+'"]').getByRole('option',{name:choice,exact:true}).click();};
 await page.goto('http://127.0.0.1:4317/#playground');await btn('Text Tool (T)').click();
 const b=await page.locator('.artboard').boundingBox();await page.mouse.click(b.x+b.width*.3,b.y+b.height*.35);
 const editor=page.getByRole('textbox',{name:'Canvas text'});await editor.fill('Typography\nTest');await editor.press('Control+Enter');
 const layer=page.locator('.artboard [data-native-text]');
 await set('Font size','36');await set('Line height','1.6');await set('Letter spacing','-0.4');
 await pick('Text alignment','Center');await pick('Text wrapping','No wrap');
 await page.getByRole('searchbox',{name:'Search Google Fonts'}).fill('Inter');await btn('Inter').click();await set('Optical size','29');
 const layout=el=>[el.style.fontSize,el.style.lineHeight,el.style.letterSpacing,el.style.textAlign,el.style.whiteSpace,el.style.fontVariationSettings];
 const check=async el=>assert.deepEqual(await el.evaluate(layout),['36px','1.6','-0.4px','center','pre','"opsz" 29']);
 await check(layer);assert.ok(urls.some(u=>u.includes('Inter:opsz,wght@14..32,400')));
 await btn('Undo (Ctrl+Z)').click();
 assert.doesNotMatch(await layer.evaluate(e=>e.style.fontVariationSettings),/29/);
 await btn('Redo (Ctrl+Shift+Z)').click();await check(layer);
 await page.waitForFunction(()=>localStorage.getItem('cac.saved-components.v1')?.includes('"opsz":29'));
 await page.reload();await check(layer);
 await btn('Preview').click();await check(page.locator('.preview-hit [data-native-text]'));
 await btn('Export code').click();const promise=ctx.waitForEvent('page');await btn('Preview in New Tab').click();
 const tab=await promise;await check(tab.locator('main span[dir="auto"]'));await tab.close();
 assert.deepEqual(errors,[]);
 console.log('Passed typography settings, supported optical axis, undo/redo, reload, live Preview and generated Preview in '+engine.name());
 } finally{await browser.close();}
}
