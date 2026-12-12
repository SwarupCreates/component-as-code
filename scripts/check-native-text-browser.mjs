import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright-core';
// Reuse the running dev server; this fixture never starts or restarts it.
const origin=process.env.CAC_TYPOGRAPHY_ORIGIN ?? 'http://127.0.0.1:4317';
const value='Hello CAC\nবাংলা <React> & नमस्ते';
const edited='Edited: "proof" & <text>';
for (const engine of [chromium,webkit]) {
 const browser=await engine.launch(engine.name()==='chromium'?{channel:'chrome'}:{});
 try {
 const context=await browser.newContext({viewport:{width:1440,height:920},reducedMotion:'reduce'});
 await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
 const page=await context.newPage(); const errors=[]; context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
 const button=name=>page.getByRole('button',{name,exact:true});
 const editor=page.getByRole('textbox',{name:'Canvas text',exact:true});
 const board=page.locator('.artboard');
 const layer=board.locator('[data-layer-kind="text"]');
 const editable=()=>board.locator('[data-native-text]');
 await page.goto(origin+'/#playground');await board.waitFor();await button('Text Tool (T)').waitFor();
 const clickCanvas=async()=>{const b=await board.boundingBox();await page.mouse.click(b.x+b.width*.30,b.y+b.height*.35);};
 await page.keyboard.press('t');assert.equal(await button('Text Tool (T)').getAttribute('aria-pressed'),'true');await clickCanvas();await editor.waitFor();
 assert.equal(await editor.evaluate(el=>el===document.activeElement),true);
 await editor.press('Escape');await editor.waitFor({state:'detached'});assert.equal(await layer.count(),0);
 await page.keyboard.press('t');await clickCanvas();await editor.fill('Click-away text');
 const away=await board.boundingBox();await page.mouse.click(away.x+away.width*.8,away.y+away.height*.75);await editor.waitFor({state:'detached'});
 assert.equal(await layer.count(),1);assert.equal(await editable().textContent(),'Click-away text');
 assert.equal(await button('Text Tool (T)').getAttribute('aria-pressed'),'false');
 await button('Undo (Ctrl+Z)').click();assert.equal(await layer.count(),0);
 await page.keyboard.press('t');await clickCanvas();await editor.fill(value);await editor.press('Control+Enter');
 await layer.waitFor();assert.equal(await editable().textContent(),value);assert.equal(await page.locator('.layer-panel [data-layer-kind="text"]').count(),1);
 await button('Undo (Ctrl+Z)').click();assert.equal(await layer.count(),0);
 await button('Redo (Ctrl+Shift+Z)').click();await layer.waitFor();
 await layer.dblclick({position:{x:10,y:10}});await editor.waitFor();assert.equal(await editor.textContent(),value);
 await editor.fill('Escape commits text');
 await editor.dispatchEvent('compositionstart');
 await editor.press('Escape');assert.ok(await editor.isVisible());
 await editor.dispatchEvent('compositionend');
 await editor.press('Escape');await editor.waitFor({state:'detached'});
 assert.equal(await editable().textContent(),'Escape commits text');
 await button('Undo (Ctrl+Z)').click();assert.equal(await editable().textContent(),value);
 await button('Edit text').click();await editor.fill(edited);await editor.press('Control+Enter');assert.equal(await editable().textContent(),edited);
 await page.waitForFunction(expected=>localStorage.getItem('cac.saved-components.v1')?.includes(expected), 'Edited:');
 await page.reload();await editable().waitFor();assert.equal(await editable().textContent(),edited);
 for(const id of ['framer-motion','animejs','css']){
   await button('Export code').click();
   await chooseExportProjectEngine(page, id);
   const popup=context.waitForEvent('page');
   await launchExportFixture(page); const tab=await popup;
   const span=tab.locator('main span[dir="auto"]');
   await span.waitFor();assert.equal(await span.textContent(),edited);assert.equal(await span.locator('text').count(),0);
   await tab.close();await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'detached'});
   await button('Preview').click();await page.locator('.preview-hit [data-native-text]').waitFor();assert.equal(await editable().textContent(),edited);
   await button('Design').click();
 }
 await page.setViewportSize({width:375,height:667});
 await page.waitForTimeout(300);
 const bounds=await page.locator('.editor-floating-toolbar').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=376,JSON.stringify(bounds));
 assert.deepEqual(errors,[]);
 console.log('Passed native text creation, click-away and IME-safe Escape commit, undo/redo, inline edit, reload, 375px toolbar, and all three Preview/export targets in '+engine.name());
 } finally {await browser.close();}
}
