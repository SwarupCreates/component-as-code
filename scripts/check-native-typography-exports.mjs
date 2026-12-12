import assert from 'node:assert/strict';
import path from 'node:path';
import { chromium, webkit } from 'playwright-core';
import ts from 'typescript';
import { createServer, preview } from 'vite';
import { buildStarter } from './build-starter.mjs';

function strictTsx(source) {
  const options={jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,
    moduleResolution:ts.ModuleResolutionKind.Bundler,strict:true,noEmit:true,noUnusedLocals:true,noUnusedParameters:true,skipLibCheck:true};
  const host=ts.createCompilerHost(options,true);
  const filename=path.resolve('src','__virtual__','NativeTypographyFixture.tsx');
  const original=host.getSourceFile.bind(host);
  host.fileExists=f=>path.resolve(f)===filename||ts.sys.fileExists(f);
  host.readFile=f=>path.resolve(f)===filename?source:ts.sys.readFile(f);
  host.getSourceFile=(f,v,onError,create)=>path.resolve(f)===filename?ts.createSourceFile(filename,source,v):original(f,v,onError,create);
  const program=ts.createProgram([filename],options,host);
  return ts.getPreEmitDiagnostics(program,program.getSourceFile(filename)).map(d=>ts.flattenDiagnosticMessageText(d.messageText,'\n'));
}
const server=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom'});
const fonts = [
  { name: 'Google Sans Flex', file: process.env.CAC_QA_GOOGLE_FLEX_TTF, axis: 'ROND', values: [0,100], range: [1,1000] },
  { name: 'Roboto Flex', file: process.env.CAC_QA_ROBOTO_FLEX_TTF, axis: 'wdth', values: [25,151], range: [100,1000] },
].filter(font => font.file);
const browsers = [];

async function checkRasters(root, engine, format) {
  const app = await preview({ root, configFile: false, preview: { host: '127.0.0.1', port: 0 } });
  try {
    for (const [browserName, browser] of browsers) {
      const page = await browser.newPage({ reducedMotion: 'reduce' });
      try {
        await page.route('https://fonts.googleapis.com/css2?*', route => {
          const family = new URL(route.request().url()).searchParams.get('family')?.split(':')[0];
          const index = fonts.findIndex(font => font.name === family);
          if (index < 0) return route.abort();
          const font = fonts[index];
          return route.fulfill({ contentType: 'text/css', body: '@font-face{font-family:"' + font.name +
            '";font-weight:' + font.range.join(' ') + ';src:url(https://fonts.gstatic.com/cac-test-' + index + '.ttf) format("truetype");}' });
        });
        await page.route('https://fonts.gstatic.com/cac-test-*.ttf', route => {
          const index = Number(/cac-test-(\d+)\.ttf$/.exec(route.request().url())?.[1]);
          return route.fulfill({ path: fonts[index].file, contentType: 'font/ttf', headers: { 'access-control-allow-origin': '*' } });
        });
        await page.goto('http://127.0.0.1:' + app.httpServer.address().port);
        const fixed = page.getByText('Frame metric fixture', { exact: true }).and(page.locator('span[dir="auto"]'));
        const metric = await fixed.evaluate(el => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return { height: el.clientHeight, line: getComputedStyle(el).lineHeight,
            tracking: getComputedStyle(el).letterSpacing,
            inset: range.getBoundingClientRect().top - el.getBoundingClientRect().top };
        });
        assert.equal(metric.height, 80);
        assert.equal(metric.line, '30px');
        assert.equal(metric.tracking, '-1px');
        assert.ok(metric.inset > 49 && metric.inset < 67, JSON.stringify(metric));
        const label = page.locator('span[dir="auto"]:not([aria-hidden])').filter({ hasText: 'Intrinsic width fixture' });
        const paragraph = page.locator('span[dir="auto"]:not([aria-hidden])').filter({ hasText: 'Measured wrapped paragraph' });
        await page.waitForFunction(() => {
          const nodes = [...document.querySelectorAll('span[dir="auto"]:not([aria-hidden])')];
          const label = nodes.find(node => node.textContent.startsWith('Intrinsic width fixture'));
          return label?.offsetWidth > 120 && label?.offsetHeight === 48 &&
            nodes.find(node => node.textContent.startsWith('Measured wrapped paragraph'))?.offsetHeight > 60;
        });
        assert.equal(await paragraph.evaluate(el => el.offsetWidth), 130);
        assert.equal(await label.evaluate(el => el.offsetHeight), 48);
        assert.equal(await label.evaluate(el => getComputedStyle(el).color), 'rgba(20, 88, 172, 0.65)');
        assert.equal(await paragraph.evaluate(el => getComputedStyle(el).fontKerning), 'none');
        assert.equal(await paragraph.evaluate(el => getComputedStyle(el).textDecorationLine), 'underline');
        const rich = page.locator('[data-text-run="rich-accent"]').filter({ visible: true });
        assert.equal(await rich.textContent(), 'Accent');
        assert.deepEqual(await rich.evaluate(node => [getComputedStyle(node).fontSize, getComputedStyle(node).textDecorationLine]),
          ['36px', 'line-through']);
        assert.match(await rich.evaluate(node => getComputedStyle(node).color), /0\.53333|136, 0, 102/);
        for (const font of fonts) {
          const samples = page.getByText('Hbd8gyp', { exact: true }).and(page.locator('span[dir="auto"]'))
            .filter({ visible: true });
          await samples.first().waitFor();
          const glyphs = await samples.all();
          const pair = [];
          for (const glyph of glyphs) {
            if (!(await glyph.evaluate((node, family) => node.style.fontFamily.includes(family), font.name))) continue;
            assert.ok(await glyph.evaluate(async (node, family) =>
              (await document.fonts.load('400 32px "' + family + '"', node.textContent)).some(face => face.status === 'loaded'), font.name));
            pair.push(await glyph.screenshot());
          }
          assert.equal(pair.length, 2);
          assert.ok(!pair[0].equals(pair[1]), font.name + ' generated glyphs must change');
        }
        console.log(browserName, engine, format, 'Starter ZIP rendered with actual local variable font bytes');
      } finally { await page.close(); }
    }
  } finally { await app.close(); }
}

