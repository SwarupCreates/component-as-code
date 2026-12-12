import { launchExportFixture } from './isolated-preview-fixture.mjs';
import { chooseExportProjectEngine } from './project-engine-fixture.mjs';
import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
const latin='e\u0301 👩‍💻 AB';
for(const engine of [chromium,webkit]){
 const browser=await engine.launch(engine.name()==='chromium'?{channel:'chrome'}:{});
 try{
  const ctx=await browser.newContext({viewport:{width:1440,height:920},reducedMotion:'no-preference'});
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
  const p=await ctx.newPage();p.setDefaultTimeout(10000);const errors=[];ctx.on('page',tab=>tab.on('pageerror',e=>errors.push(e.message)));p.on('pageerror',e=>errors.push(e.message));
  const btn=name=>p.getByRole('button',{name,exact:true});
  const select=async(name,value)=>{const f=p.getByRole('combobox',{name,exact:true});const id=await f.getAttribute('aria-controls');await f.click();await p.locator('[id="'+id+'"]').getByRole('option',{name:value,exact:true}).click();};
  await p.goto((process.env.CAC_TYPOGRAPHY_ORIGIN ?? 'http://127.0.0.1:4317')+'/#playground');await btn('Text Tool (T)').click();
  const board=p.locator('.artboard');const b=await board.boundingBox();await p.mouse.click(b.x+b.width*.3,b.y+b.height*.35);
  const editor=p.getByRole('textbox',{name:'Canvas text'});await editor.fill(latin);await editor.press('Control+Enter');
  assert.equal(await p.locator('.typography-effects').count(),0);
  await p.getByRole('tab',{name:'Prototype',exact:true}).click();
  if (await p.locator('.typography-effects:not([open]) summary').count()) await p.locator('.typography-effects summary').click();
  await select('Text animation','Typewriter');
  const stage=p.locator('.preview-hit [data-text-animation]');
  assert.equal(await board.locator('.cac-native-text-unit').count(),0);
  await btn('Preview').click();await stage.waitFor();
  assert.equal(await stage.getAttribute('aria-label'),latin);
  const typed=stage.locator('.cac-native-text-unit.typewriter');
  assert.deepEqual(await typed.allTextContents(),['e\u0301','👩‍💻','A','B']);
  assert.deepEqual(await typed.evaluateAll(items=>items.map(item=>item.style.animationDelay)),['0ms','45ms','90ms','135ms']);
  assert.equal(await typed.first().evaluate(el=>getComputedStyle(el).animationName),'cac-native-reveal');
  await p.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await typed.first().evaluate(el=>getComputedStyle(el).animationName),'none');
  await p.emulateMedia({reducedMotion:'no-preference'});
  await btn('Design').click();
  await p.getByRole('tab',{name:'Design',exact:true}).click();
  await p.locator('.layer-panel [data-layer-kind="text"] .layer-row').click();
  assert.equal(await p.locator('.typography-effects').count(),0);
  await p.getByRole('tab',{name:'Prototype',exact:true}).click();
  if (await p.locator('.typography-effects:not([open]) summary').count()) await p.locator('.typography-effects summary').click();
  await select('Text animation','Scramble');await select('Text animation unit','Word');
  await btn('Preview').click();await stage.waitFor();
  assert.ok(await stage.locator('.cac-native-text-decoy').count()>0);
  for(const id of ['framer-motion','animejs','css']){
    await btn('Export code').click();await chooseExportProjectEngine(p, id);
    const pending=ctx.waitForEvent('page');await launchExportFixture(p);const tab=await pending;
    const generated=tab.locator('[data-text-animation="scramble"]');await generated.waitFor();
    assert.equal(await generated.getAttribute('aria-label'),latin);
    assert.ok(await generated.locator('.cac-native-text-decoy').count()>0);
    await tab.close();await p.keyboard.press('Escape');await p.getByRole('dialog').waitFor({state:'detached'});
  }
  await btn('Design').click();
  await p.getByRole('tab',{name:'Design',exact:true}).click();await p.locator('.layer-panel [data-layer-kind="text"] .layer-row').click();await btn('Edit text').click();
  await editor.fill('বাংলা नमस्ते');await editor.press('Control+Enter');
  assert.equal(await p.locator('.typography-effects').count(),0);
  await p.getByRole('tab',{name:'Prototype',exact:true}).click();
  if (await p.locator('.typography-effects:not([open]) summary').count()) await p.locator('.typography-effects summary').click();
  await select('Text animation','Typewriter');await select('Text animation unit','Character');
  await btn('Preview').click();await stage.waitFor();
  assert.deepEqual(await stage.locator('.cac-native-text-unit.typewriter').allTextContents(),['বাংলা','नमस्ते']);
  assert.deepEqual(errors,[]);
  console.log('Passed grapheme, complex word fallback, reduced motion, scramble, and three export previews in '+engine.name());
 }finally{await browser.close();}
}
