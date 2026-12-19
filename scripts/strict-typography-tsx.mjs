import path from 'node:path';
import ts from 'typescript';
export function strictTsx(source) {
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