try {
  const {createInitialProject,createIconDefaults}=await server.ssrLoadModule('/src/playground/defaults.ts');
  const {compileProject: generateComponentCode}=await server.ssrLoadModule('/src/playground/engineCompiler.ts');
  const {createStarterZip}=await server.ssrLoadModule('/src/playground/starterZip.ts');
  if (fonts.length) {
    for (const engine of [chromium, webkit]) browsers.push([engine.name(), await engine.launch(engine === chromium ? { channel: 'chrome' } : {})]);
  }
  for(const engine of ['framer-motion','animejs','css']){
    const project=createInitialProject();project.motionEngine=engine;project.fileName='NativeTypographyFixture';
    const content='Bangla: বাংলা && <React> 👩‍💻';
    project.layers.push({id:'text-fixture',name:'Native text',kind:'text',visible:true,text:content,
      font:{family:'Inter',weight:700,style:'italic',axes:{opsz:29}},
      typography:{size:36,lineHeight:1.6,letterSpacing:-0.4,align:'center',wrap:true},
      animation:{effect:'typewriter',unit:'character',delay:60}});
    project.states[0].layers['text-fixture']={...createIconDefaults(),width:240,height:90};
    project.layers.push({ id: 'frame-metrics', name: 'Frame metrics', kind: 'text', visible: true,
      text: 'Frame metric fixture', typography: { size: 20, lineHeightUnit: 'percent', lineHeight: 150,
        letterSpacingUnit: 'percent', letterSpacing: -5, align: 'right', verticalAlign: 'bottom', wrap: true } });
    project.states[0].layers['frame-metrics']={...createIconDefaults(),x:205,y:0,width:180,height:80};
    project.layers.push({ id: 'auto-width', name: 'Auto width fixture', kind: 'text', visible: true,
      text: 'Intrinsic width fixture\nSecond line', typography: { size: 20, lineHeight: 1.2, letterSpacing: 0,
        align: 'left', wrap: true, sizing: 'auto-width' } });
    project.states[0].layers['auto-width']={...createIconDefaults(),x:-235,y:20,width:20,height:10,
      textFill:'#1458ac',textFillOpacity:.65};
    project.layers.push({ id: 'auto-height', name: 'Auto height fixture', kind: 'text', visible: true,
      text: 'Measured wrapped paragraph with several long words', typography: { size: 20, lineHeight: 1.2,
        letterSpacing: 0, align: 'left', wrap: true, sizing: 'auto-height', kerning: 'none', underline: true } });
    project.states[0].layers['auto-height']={...createIconDefaults(),x:-235,y:-110,width:130,height:12};
    project.layers.push({ id: 'rich-text', name: 'Rich text fixture', kind: 'text', visible: true, text: 'Accent body',
      typography: { size: 18, lineHeight: 1.25, letterSpacing: 0, align: 'start', wrap: false, sizing: 'auto-width' },
      runs: [{ id: 'rich-accent', start: 0, end: 6, style: { size: 36, fill: '#880066', fillOpacity: 0.75, strikethrough: true } }] });
    project.states[0].layers['rich-text'] = { ...createIconDefaults(), x: 205, y: -125, width: 20, height: 20 };
    for (const [index, font] of fonts.entries()) {
      for (const [sample, value] of font.values.entries()) {
        const id = 'variable-' + index + '-' + sample;
        const script = font.axis === 'ROND' ? { min: 0, max: 100, initial: 0 } : { min: 25, max: 151, initial: 100 };
        project.layers.push({ id, name: id, kind: 'text', visible: true, text: 'Hbd8gyp',
          font: { family: font.name, weight: 400, style: 'normal', axes: { [font.axis]: value }, metadata: {
            variants: [{ style: 'normal', weight: 400 }], scripts: ['Latin'],
            axes: [{ tag: font.axis, ...script }, { tag: 'wght', min: font.range[0], max: font.range[1], initial: 400 }],
          } }, typography: { size: 32, lineHeight: 1, letterSpacing: 0, align: 'start', wrap: false } });
        project.states[0].layers[id] = { ...createIconDefaults(), x: 0, y: -92 + (index * 2 + sample) * 42, width: 200, height: 34 };
      }
    }
    for(const format of ['tsx','jsx']){
      const output=generateComponentCode(project,format);
      assert.equal(output.fontStylesheets.length,2 + fonts.length);
      assert.ok(output.fontStylesheets.some(u=>u.includes('Inter:ital,opsz,wght@1,14..32,700')));
      assert.ok(output.fontStylesheets.some(u=>u.includes('Noto+Sans+Bengali:wght@700')));
      assert.ok(output.fontStylesheets.every(u=>!new URL(u).searchParams.has('text')));
      assert.ok(output.code.includes('rich-accent') && output.code.includes('--cac-text-fill-opacity'));
      const localRange = structuredClone(project);
      localRange.layers.find(layer => layer.id === 'rich-text').runs[0].style.font = {
        family: 'Range Fixture Local', style: 'normal', weight: 400,
        localAsset: { id: 'a'.repeat(32), format: 'ttf' },
      };
      assert.ok(generateComponentCode(localRange, format).localFonts.some(font => font.id === 'a'.repeat(32)),
        'A font referenced only by a range must reach the preview and ZIP asset manifest');
      assert.ok(output.code.includes('বাংলা')&&output.code.includes('cac-native-text-unit')&&output.code.includes('prefers-reduced-motion'));
      if(format==='tsx')assert.deepEqual(strictTsx(output.code),[]);
      const archive=Buffer.from(createStarterZip({...output,fontStylesheets:[...output.fontStylesheets,
        'https://example.invalid/css2?family=Inter&display=swap',
        'https://fonts.googleapis.com/css2?family=Inter&display=swap&text=secret']},format));
      assert.ok(archive.includes(Buffer.from(output.code)));
      assert.ok(archive.includes(Buffer.from('referrerpolicy="no-referrer" href="https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@1,14..32,700&amp;display=swap"')));
      assert.ok(!archive.includes(Buffer.from('example.invalid'))&&!archive.includes(Buffer.from('text=secret')));
      const root = await buildStarter(archive,engine,format);
      if (fonts.length) await checkRasters(root, engine, format);
      console.log(engine+' '+format+' typography Starter ZIP built with safe font links');
    }
  }
} finally {
  await Promise.all(browsers.map(([, browser]) => browser.close()));
  await server.close();
}
