import { launchExportFixture } from './isolated-preview-fixture.mjs';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { chooseField } from './material-select-fixture.mjs';
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine.name()==='chromium'?{channel:'chrome'}:{});
 try{
 const ctx=await browser.newContext({viewport:{width:1440,height:920},reducedMotion:'reduce'});
 let urls=[];await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
 await ctx.route('https://fonts.googleapis.com/css2?*',r=>{urls.push(r.request().url());return r.fulfill({contentType:'text/css',body:'/* offline fixture */'});});
 const page=await ctx.newPage();page.setDefaultTimeout(9000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const btn=name=>page.getByRole('button',{name,exact:true});
 const vertical = name => page.getByRole('group', { name: 'Vertical text alignment' })
   .getByRole('button', { name, exact: true });
 const field=name=>page.getByRole('spinbutton',{name,exact:true});
 const set=async(name,value)=>{const f=field(name);await f.fill(value);await f.press('Enter');};
 await page.goto((process.env.CAC_TYPOGRAPHY_ORIGIN ?? 'http://127.0.0.1:4317')+'/#playground');await btn('Text Tool (T)').click();
 const b=await page.locator('.artboard').boundingBox();
 const origin={x:b.x+b.width*.3,y:b.y+b.height*.35};
 await page.mouse.move(origin.x,origin.y);
 await page.mouse.down();
 await page.mouse.move(origin.x+240,origin.y+90,{steps:5});
 await page.mouse.up();
 const editor=page.getByRole('textbox',{name:'Canvas text'});await editor.fill('Typography\nTest');await editor.press('Control+Enter');
 const layer=page.locator('.artboard [data-native-text]');
 await set('Font size','36');await set('Line height','160');await set('Letter spacing','-0.4');
 const frameTransform = await layer.evaluate(el=>el.closest('[data-layer-id]')?.style.transform);
 assert.equal(typeof frameTransform, 'string');
 const renderedLine = () => layer.evaluate(el=>getComputedStyle(el).lineHeight);
 const setMetricUnit = async (field, unit) => {
   const settings = btn('Type settings');
   if (await settings.getAttribute('aria-expanded') !== 'true') await settings.click();
   await chooseField(page.getByRole('combobox', { name: field, exact: true }), { label: unit });
   await btn('Close type settings').click();
 };
 assert.ok(Math.abs(parseFloat(await renderedLine()) - 57.6) < .05);
 await setMetricUnit('Line height unit', 'Pixels');
 await set('Line height', '41');
 assert.equal(await renderedLine(), '41px');
 await setMetricUnit('Line height unit', 'Auto');
 assert.equal(await field('Line height').getAttribute('placeholder'), 'Auto');
 assert.equal(await renderedLine(), 'normal');
 await setMetricUnit('Line height unit', 'Percent');
 await set('Line height', '160');
 await setMetricUnit('Letter spacing unit', 'Percent');
 await set('Letter spacing', '-2');
 assert.ok(Math.abs(parseFloat(await layer.evaluate(el=>getComputedStyle(el).letterSpacing)) + .72) < .01);
 await setMetricUnit('Letter spacing unit', 'Pixels');
 await set('Letter spacing','-0.4');
 assert.equal(await layer.evaluate(el=>el.closest('[data-layer-id]')?.style.transform), frameTransform);
 const typography=page.locator('.typography-controls');
 for (const width of [240,260,280,300,320,375]) {
   await page.locator('.workbody').evaluate((el,width)=>el.style.gridTemplateColumns='16.75rem minmax(0,1fr) '+width+'px',width);
   const geometry=await typography.evaluate(el=>{
     const bounds=el.getBoundingClientRect();
     const fields=Array.from(el.querySelectorAll('input,button'));
     const track=el.querySelector('[aria-label="Letter spacing"]').getBoundingClientRect();
     const line=el.querySelector('[aria-label="Line height"]').getBoundingClientRect();
     return {
       width:el.closest('.inspector').getBoundingClientRect().width,
       overflow:fields.some(field=>{const r=field.getBoundingClientRect();return r.right>bounds.right+0.5||r.left<bounds.left-0.5}),
       paired:Math.abs(track.top-line.top)<1,
     };
   });
   assert.deepEqual(geometry,{width,overflow:false,paired:true});
 }
 await page.locator('.workbody').evaluate(el=>el.style.removeProperty('grid-template-columns'));
 await btn('Justify').click();
 assert.equal(await layer.evaluate(el=>getComputedStyle(el).textAlign), 'justify');
 await btn('No wrap').click();
 assert.equal(await btn('Justify').isDisabled(), true);
 await btn('Align center').click();
 const textInset = locator => locator.evaluate(el=>{
   const range = document.createRange();
   range.selectNodeContents(el);
   return range.getBoundingClientRect().top - el.getBoundingClientRect().top;
 });
 const insetAtTop = await textInset(layer);
 await set('Font size','20');
 await set('Line height','120');
 const compactTop = await textInset(layer);
 await vertical('Align middle').click();
 const middle = await textInset(layer);
 assert.ok(middle > compactTop + 10);
 await btn('Edit text').click();
 await editor.waitFor();
 assert.ok(Math.abs(parseFloat(await editor.evaluate(el=>getComputedStyle(el).paddingBlockStart)) - (middle - compactTop)) < 1);
 await editor.press('Escape');
 await vertical('Align bottom').click();
 assert.ok(await textInset(layer) > middle + 10);
 await set('Font size','36');
 await set('Line height','160');
 assert.ok(Math.abs(await textInset(layer) - insetAtTop) < 1, 'Overflow uses top alignment');
 await btn('Font family').click();
 await page.getByRole('searchbox',{name:'Search Google Fonts'}).fill('Google Sans Flex');await btn('Google Sans Flex').click();await btn('Type settings').click();await set('Optical Size','29');
 await page.keyboard.press('Escape');
 const layout=el=>[el.style.fontSize,el.style.lineHeight,el.style.letterSpacing,el.style.textAlign,el.style.whiteSpace,el.style.fontVariationSettings,el.style.alignContent];
 const check=async el=>assert.deepEqual(await el.evaluate(layout),['36px','160%','-0.4px','center','pre','"opsz" 29','safe end']);
 await check(layer);assert.match(await layer.evaluate(el=>el.style.fontFamily),/CAC Authored google-sans-flex Latin/);
 await btn('Undo (Ctrl+Z)').click();
 assert.doesNotMatch(await layer.evaluate(e=>e.style.fontVariationSettings),/29/);
 await btn('Redo (Ctrl+Shift+Z)').click();await check(layer);
 await page.waitForFunction(()=>localStorage.getItem('cac.saved-components.v1')?.includes('"opsz":29'));
 await page.reload();await check(layer);
 await btn('Preview').click();await check(page.locator('.preview-hit [data-native-text]'));
 await btn('Export code').click();const promise=ctx.waitForEvent('page');await launchExportFixture(page);
 const tab=await promise;await check(tab.locator('main span[dir="auto"]'));await tab.close();
 await page.reload();
 const board = page.locator('.artboard');
 const box = await board.boundingBox();
 assert.ok(box);
 for (const zoom of [1, 1.25]) {
   if (zoom > 1) await btn('Zoom in').click();
   await btn('Text Tool (T)').click();
   const x = box.x + 35;
   const y = box.y + 48;
   await page.mouse.move(x, y);
   await page.mouse.down();
   await page.mouse.move(x + 330 * zoom, y + 145 * zoom, { steps: 6 });
   await page.mouse.up();
   const draft = page.locator('.native-text-draft');
   await draft.waitFor();
   const size = await draft.evaluate(el=>[el.offsetWidth, el.offsetHeight]);
   assert.ok(Math.abs(size[0] - 330) <= 1 && Math.abs(size[1] - 145) <= 1, String(size));
   await editor.fill('Dragged at ' + zoom);
   await editor.press('Control+Enter');
   const placed = board.locator('[data-layer-kind="text"]').filter({ hasText: 'Dragged at ' + zoom });
   assert.deepEqual(await placed.evaluate(el=>[el.offsetWidth, el.offsetHeight]), size);
 }
 await btn('Text Tool (T)').click();
 await page.mouse.click(box.x + 50, box.y + 60);
 await editor.press('Escape');
 assert.equal(await board.locator('[data-layer-kind="text"]').count(), 3);
 await page.waitForFunction(() => localStorage.getItem('cac.saved-components.v1')?.includes('Dragged at 1.25'));
 await page.evaluate(() => {
   const key = 'cac.saved-components.v1';
   const entries = JSON.parse(localStorage.getItem(key));
   const current = entries.find(entry => entry.id === localStorage.getItem('cac.active-component-id.v1'));
   const project = current.project;
   const child = project.layers[0];
   child.parentId = 'inner-text-fixture';
   project.layers = [
     { id: 'outer-text-fixture', kind: 'group', name: 'Outer Text Fixture', visible: true, childrenIds: ['inner-text-fixture'] },
     { id: 'inner-text-fixture', kind: 'group', name: 'Inner Text Fixture', visible: true, parentId: 'outer-text-fixture', childrenIds: [child.id] },
     child,
   ];
   const base = project.states[0];
   const props = { ...base.layers[child.id], x: 0, y: 0 };
   base.layers = {
     [child.id]: props,
     'outer-text-fixture': { ...props, width: 435, height: 280, rotation: 19, scale: 1.2 },
     'inner-text-fixture': { ...props, width: 435, height: 280, rotation: -38, scale: .8, flipX: true },
   };
   localStorage.setItem(key, JSON.stringify(entries));
 });
 await page.reload();
 const child = board.locator('[data-layer-kind="text"]');
 await child.dblclick();
 await board.locator('[data-layer-id="outer-text-fixture"].is-entered-group').waitFor();
 await child.dblclick();
 const group = board.locator('[data-layer-id="inner-text-fixture"].is-entered-group');
 await group.waitFor();
 const [start, end] = await group.evaluate(el => [[35, 47], [365, 192]].map(([left, top]) => {
   const point = document.createElement('div');
   point.style.cssText = 'position:absolute;width:0;height:0;left:' + left + 'px;top:' + top + 'px';
   (el.querySelector(':scope > [data-artwork-reflection]') ?? el).append(point);
   const { x, y } = point.getBoundingClientRect();
   point.remove();
   return { x, y };
 }));
 await btn('Text Tool (T)').click();
 await page.mouse.move(start.x, start.y);
 await page.mouse.down();
 await page.mouse.move(end.x, end.y, { steps: 6 });
 await page.mouse.up();
 const nestedDraft = group.locator('.native-text-draft');
 await nestedDraft.waitFor();
 const nestedSize = await nestedDraft.evaluate(el=>[el.offsetWidth, el.offsetHeight]);
 assert.ok(Math.abs(nestedSize[0] - 330) <= 1 && Math.abs(nestedSize[1] - 145) <= 1, String(nestedSize));
 await editor.fill('Nested reflected placement');
 await editor.press('Control+Enter');
 const nestedLayer = group.locator('[data-layer-kind="text"]').filter({ hasText: 'Nested reflected placement' });
 await nestedLayer.waitFor();
 await set('Scale', '1.25');
 const localPoints = layer => layer.evaluate(el => [[0, 0], [55, 28]].map(([left, top]) => {
   const point = document.createElement('div');
   point.style.cssText = 'position:absolute;width:0;height:0;left:' + left + 'px;top:' + top + 'px';
   el.append(point);
   const { x, y } = point.getBoundingClientRect();
   point.remove();
   return { x, y };
 }));
 const [opposite, delta] = await localPoints(nestedLayer);
 const handle = await page.locator('.artboard .is-selected .handle-se').boundingBox();
 assert.ok(handle);
 const hx = handle.x + handle.width / 2;
 const hy = handle.y + handle.height / 2;
 await page.mouse.move(hx, hy);
 await page.mouse.down();
 await page.mouse.move(hx + delta.x - opposite.x, hy + delta.y - opposite.y, { steps: 7 });
 await page.mouse.up();
 const resized = await nestedLayer.evaluate(el=>[el.offsetWidth, el.offsetHeight]);
 assert.ok(Math.abs(resized[0] - nestedSize[0] - 55) <= 1 && Math.abs(resized[1] - nestedSize[1] - 28) <= 1, String(resized));
 const [anchor] = await localPoints(nestedLayer);
 assert.ok(Math.hypot(anchor.x - opposite.x, anchor.y - opposite.y) <= 2);
 assert.equal(await field('Scale').inputValue(), '1.25');
 assert.equal(await field('Font size').inputValue(), '24');
 await btn('Undo (Ctrl+Z)').click();
 assert.deepEqual(await nestedLayer.evaluate(el=>[el.offsetWidth, el.offsetHeight]), nestedSize);
 await btn('Redo (Ctrl+Shift+Z)').click();
 assert.deepEqual(await nestedLayer.evaluate(el=>[el.offsetWidth, el.offsetHeight]), resized);
 await btn('Text Tool (T)').click();
 await page.mouse.click(start.x, start.y);
 await editor.fill('Native nested text');
 await editor.press('Control+Enter');
 const nestedAuto = group.locator('[data-layer-kind="text"]').filter({ hasText: 'Native nested text' });
 await nestedAuto.waitFor();
 assert.equal(await btn('Auto width').getAttribute('aria-pressed'), 'true');
 await btn('Edit text').click();
 await editor.fill('বাংলা हिन्दी العربية\nNative nested text');
 await editor.press('Escape');
 await btn('Auto height').click();
 await set('W', '90');
 const reflowed = await nestedAuto.evaluate(el=>[el.offsetWidth, el.offsetHeight]);
 assert.equal(reflowed[0], 90);
 assert.ok(reflowed[1] > 60);
 assert.deepEqual(errors,[]);
 console.log('Passed typography settings, supported optical axis, undo/redo, reload, live Preview and generated Preview in '+engine.name());
 } finally{await browser.close();}
}
