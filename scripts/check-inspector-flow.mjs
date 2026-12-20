import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium, webkit } from 'playwright-core';
const output=process.env.CAC_QA_CAPTURE;
if(output)await mkdir(output,{recursive:true});
for(const type of [chromium,webkit]){
const browser=await type.launch(type===chromium?{channel:'chrome'}:{});
try{
const page=await browser.newPage({viewport:{width:1440,height:800}});
page.setDefaultTimeout(7000);
await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
await page.addInitScript(()=>{
const project={fileName:'ScrollFixture',motionEngine:'css',layers:[{id:'shape',name:'Rectangle',kind:'shape',shapeType:'rectangle',visible:true}],states:[{id:'base',name:'Default',isBase:true,root:{},layers:{shape:{width:110,height:100,x:0,y:0,strokeWidth:4}},interactions:[]}]};
localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'fixture',updatedAt:1,project}]));localStorage.setItem('cac.active-component-id.v1','fixture')
});
await page.goto('http://127.0.0.1:4317/#playground');
await page.locator('.layer-panel [data-layer-id="shape"] .layer-row').first().click();
const panel=page.locator('.inspector');
const read=w=>panel.evaluate((p,w)=>{
p.closest('.workbody').style.gridTemplateColumns='260px minmax(0,1fr) '+w+'px';
const body=p.querySelector('.inspector-body');
return [p.offsetWidth,document.documentElement.scrollHeight-innerHeight,body.clientHeight,body.scrollHeight,body.scrollWidth-body.clientWidth,[p,...p.querySelectorAll('*')].filter(e=>/auto|scroll/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight).map(e=>[e.className,e.clientHeight,e.scrollHeight])]},w);

const button=name=>panel.getByRole('button',{name,exact:true});
const height=()=>panel.locator('.inspector-body').evaluate(e=>e.scrollHeight);
const effect=panel.locator('.effect-head .effect-name').first();
const sample=async locator=>locator.evaluate(async trigger=>{
  const body=trigger.closest('.inspector-body');
  const heights=[body.scrollHeight];
  if(trigger.classList.contains('effect-add'))trigger.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  else trigger.click();
  const until=performance.now()+650;
  while(performance.now()<until){
    await new Promise(resolve=>requestAnimationFrame(resolve));
    heights.push(body.scrollHeight);
  }
  return [...new Set(heights)];
});
const check=async width=>{
  const [w,documentOverflow,view,content,horizontal,owners]=await read(width);
  assert.deepEqual([w,documentOverflow,horizontal,owners.map(row=>row[0])],[width,0,0,['inspector-body']]);
  const bad=await panel.evaluate(p=>{
    const body=p.querySelector('.inspector-body');
    const sections=[...body.children].filter(e=>e.offsetHeight>0);
    return sections.some((e,i)=>i>0&&e.getBoundingClientRect().top<sections[i-1].getBoundingClientRect().bottom-1);
  });
  assert.equal(bad,false);
  return [view,content];
};
await read(240);
const add=panel.locator('.effect-add');
await add.click();
const inserted=await sample(add);
assert.ok(inserted.length>3,JSON.stringify(inserted));
for(const width of [240,260,280,300,320,375]){
  const [view,expanded]=await check(width);
  const collapse=await sample(effect);
  assert.ok(collapse.length>3&&await height()<expanded-100,JSON.stringify(collapse));
  await effect.focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(65);
  await page.keyboard.press('Space');
  await page.waitForTimeout(50);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(650);
  assert.equal(await effect.getAttribute('aria-expanded'),'true');
  assert.ok(Math.abs(await height()-expanded)<=1);
  await check(width);
  console.log(type.name(),width,view,expanded,collapse.length,'heights');
  if(output&&(width===240||width===375)){
    await panel.locator('.inspector-body').evaluate(e=>e.scrollTop=e.scrollHeight);
    await panel.screenshot({path:output+'/'+type.name()+'-'+width+'.png'});
  }
}
for(const title of ['Position','Dimensions & appearance','Fill','Stroke','Effects']){
  const toggle=button(title);
  await toggle.focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(600);
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.ok(await toggle.evaluate(e=>e===document.activeElement&&document.getElementById(e.getAttribute('aria-controls')).offsetHeight===0));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(620);
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
}
const removed=await sample(button('Remove shadow'));
assert.ok(removed.length>3&&removed.at(-1)<removed[0],JSON.stringify(removed));
await page.emulateMedia({reducedMotion:'reduce'});
await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
await add.click();await add.press('Enter');
await effect.click();
assert.equal(await panel.locator('.effect-row input').count(),0);
await effect.click();
assert.ok(await panel.locator('.effect-row input').count()>0);
await button('Fill color').click();
await button('Fill linear gradient').click();
const before=await height();
await button('Fill gradient settings').click();
const floating=page.getByRole('dialog',{name:'Fill gradient settings'});
await floating.waitFor();
assert.equal(await height(),before);
assert.equal(await floating.evaluate(e=>getComputedStyle(e).position),'fixed');
await page.keyboard.press('Escape');
await floating.waitFor({state:'hidden'});
await panel.evaluate(e=>e.closest('.workbody').style.removeProperty('grid-template-columns'));
await page.setViewportSize({width:390,height:844});
await page.waitForTimeout(250);
assert.equal(await page.evaluate(()=>document.documentElement.scrollHeight-innerHeight),0);
console.log(type.name(),'insertion, reversal, keyboard, removal, reduced motion, floating gradient and mobile passed');
}finally{await browser.close()}
}
