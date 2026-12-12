import { launchExportFixture } from './isolated-preview-fixture.mjs';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
for (const engine of [chromium,webkit]) {
 const browser=await engine.launch(engine.name()==='chromium'?{channel:'chrome'}:{});
 try {
  const context=await browser.newContext({viewport:{width:1440,height:920},reducedMotion:'reduce'});const google=[];
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
  await context.route('https://fonts.googleapis.com/css2?*',r=>{google.push(r.request().url());return r.fulfill({contentType:'text/css',body:'/* test font response */'});});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
  const button=name=>page.getByRole('button',{name,exact:true});
  const board=page.locator('.artboard');const layer=board.locator('[data-native-text]');
  await page.goto((process.env.CAC_TYPOGRAPHY_ORIGIN ?? 'http://127.0.0.1:4317')+'/#playground');await board.waitFor();
  await button('Text Tool (T)').click();assert.equal(await button('Text Tool (T)').getAttribute('aria-pressed'),'true');const b=await board.boundingBox();await page.mouse.click(b.x+b.width*.3,b.y+b.height*.35);
  const editor=page.getByRole('textbox',{name:'Canvas text'});await editor.fill('Local design sample');await editor.press('Control+Enter');await layer.waitFor();
  assert.equal(google.length,0);
  await button('Font family').click();
  const search=page.getByRole('searchbox',{name:'Search Google Fonts'});
  await search.fill('Inter');await button('Inter').click();await page.waitForFunction(()=>document.querySelector('[data-native-text]').style.fontFamily.includes('Inter'));
  const pick=async(name,choice)=>{const control=page.getByRole('combobox',{name,exact:true});const id=await control.getAttribute('aria-controls');await control.click();await page.locator('[id="'+id+'"]').getByRole('option',{name:choice,exact:true}).click();};
  const italicStylesheet=page.waitForRequest(r=>r.url().includes('Inter:ital,opsz,wght@1,14..32,100..900'));
  await pick('Font variant','Bold Italic');
  await page.waitForFunction(()=>document.querySelector('[data-native-text]').style.fontStyle==='italic');
  assert.equal(await layer.evaluate(x=>x.style.fontWeight),'700');
  await italicStylesheet;
  assert.ok(!google.some(u=>u.includes('text=')||u.includes('Local design sample')));
  await page.waitForFunction(()=>localStorage.getItem('cac.saved-components.v1')?.includes('"weight":700'));
  await page.reload();await layer.waitFor();assert.equal(await layer.evaluate(x=>x.style.fontStyle),'italic');assert.match(await layer.evaluate(x=>x.style.fontFamily),/Inter/);
  await button('Export code').click();const src=await page.getByRole('dialog').locator('.export-code-box code').textContent();
  assert.ok(src.includes('https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@1,14..32,100..900'));assert.ok(src.includes('Local design sample'));
  const nav=context.waitForEvent('page');await launchExportFixture(page);const tab=await nav;
  const generated=tab.locator('main span[dir="auto"]');await generated.waitFor();assert.match(await generated.evaluate(el=>el.style.fontFamily),/Inter/);await tab.close();
  await page.keyboard.press('Escape');
  await button('Font family').click();
  await search.fill('not-a-family');await page.getByText('No matching fonts',{exact:true}).waitFor();
  assert.deepEqual(errors,[]);
  console.log('Passed keyless Google font selection, lazy requests, style/weight, reload and export in '+engine.name());
 } finally{await browser.close();}
}
