import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read=file=>readFileSync(file,'utf8');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha=git('rev-parse','HEAD');
const version=JSON.parse(read('package.json')).version;
const primary=version.includes('-nightly.')?'nightly':'stable';
const other=primary==='stable'?'nightly':'stable';
// Review this pin with the opposite channel's publication evidence before changing tracks.
const pin={stable:['0.1.0','7c75a31151cf23285b22b5581e7d0c23963961bd']};
assert.ok(pin[other],'Pin the last verified opposite channel before switching tracks');
const [previous,revision]=pin[other];
assert.equal(git('rev-parse','v'+previous+'^{commit}'),revision);
const base='/component-as-code/';
const web=resolve('dist');
function build(cwd,channel,source){
  const out=resolve(web,channel);
  execFileSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'build','--base='+base+channel+'/','--outDir',out,'--emptyOutDir'],
    {cwd,stdio:'inherit',env:{...process.env,GITHUB_SHA:source}});
  const file=out+'/version.json';
  const manifest=JSON.parse(read(file));
  assert.equal(manifest.version,channel===primary?version:previous);
  Object.assign(manifest,{channel,revision:source,distributionRevision:sha});
  writeFileSync(file,JSON.stringify(manifest));
  return manifest;
}
const stage=mkdtempSync(resolve('.web-source-'));
try{
  // Only build the reviewed editor tree. Never put source or the archive in Pages.
  const archive=stage+'/editor.tar';
  git('archive','-o',archive,revision,'src','public','index.html','vite.config.ts','package.json','package-lock.json','tsconfig.json','CHANGELOG.md');
  execFileSync('tar',['-xf',archive,'-C',stage]);
  const dependencies=file=>{
    const lock=JSON.parse(read(file));delete lock.version;delete lock.packages[''].version;return lock;
  };
  assert.deepEqual(dependencies(stage+'/package-lock.json'),dependencies('package-lock.json'),'Review archived dependencies');
  // The tagged Vite plugin reads the icon catalog relative to its working directory.
  mkdirSync(stage+'/node_modules/tech-stack-icons',{recursive:true});
  copyFileSync('node_modules/tech-stack-icons/icons.json',stage+'/node_modules/tech-stack-icons/icons.json');
  function patch(file,from,to){
    const path=stage+'/src/'+file;
    const body=read(path);
    assert.ok(body.includes(from),file+' adapter changed');
    writeFileSync(path,body.replace(from,to));
  }
  for(const file of ['WebDistribution.tsx','webDistribution.css','DeploymentUpdate.tsx'])
    copyFileSync('src/components/'+file,stage+'/src/components/'+file);
  patch('Library.tsx','import { useLibraryEntrance }',"import { DesktopPromotion } from './components/WebDistribution';\nimport { useLibraryEntrance }");
  patch('Library.tsx','{banner}','{banner}<DesktopPromotion/>');
  const settings='components/ReleaseSettings.tsx';
  patch(settings,'import changes',"import { WebChannel } from './WebDistribution';\nimport changes");
  patch(settings,'return {service,data,dismissed','return {prepare,service,data,dismissed');
  patch(settings,'</dl>','</dl><WebChannel prepare={model.prepare}/>');
  patch(settings,'Latest release</dt>','Latest Stable</dt>');
  // Keep all prior web artwork on its original keys, owned by the newer editor.
  for(const key of ['saved-components','active-component-id'])
    patch('playground/storage.ts','cac.'+key+'.v1','cac.stable.'+key+'.v1');
  patch('playground/localFontStore.ts',"'cac-local-fonts'","'cac-stable-local-fonts'");
  execFileSync(process.execPath,[resolve('node_modules/typescript/bin/tsc'),'--noEmit'],{cwd:stage,stdio:'inherit'});
  rmSync(web,{recursive:true,force:true});
  mkdirSync(web);
  const builds={[primary]:build('.',primary,sha),[other]:build(stage,other,revision)};
  writeFileSync(web+'/version.json',JSON.stringify(builds[primary]));
  writeFileSync(web+'/index.html',`<!doctype html><meta charset="utf-8"><title>Component as Code</title>
<script>
const builds=${JSON.stringify(builds)};
let channel='${primary}';
try {
  const saved=localStorage.getItem('cac.webChannel');
  if(saved==='stable'||saved==='nightly')channel=saved;
}catch{}
location.replace('./'+channel+'/?build='+builds[channel].buildId+location.hash);
</script><noscript>Enable JavaScript to open Component as Code.</noscript>`);
}finally{rmSync(stage,{recursive:true,force:true});}
