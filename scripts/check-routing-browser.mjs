import { chromium, webkit } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

const phase = process.argv[2] ?? 'after';
const output = process.env.CAC_QA_CAPTURE;
if (output) await mkdir(output, {recursive:true});
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium ? {channel:'chrome'} : {});
  try {
    const page = await browser.newPage({viewport:{width:1650,height:940},reducedMotion:'reduce'});
    page.setDefaultTimeout(8000);
    const board = page.locator('.graph-board');
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
    await page.goto('http://127.0.0.1:4317/');
    async function load(name) {
      await page.evaluate(async name=>{
        const {createPullCordLanternProject} = await import('/src/library/templates/lanternTemplate.ts');
        const {migrateGraph} = await import('/src/playground/interactionGraph.ts');
        const project=migrateGraph(createPullCordLanternProject());
        const graph=project.interactionGraph;
        if(name!=='lantern'){
          const positions = name==='parallel' ? [[0,0],[360,0],[720,0],[360,320]]
            : name==='dense' ? [[0,0],[225,0],[0,220],[225,220]] : [[0,0],[345,0],[690,0],[345,315]];
          project.states.forEach((s,i)=>{const [x,y]=positions[i];graph.positions[s.id]={x,y};});
          const pairs=name==='parallel' ? [[0,1],[1,0],[0,1],[1,2],[1,3],[2,2]]
            : name==='dense' ? Array.from({length:12},(_,i)=>[i%4,(i+1+Math.floor(i/4))%4])
            : [[0,2],[0,3],[1,3],[3,2],[2,0]];
          graph.connections=pairs.map(([a,b],i)=>({...graph.connections[0],id:'e'+i,
            sourceVariantId:project.states[a].id,destinationStateId:project.states[b].id,
            trigger:['on-click','while-hovering','on-drag','mouse-up','after-delay','while-pressing'][i%6]}));
        }
        localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'fixture',project,updatedAt:1}]));
        localStorage.setItem('cac.active-component-id.v1','fixture');
      },name);
      await page.goto('http://127.0.0.1:4317/#playground');
      await page.reload();
      await page.getByRole('tab',{name:'Prototype',exact:true}).click();
      await board.waitFor();
      await page.evaluate(()=>document.fonts.ready);
      await page.getByLabel('Fit all variants').click();
      await page.mouse.move(0,0);
    }
    const shot=async name=>{
      if(output) await board.screenshot({path:output+'/'+engine.name()+'-'+phase+'-'+name+'.png'});
    };
    for(const name of ['lantern','parallel','obstacle','dense']){
      await load(name);
      const lines=board.locator('.graph-line');
      const pills=board.locator('.graph-pill');
      assert.equal(await lines.count(),await pills.count());
      await shot(name);
      if(phase==='before') continue;
      assert.equal(await board.locator('marker').getAttribute('orient'),'auto');
      assert.equal(await board.locator('marker path').getAttribute('fill'),'none');
      assert.ok(await lines.evaluateAll(ls=>ls.every(l=>l.getAttribute('marker-end')==='url(#graph-tip)' && l.getTotalLength()>0)));
      if(name==='parallel'){
        await pills.first().click();
        await page.getByLabel('Zoom in',{exact:true}).click();
        await shot('zoom');
        const port=await board.locator('.graph-port').nth(1).boundingBox();
        await page.mouse.move(port.x+port.width/2,port.y+port.height/2);
        await page.mouse.down(); await page.mouse.move(port.x+90,port.y-95,{steps:5});
        assert.equal(await board.locator('.pending').getAttribute('marker-end'),'url(#graph-tip)');
        await shot('drag');
        await page.keyboard.press('Escape'); await page.mouse.up();
        assert.equal(await pills.count(),6);
        await page.emulateMedia({colorScheme:'dark'});
        await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
        await shot('dark');
        await page.emulateMedia({colorScheme:'light'});
      }
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name(),phase,'passed');
  } finally {await browser.close();}
}
