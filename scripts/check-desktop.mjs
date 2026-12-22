import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { checkRenderedSymbols,officialSymbols } from './symbol-fixture.mjs';
import { chooseField } from './material-select-fixture.mjs';
import { chromium } from 'playwright-core';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn, execFileSync } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

// Attach only to our own disposable WebView2 profile. Never use the real editor profile.
const profile = await mkdtemp(join(tmpdir(), 'cac-webview-'));
const output = process.env.CAC_QA_CAPTURE;
if (output) await mkdir(output, { recursive: true });
const exe = 'src-tauri/target/release/component-as-code.exe';
// Optional two-binary storage rehearsal. Never install a package in this test.
const previous = process.env.CAC_QA_STABLE_EXE || process.env.CAC_QA_ALPHA2_EXE;
let baseline;
async function launch(restart = false, binary = exe) {
  const started = Date.now();
  const app = spawn(binary, [], { env: {
    ...process.env, WEBVIEW2_USER_DATA_FOLDER: profile,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=0 --remote-debugging-address=127.0.0.1 --host-resolver-rules="MAP * ~NOTFOUND"',
  }});
  let browser;
  try {
    let port;
    for (let i = 0; i < 150 && !port; i++) {
      for (const folder of [profile, join(profile, 'EBWebView')]) {
        port = await readFile(join(folder, 'DevToolsActivePort'), 'utf8').then(s => Number(s.split('\n')[0])).catch(() => null);
        if (port) break;
      }
      if (port && !(await fetch('http://127.0.0.1:'+port+'/json/version').then(r=>r.ok).catch(()=>false))) port=undefined;
      if (!port) await wait(100);
    }
    assert.ok(port, 'Isolated WebView2 debug endpoint unavailable');
    browser = await chromium.connectOverCDP('http://127.0.0.1:' + port);
    const context = browser.contexts()[0];
    const page = context.pages()[0] ?? await context.waitForEvent('page', {timeout:5000});
    page.setDefaultTimeout(6000);
    const button = name => page.getByRole('button',{name,exact:true});
    const click = name => button(name).click();
    const tab = name => page.getByRole('tab',{name,exact:true}).click();
    const board = page.locator('.artboard');
    const shot = async name => { if (output) await page.screenshot({path:join(output,name+'.png')}); };
    await page.waitForURL('https://tauri.localhost/**', {waitUntil:'domcontentloaded'});
    await page.locator('.cac-startup').waitFor();
    if (!restart) await shot('startup');
    await page.locator('.cac-startup').waitFor({state:'hidden'});
    console.log('Launch through logo landing (ms)',Date.now()-started);
    await page.locator('.lib-card').first().waitFor();
    await wait(900);
    if(binary===exe){
      assert.equal(await page.locator('.desktop-promotion').count(),0);
      await checkRenderedSymbols(page,officialSymbols);
      console.log('WebView2 local symbols',officialSymbols.length);
    }
    if (!restart) await shot('library');
    const result = await page.evaluate(async () => {
      const denied = await window.__TAURI_INTERNALS__.invoke('plugin:opener|open_url', {url:'about:blank'}).then(()=>false,()=>true);
      const csp = (await fetch('/')).headers.get('content-security-policy');
      const harness = await (await fetch('/export-preview.html')).text();
      const frame = document.createElement('iframe');
      // Chromium may render inert srcdoc text. Check executable content separately.
      frame.srcdoc = '<script>parent.cacFrameRan=true</script>';
      document.body.append(frame);
      await new Promise(resolve=>setTimeout(resolve,150));
      const url = URL.createObjectURL(new Blob(['<p>frame probe</p>'], {type:'text/html'}));
      frame.src = url;
      await new Promise(resolve=>setTimeout(resolve,200));
      const blocked = !window.cacFrameRan && !frame.contentDocument?.querySelector('p');
      frame.remove();
      URL.revokeObjectURL(url);
      return {denied, blocked, csp, harness: harness.includes('Preparing component')};
    });
    console.log({denied:result.denied, blocked:result.blocked, harness:result.harness});
    assert.ok(result.denied && result.blocked && !result.harness);
    assert.match(result.csp,/frame-src 'none'/);
    const installed = binary===previous ? (process.env.CAC_QA_STABLE_EXE?'0.1.0':'0.1.0-alpha.2') : JSON.parse(await readFile('package.json','utf8')).version;
    const security = await page.evaluate(async () => {
      const invoke = window.__TAURI_INTERNALS__.invoke;
      return [
        await invoke('plugin:app|version'),
        await invoke('plugin:updater|check').then(()=>false,e=>String(e)),
        await invoke('check_update',{nightly:false,version:'0.0.1'}).then(()=>false,e=>String(e))
      ];
    });
    assert.equal(security[0],installed);
    assert.match(security[1],/not allowed|denied/i);
    assert.match(security[2],/metadata could not be verified/i);
    if (!restart || (previous && binary===exe)) {
      await click('Personalize theme');
      await tab('Settings');
      await button('Check for updates').waitFor({timeout:15000});
      assert.equal(await page.locator('.update-banner,.update-dot').count(),0);
      assert.ok((await page.locator('.release-settings').innerText()).includes(installed));
      await wait(480);
      await shot('native-settings-'+installed);
      await click('Close personalization panel');
    }
    console.log('Native version, downgrade and direct updater denial',installed);
    await page.locator('.nav-playground').first().click();
    await page.locator('.artboard').waitFor();
    await wait(1100);
    console.log('Design viewport and document',await page.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight]));
    if (!restart) await shot('design');
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(m=>m.name.startsWith('cac:compile:')).length),0);
    console.log('Passed WebView2 startup, isolation and Design');
    const doc = () => page.evaluate(()=>JSON.parse(localStorage.getItem('cac.saved-components.v1')).find(x=>x.id===localStorage.getItem('cac.active-component-id.v1')).project);
    const snapshot = async () => {
      const project=await doc();
      const fonts=await page.evaluate(()=>new Promise((resolve,reject)=>{
        const open=indexedDB.open('cac-local-fonts');
        open.onerror=()=>reject(open.error);
        open.onsuccess=()=>{
          const keys=open.result.transaction('faces').objectStore('faces').getAllKeys();
          keys.onsuccess=()=>{open.result.close();resolve(keys.result)};
          keys.onerror=()=>reject(keys.error);
        };
      }));
      assert.ok(fonts.length && project.layers.some(l=>l.kind==='path'));
      assert.ok(Object.keys(project.interactionGraph.positions).length);
      const theme=await page.evaluate(()=>document.documentElement.dataset.theme);
      assert.equal(theme,'dark');
      const digest=createHash('sha256').update(JSON.stringify(project)).digest('hex');
      console.log('Profile',installed,digest,fonts,theme,project.interactionGraph.positions);
      return {digest,fonts,theme};
    };
    if (restart) {
      const project = await doc();
      assert.ok(project.layers.some(l=>l.text==='CAC Alpha'));
      assert.ok(project.layers.some(l=>l.kind==='shape'));
      assert.equal(project.motionEngine,'css');
      assert.equal(project.interactionGraph.connections.length,1);
      if (process.env.CAC_QA_ROBOTO_FLEX_TTF) {
        await page.waitForFunction(()=>Array.from(document.fonts).some(f=>f.family.includes('CAC Local') && f.status==='loaded'));
      }
      if(previous) assert.deepEqual(await snapshot(),baseline);
      await shot('restored-'+installed);
      if(binary===previous) return;
      console.log('Passed relaunch, saved layers, graph and engine');
      await click('Personalize theme');
      await click('Dark theme');
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
      await wait(420);
      await shot('dark');
      await click('Light theme');
      await click('Create custom theme');
      await page.getByLabel('Primary seed hex value',{exact:true}).fill('#934e89');
      await click('Apply');
      await page.waitForFunction(()=>document.documentElement.dataset.palette.startsWith('custom:'));
      await page.keyboard.press('Escape');
      await wait(450);
      await shot('custom');
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('.cac-startup').waitFor({state:'hidden'});
      assert.ok(await page.evaluate(()=>document.documentElement.dataset.palette.startsWith('custom:')
        && matchMedia('(prefers-reduced-motion: reduce)').matches
        && !document.getAnimations().some(a=>a.id==='cac-enter')));
      await shot('reduced');
      console.log('Passed themes, reload and reduced motion');
      if (process.env.CAC_QA_LINK) {
        await page.locator('.nav-contribute').first().click();
        await page.getByRole('link',{name:/Start a pull request/}).click();
        await wait(700);
        assert.ok(page.url().startsWith('https://tauri.localhost/') && context.pages().length===1);
        console.log('External link kept editor isolated');
      }
      return;
    }
    await click('New component');
    await click('Create component');
    await page.locator('.project-engine-dialog').waitFor({state:'hidden'});
    const rect = await board.boundingBox();
    const x = rect.x+rect.width/2, y = rect.y+rect.height/2;
    await page.keyboard.press('r');
    await page.mouse.move(x-150,y-100);
    await page.mouse.down();
    await page.mouse.move(x+150,y+100,{steps:8});
    await page.mouse.up();
    await board.locator('[data-layer-kind=shape]').first().waitFor();
    if (!previous && !restart) {
      await click('Individual corners');
      const radius=page.getByRole('spinbutton',{name:'Top left radius'});
      await radius.fill('24');
      await radius.press('Enter');
      await page.keyboard.press('Escape');
      await click('Corner smoothing');
      await click('iOS');
      await page.keyboard.press('Escape');
      assert.ok((await board.locator('[data-layer-kind=shape] svg path').first().getAttribute('d')).includes('C'));
      await click('Outer stroke');
      await board.locator('mask[id$="-alignment"]').first().waitFor({state:'attached'});
      await shot('outer-stroke');
      await click('Center stroke');
    }
    if(previous){
      await page.keyboard.press('p');
      await page.mouse.click(x-118,y+68);
      await page.mouse.click(x-90,y+44);
      await page.mouse.click(x-60,y+68);
      await page.keyboard.press('Enter');
      await board.locator('[data-layer-kind=path]').first().waitFor();
    }
    await page.keyboard.press('t');
    await page.mouse.click(x-80,y-15);
    const editor = page.getByRole('textbox',{name:'Canvas text'});
    await editor.fill('CAC');
    await editor.press('Control+Enter');
    const text = board.locator('[data-layer-kind=text]');
    await text.dblclick({position:{x:10,y:10}});
    await editor.fill('CAC Alpha');
    await editor.press('Control+Enter');
    await board.getByText('CAC Alpha',{exact:true}).waitFor();
    if (process.env.CAC_QA_ROBOTO_FLEX_TTF) {
      await click('Font family');
      await chooseField(page.getByLabel('Font source',{exact:true}),'local');
      await page.getByLabel('Choose local font files',{exact:true}).setInputFiles(process.env.CAC_QA_ROBOTO_FLEX_TTF);
      await page.getByRole('dialog',{name:'Choose a font'}).getByRole('button',{name:/roboto-flex[.]ttf$/i}).click();
      await page.waitForFunction(()=>document.querySelector('.artboard [data-native-text]')?.style.fontFamily.includes('CAC Local'));
      await shot('font');
    }
    await click('Import SVG');
    const markup = page.getByLabel('Raw SVG markup',{exact:true});
    await markup.fill('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><script>window.cacSvgRan=true</script></svg>');
    assert.ok(await button('Add SVG to canvas').isDisabled());
    await page.locator('input[type=file][accept*=svg]').setInputFiles({name:'Sample.svg',mimeType:'image/svg+xml',
      buffer:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="#4080da"/></svg>')});
    await click('Add SVG to canvas');
    assert.equal(await page.evaluate(()=>window.cacSvgRan),undefined);
    await shot('artwork');
    await click('My Files');
    await click('Change animation engine');
    await click('CSS');
    await click('Apply engine');
    await page.locator('.project-engine-dialog').waitFor({state:'hidden'});
    await tab('Prototype');
    await click('Duplicate variant');
    const nodes = page.locator('.graph-node');
    await nodes.nth(1).waitFor();
    const center = async el => {const r=await el.boundingBox();return [r.x+r.width/2,r.y+r.height/2];};
    if(previous){
      const [nx,ny]=await center(nodes.nth(1));
      await page.mouse.move(nx,ny);
      await page.mouse.down();
      await page.mouse.move(nx,ny+72,{steps:8});
      await page.mouse.up();
      await wait(400);
    }
    await page.mouse.move(...await center(nodes.first().locator('.graph-port')));
    await page.mouse.down();
    await page.mouse.move(...await center(nodes.nth(1)),{steps:8});
    await page.mouse.up();
    await page.locator('.graph-pill').first().click();
    await chooseField(page.getByLabel('Interaction trigger').last(),'on-click');
    await wait(400);
    await shot('graph');
    await click('Preview');
    await page.locator('.preview-hit').click();
    await wait(600);
    await shot('preview');
    assert.match(await page.locator('.canvas-label').textContent(), /State 2/);
    console.log('Preview reached State 2');
    await click('Design');
    await click('Export code');
    const ready = () => page.locator('.export-code-box[aria-busy=false]').waitFor();
    await ready();
    await shot('export');
    console.log('Exported', (await page.locator('.export-code-box pre code').textContent()).length);
    const download = async (label,source) => {
      const event = page.waitForEvent('download',{timeout:6000});
      await click('Download '+label);
      const file = await event;
      const path = await file.path();
      const bytes = await readFile(path);
      if (source) assert.equal(bytes.toString('utf8'),source);
      else if (process.env.CAC_QA_ROBOTO_FLEX_TTF) assert.ok(bytes.includes(await readFile(process.env.CAC_QA_ROBOTO_FLEX_TTF)));
      console.log('Verified',file.suggestedFilename(),bytes.length);
    };
    for (const language of ['TSX','JSX']) {
      if (language==='JSX') {await click('JSX');await ready();}
      const source = await page.locator('.export-code-box pre code').textContent();
      if (process.env.CAC_QA_CLIPBOARD) {
        await click('Copy '+language);
        await button('Copied!').waitFor();
        await button('Copy '+language).waitFor();
        console.log('Clipboard success',language);
      }
      if (process.env.CAC_QA_DOWNLOADS) await download(language,source);
    }
    if (process.env.CAC_QA_DOWNLOADS) {
      if (process.env.CAC_QA_ROBOTO_FLEX_TTF) await page.getByRole('button',{name:/Include local fonts/}).click();
      await download('ZIP');
      await click('SVG Components');
      await download('JSX',await page.locator('.export-code-box pre code').textContent());
    }
    await click('Close export modal');
    await wait(600);
    if(previous){
      await click('Personalize theme');
      await click('Dark theme');
      await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
      await page.keyboard.press('Escape');
      await wait(500);
      baseline=await snapshot();
      await shot('baseline-'+installed);
    }
    console.log('Saved', (await doc()).layers.map(l=>l.kind));
  } catch (error) {
    if (browser && output) await browser.contexts()[0].pages()[0]?.screenshot({path:join(output,'issue.png')}).catch(()=>{});
    throw error;
  } finally {
    await browser?.close();
    if (app.pid && app.exitCode === null) {
      execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
        `(Get-Process -Id ${app.pid}).CloseMainWindow() | Out-Null`], { windowsHide:true });
      for (let i=0; i<40 && app.exitCode===null; i++) await wait(100);
      if (app.exitCode === null) {
        app.kill();
        throw Error('Native window did not close normally');
      }
    }
    await wait(1200);
  }
}
if(previous) assert.ok(process.env.CAC_QA_ROBOTO_FLEX_TTF,'Provide a licensed font for the storage rehearsal');
await launch(false,previous || exe);
if(previous) await launch(true,previous);
await launch(true);
