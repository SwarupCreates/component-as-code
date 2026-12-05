import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
const examples='বাংলা সুন্দর\nनमस्ते दुनिया\nمرحبا بالعالم\nHello e\u0301';
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine.name()==='chromium'?{channel:'chrome'}:{});
 try{
  const context=await browser.newContext({viewport:{width:1440,height:920},reducedMotion:'reduce'});const requests=[];
  await context.route(/^https?:\/\/(?!127\.0\.0\.1:)/,route=>route.abort());
  await context.route('https://fonts.googleapis.com/css2?*',route=>{requests.push(new URL(route.request().url()));return route.fulfill({contentType:'text/css',body:'/* offline fixture */'});});
  const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(8000);
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await page.goto((process.env.CAC_TYPOGRAPHY_ORIGIN ?? 'http://127.0.0.1:4317')+'/#playground');
  await click('Text Tool (T)');const bounds=await page.locator('.artboard').boundingBox();await page.mouse.click(bounds.x+bounds.width*.3,bounds.y+bounds.height*.35);
  const editor=page.getByRole('textbox',{name:'Canvas text'});await editor.fill(examples);await editor.press('Control+Enter');
  const layer=page.locator('.artboard [data-native-text]');await layer.waitFor();assert.equal(await layer.textContent(),examples);
  const families=await layer.evaluate(e=>e.style.fontFamily);
  for(const name of ['Noto Sans Bengali','Noto Sans Devanagari','Noto Sans Arabic'])assert.ok(families.includes(name),families);
  await click('Font family');
  await page.getByRole('button',{name:'Filter font scripts',exact:true}).click();
  const script=page.getByRole('combobox',{name:'Font script',exact:true});const id=await script.getAttribute('aria-controls');await script.click();await page.locator('[id="'+id+'"]').getByRole('option',{name:'Bengali',exact:true}).click();
  assert.equal(await page.getByRole('button',{name:'Inter',exact:true}).count(),0);
  await click('Noto Serif Bengali');assert.match(await layer.evaluate(e=>e.style.fontFamily),/^"?Noto Serif Bengali"?,/);
  await page.waitForFunction(()=>localStorage.getItem('cac.saved-components.v1')?.includes('Noto Serif Bengali'));
  await page.reload();await layer.waitFor();assert.equal(await layer.textContent(),examples);
  await click('Preview');assert.equal(await page.locator('.preview-hit [data-native-text]').textContent(),examples);
  await click('Design');await page.locator('.layer-panel [data-layer-kind="text"] .layer-row').click();await click('Edit text');
  await editor.fill('مرحبا بالعالم');await editor.press('Control+Enter');
  assert.equal(await layer.evaluate(e=>getComputedStyle(e).direction),'rtl');
  assert.ok(requests.length>=3);assert.ok(requests.every(u=>[...u.searchParams.keys()].every(k=>['family','display'].includes(k))));
  assert.deepEqual(errors,[]);
  console.log('Passed script filtering, mixed Unicode persistence, fallback stack, RTL text and no authored-text font requests in '+engine.name());
 }finally{await browser.close();}
}
