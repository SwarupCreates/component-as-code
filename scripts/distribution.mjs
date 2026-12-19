import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync as read, writeFileSync as write, mkdirSync, copyFileSync } from 'node:fs';
import semver from 'semver';

const json = f => JSON.parse(read(f,'utf8'));
const {version} = json('package.json');
const config = json('src-tauri/tauri.conf.json');
const command = process.argv[2] ?? 'validate';
const tag = 'v'+version;
const channel = semver.prerelease(version)?.[0] ?? 'stable';
assert.ok(['stable','alpha','beta','rc','nightly'].includes(channel) && semver.valid(version)===version && !version.includes('+'));
assert.equal(json('package-lock.json').version,version);
assert.equal(json('package-lock.json').packages[''].version,version);
assert.equal(config.version,'../package.json');
assert.equal(read('src-tauri/Cargo.toml','utf8').match(/^version = "([^"]+)"/m)[1],version);
assert.ok(read('src-tauri/Cargo.lock','utf8').replaceAll('\r','').includes('name = "component-as-code"\nversion = "'+version+'"'));
assert.equal(config.identifier,'com.swarupcreates.componentascode');
assert.equal(config.plugins.updater.requireSignedVersion,true);
assert.deepEqual(config.bundle.targets,['nsis']);
const notes = read('CHANGELOG.md','utf8').split(/^## /m)[1];
assert.ok(notes.startsWith(version+' '));
const git = (...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const sha = git('rev-parse','HEAD');
if(process.env.GITHUB_SHA) assert.equal(sha,process.env.GITHUB_SHA);
const release = !!process.env.RELEASE_TAG;
if(release){
  assert.equal(process.env.RELEASE_TAG,tag);
  const nightly = channel==='nightly';
  const branch = nightly ? 'feature/firstcommit-v1.0' : 'main';
  assert.equal(process.env.GITHUB_REF,'refs/heads/'+branch);
  assert.equal(git('rev-parse','refs/remotes/origin/'+branch),sha);
  if(nightly){
    assert.match(version,/^\d+\.\d+\.\d+-nightly\.[1-9]\d*$/);
    for(const old of git('tag','--list','v*').split('\n')){
      if(old!==tag && semver.valid(old.slice(1))) assert.ok(semver.gt(version,old.slice(1)),old);
    }
  }
  assert.equal(git('rev-parse','refs/tags/'+tag+'^{commit}'),sha);
}
const name = ['CAC',version,'windows-x64',channel,release?'release':'ci',sha.slice(0,12)].join('-');
console.log(name);
if(process.env.GITHUB_OUTPUT)write(process.env.GITHUB_OUTPUT,'name='+name+'\n',{flag:'a'});
const dir='delivery/';
const installer='CAC-'+version+'-windows-x64-setup.exe';
const binary='CAC-'+version+'-windows-x64.exe';
if(command==='collect'){
  mkdirSync(dir,{recursive:true});
  const root='src-tauri/target/release/';
  copyFileSync(root+'component-as-code.exe',dir+binary);
  copyFileSync(root+'bundle/nsis/Component as Code_'+version+'_x64-setup.exe',dir+installer);
  const changes=git('status','--porcelain','--untracked-files=all');
  if(process.env.GITHUB_ACTIONS && changes){
    console.error('Windows packaging changed the checkout. Refusing to upload artifacts.');
    console.error(changes);
    throw Error('A clean build checkout is required');
  }
  write(dir+'revision.json',JSON.stringify({sha,version,channel,kind:release?'release':process.env.GITHUB_ACTIONS?'ci':'local',dirty:!!changes},null,2));
  write(dir+'notes.md',notes.trim()+'\n');
  write(dir+'SHA256SUMS.txt',[binary,installer].map(f=>createHash('sha256').update(read(dir+f)).digest('hex')+'  '+f+'\n').join(''));
}
if(command==='sign'){
  const record=json(dir+'revision.json');
  assert.equal(record.sha,sha);
  assert.equal(record.version,version);
  assert.equal(record.channel,channel);
  assert.equal(read(dir+'notes.md','utf8').trim(),notes.trim());
  if(process.env.GITHUB_ACTIONS)assert.ok(release && !record.dirty && record.kind==='release');
  const sums=read(dir+'SHA256SUMS.txt','utf8');
  for (const file of [installer,binary]) {
    assert.ok(sums.split('\n').includes(createHash('sha256').update(read(dir+file)).digest('hex')+'  '+file));
  }
  const sign = f => {
    execFileSync(process.execPath,['node_modules/@tauri-apps/cli/tauri.js','signer','sign','--app-version',version,dir+f],{stdio:'ignore'});
    return read(dir+f+'.sig','utf8').trim();
  };
  const signature=sign(installer);
  const url='https://github.com/SwarupCreates/component-as-code/releases/download/'+tag+'/'+installer;
  write(dir+'latest.json',JSON.stringify({version,notes:notes.trim(),pub_date:new Date().toISOString(),platforms:{'windows-x86_64':{url,signature}}},null,2));
  sign('latest.json');
}
