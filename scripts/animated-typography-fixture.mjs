import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { project } from './state-typography-fixture.mjs';
export const fixture = structuredClone(project);
const [base, next] = fixture.states;
fixture.states = [base,next];
for (const state of fixture.states) {
  state.interactions = [{id:state.id+'-click',trigger:'on-click',action:'change-to',
    destinationStateId:state===base ? next.id : base.id,
    transition:{animation:'smart-animate',durationMs:1000,easing:'linear',delayMs:60,layerTiming:{
      fixed:{easing:'bouncy',durationMs:850,delayMs:80},
      wrapped:{easing:'custom-bezier',bezier:[.2,0,.25,1],durationMs:800},
    }}}];
}
const face = fixture.layers[0].font;
fixture.layers.push({...fixture.layers[0],id:'whole',name:'Whole',text:'WAVE',
  font:{...face,weight:300,axes:{wght:300,wdth:75}},
  typography:{...fixture.layers[0].typography,sizing:'fixed',size:62}});
base.layers.whole={width:370,height:96,y:170};
next.layers.whole={textAxes:{wght:800,wdth:130}};
next.layers.cac.textRuns=[{id:'middle',start:1,end:2,style:{axes:{wght:860,wdth:142,slnt:-8,opsz:55}}}];
next.layers.cac.textTypography={size:106,letterSpacing:3,lineHeight:1.4};
fixture.layers.find(l=>l.id==='fixed').font=face;
next.layers.fixed.textAxes={wght:700};
next.layers.fixed.textFill='#b41422';
next.layers.fixed.textFillOpacity=.55;
fixture.layers.find(l=>l.id==='wrapped').text+='\nবাংলা 👩‍💻';

export async function verifyMotion(page,label,capture){
  const whole=page.locator('[data-native-text]').filter({hasText:'WAVE'});
  await whole.waitFor({timeout:5000});
  await page.waitForTimeout(150);
  const read=()=>page.evaluate(()=>{
    const nodes=[...document.querySelectorAll('[data-native-text]')];
    const find=text=>nodes.find(n=>n.textContent.includes(text));
    const axis=(node,tag)=>Number(getComputedStyle(node).fontVariationSettings.split(',').find(x=>x.includes(tag))?.trim().split(' ').at(-1));
    const rich=find('CAC'), whole=find('WAVE'),fixed=find('Fixed');
    return {slant:axis(rich.children[1],'slnt'),optical:axis(rich.children[1],'opsz'),
      line:parseFloat(getComputedStyle(rich).lineHeight),w:axis(whole,'wght'),width:axis(whole,'wdth'),runs:[...rich.children].map(n=>axis(n,'wght')),
      style:getComputedStyle(rich).fontSize,spacing:getComputedStyle(rich).letterSpacing,
      x:getComputedStyle(rich.parentElement).transform,auto:rich.offsetWidth,wrap:find('Wrapped').offsetHeight,
      spring:getComputedStyle(fixed).transitionTimingFunction,springWeight:axis(fixed,'wght'),fixedSize:parseFloat(getComputedStyle(fixed).fontSize),fixed:[fixed.offsetWidth,fixed.offsetHeight],color:getComputedStyle(fixed).color};
  });
  const raster=async phase=>page.screenshot({clip:await whole.boundingBox(),path:capture?resolve(capture,label+'-'+phase+'.png'):undefined});
  const click=()=>page.locator('button').evaluate(button=>button.click());
  const start=await read(), before=await raster('before');
  assert.equal(start.w,300);
  await click();
  const peak=await page.evaluate(async()=>{
    const fixed=[...document.querySelectorAll('[data-native-text]')].find(n=>n.textContent.includes('Fixed'));
    const until=performance.now()+405;
    let peak=0;
    while(performance.now()<until){
      await new Promise(resolve=>requestAnimationFrame(resolve));
      const tag=getComputedStyle(fixed).fontVariationSettings.split(',').find(s=>s.includes('wght'));
      peak=Math.max(peak,Number(tag.trim().split(' ').at(-1)));
    }
    return peak;
  });
  assert.ok(peak>700&&peak<=1000,'spring peak '+peak);
  const mid=await read(),during=await raster('mid');
  assert.ok(mid.w>300&&mid.w<800&&mid.width>75&&mid.width<130,JSON.stringify(mid));
  assert.ok(mid.runs[1]>400&&mid.runs[1]<860&&mid.runs[0]===400&&mid.runs[2]===400);
  assert.ok(mid.slant<0&&mid.slant>-8&&mid.optical>14&&mid.optical<55,JSON.stringify(mid));
  assert.ok(mid.line>start.line&&mid.line<148.4);
  assert.notEqual(mid.x,start.x);
  assert.match(mid.spring,/linear\(/);
  assert.ok(mid.fixedSize!==20);
  assert.ok(parseFloat(mid.spacing)>0&&parseFloat(mid.spacing)<3);
  assert.notDeepEqual(during,before);
  const last=await read();
  await click();
  await page.waitForTimeout(100);
  const reversed=await read();
  assert.ok(reversed.w>300&&reversed.w<800&&Math.abs(reversed.w-last.w)<125,JSON.stringify({last,reversed}));
  await page.waitForTimeout(1200);
  assert.equal((await read()).w,300);
  await click();await page.waitForTimeout(1250);
  const end=await read(),after=await raster('after');
  assert.notDeepEqual(after,during);
  assert.deepEqual([end.w,end.width,end.style,end.spacing],[800,130,'106px','3px']);
  assert.deepEqual(end.runs,[400,860,400]);
  assert.equal(end.springWeight,700);
  const selected=page.locator('[data-native-text] [data-text-run="segment-1"]');
  const axes=await selected.evaluate(el=>getComputedStyle(el).fontVariationSettings);
  assert.match(axes,/slnt" -8/);
  assert.match(axes,/opsz" 55/);
  assert.ok(await page.locator('[data-native-text]').evaluateAll(nodes=>nodes.some(n=>n.textContent.includes('\nবাংলা 👩‍💻'))));
  assert.ok(end.auto>start.auto&&end.wrap>start.wrap,JSON.stringify({start,end}));
  assert.deepEqual(end.fixed,start.fixed);
  assert.ok(Math.abs(end.line-148.4)<.01);
  assert.match(end.color,/180, 20, 34, 0.55/);
  assert.notEqual(end.color,start.color);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.waitForFunction(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  await click();
  await page.waitForTimeout(240);
  assert.equal(await whole.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
  assert.equal((await read()).w,300);
  console.log(label,mid.w,mid.width,mid.runs,mid.style,'spring peak',peak,'passed');
}
