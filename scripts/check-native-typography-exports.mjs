import assert from 'node:assert/strict';
import path from 'node:path';
import ts from 'typescript';
import { createServer } from 'vite';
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
try {
  const {createInitialProject,createIconDefaults}=await server.ssrLoadModule('/src/playground/defaults.ts');
  const {generateComponentCode}=await server.ssrLoadModule('/src/playground/codegen.ts');
  const {createStarterZip}=await server.ssrLoadModule('/src/playground/starterZip.ts');
  for(const engine of ['framer-motion','animejs','css']){
    const project=createInitialProject();project.motionEngine=engine;project.fileName='NativeTypographyFixture';
    const content='Bangla: বাংলা && <React> 👩‍💻';
    project.layers.push({id:'text-fixture',name:'Native text',kind:'text',visible:true,text:content,
      font:{family:'Inter',weight:700,style:'italic',axes:{opsz:29}},
      typography:{size:36,lineHeight:1.6,letterSpacing:-0.4,align:'center',wrap:true},
      animation:{effect:'typewriter',unit:'character',delay:60}});
    project.states[0].layers['text-fixture']={...createIconDefaults(),width:240,height:90};
    for(const format of ['tsx','jsx']){
      const output=generateComponentCode(project,format);
      assert.equal(output.fontStylesheets.length,2);
      assert.ok(output.fontStylesheets.some(u=>u.includes('Inter:ital,opsz,wght@1,14..32,700')));
      assert.ok(output.fontStylesheets.some(u=>u.includes('Noto+Sans+Bengali:wght@700')));
      assert.ok(output.fontStylesheets.every(u=>!new URL(u).searchParams.has('text')));
      assert.ok(output.code.includes('বাংলা')&&output.code.includes('cac-native-text-unit')&&output.code.includes('prefers-reduced-motion'));
      if(format==='tsx')assert.deepEqual(strictTsx(output.code),[]);
      const archive=Buffer.from(createStarterZip({...output,fontStylesheets:[...output.fontStylesheets,
        'https://example.invalid/css2?family=Inter&display=swap',
        'https://fonts.googleapis.com/css2?family=Inter&display=swap&text=secret']},format));
      assert.ok(archive.includes(Buffer.from(output.code)));
      assert.ok(archive.includes(Buffer.from('referrerpolicy="no-referrer" href="https://fonts.googleapis.com/css2?family=Inter:ital,opsz,wght@1,14..32,700&amp;display=swap"')));
      assert.ok(!archive.includes(Buffer.from('example.invalid'))&&!archive.includes(Buffer.from('text=secret')));
      await buildStarter(archive,engine,format);
      console.log(engine+' '+format+' typography Starter ZIP built with safe font links');
    }
  }
} finally {await server.close();}
