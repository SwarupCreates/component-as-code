import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import semver from 'semver';
import {code, mobileCode} from './mobile-version.mjs';

function mobileFiles(dir, release) {
  const meta=json(dir+'/mobile-revision.json');
  assert.ok(meta.sha===sha && meta.version===version && meta.build===code && meta.dirty===false && Number.isSafeInteger(meta.run));
  const sums=readFileSync(dir+'/MOBILE-SHA256SUMS.txt','utf8').trim().split(/\r?\n/);
  assert.equal(sums.length,4);
  const names=['arm64.apk','x86_64.apk','ipad-unsigned.ipa'].map(s=>'CAC-'+version+'-'+s);
  for(const name of [...names,'mobile-revision.json','MOBILE-SHA256SUMS.txt']){
    const hash=digest(dir+'/'+name);
    if(name!=='MOBILE-SHA256SUMS.txt')assert.ok(sums.includes(hash+'  '+name),name);
    if(release)assert.equal(release.assets.find(a=>a.name===name)?.digest,'sha256:'+hash,name);
  }
}


const json = path => JSON.parse(readFileSync(path,'utf8'));
const {version} = json('package.json');
const tag = 'v'+version;
const nightly = version.includes('-nightly.');
const channel = nightly ? 'nightly' : 'stable';
const sha = process.env.GITHUB_SHA;
const gh = (...args) => JSON.parse(execFileSync('gh',args,{encoding:'utf8',maxBuffer:16*1024*1024}));
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');

function gate(releases, expected) {
  const published = releases.filter(r=>!r.draft);
  const current = published.find(r=>r.tag_name==='v'+expected);
  assert.ok(current && current.prerelease===expected.includes('-nightly.'),'Release unavailable or wrong channel');
  for(const r of published) {
    const other = semver.valid(r.tag_name);
    if(other && semver.gt(other,expected)) throw Error('Superseded by '+other);
  }
}

function verifyFiles(dir, release, expectedSha) {
  mobileFiles(dir,release);
  assert.equal(release.tag_name,tag);
  assert.equal(release.draft,false);
  assert.equal(release.prerelease,nightly);
  const revision=json(dir+'/revision.json');
  assert.deepEqual(revision,{sha:expectedSha,version,channel,kind:'release',dirty:false});
  const exe='CAC-'+version+'-windows-x64';
  const files=[exe+'.exe',exe+'-setup.exe'];
  const sums=readFileSync(dir+'/SHA256SUMS.txt','utf8').trim().split(/\r?\n/);
  for(const name of [...files,files[1]+'.sig','latest.json','latest.json.sig','revision.json','notes.md','SHA256SUMS.txt']){
    const hash=digest(dir+'/'+name);
    const asset=release.assets.find(a=>a.name===name);
    assert.equal(asset?.digest,'sha256:'+hash,name);
    if(files.includes(name))assert.ok(sums.includes(hash+'  '+name),name);
  }
}

const command=process.argv[2];
if(command==='test'){
  assert.ok(mobileCode('0.2.0-nightly.9')<mobileCode('0.2.0-nightly.10'));
  assert.ok(mobileCode('0.2.0-nightly.998')<mobileCode('0.2.0'));
  assert.ok(mobileCode('0.2.0')<mobileCode('0.2.1-nightly.1'));
  assert.throws(()=>mobileCode('0.2.0-nightly.999'));
  const row={tag_name:'v0.2.0-nightly.4',prerelease:true,draft:false};
  const stable={tag_name:'v0.2.0',prerelease:false,draft:false};
  const newer={...row,tag_name:'v0.2.0-nightly.10'};
  gate([row,{...newer,draft:true}],'0.2.0-nightly.4');
  gate([stable,row],'0.2.0');
  for(const rows of [[],[row,newer],[row,stable],[{...row,prerelease:false}],[{...row,draft:true}]])
    assert.throws(()=>gate(rows,'0.2.0-nightly.4'));
  console.log('Release ordering, retries, drafts and classification passed');
} else {
  assert.equal(process.env.RELEASE_TAG,tag);
  assert.match(sha,/^[0-9a-f]{40}$/);
  if(command==='files'){
    verifyFiles(process.argv[3]??'delivery',gh('api','repos/{owner}/{repo}/releases/tags/'+tag),sha);
  }else if(command==='gate'||command==='prepublish'){
    const releases=[];
    for(let page=1;;page++){
      const rows=gh('api','repos/{owner}/{repo}/releases?per_page=100&page='+page,'--jq','map({tag_name,draft,prerelease})');
      releases.push(...rows);
      if(rows.length<100)break;
    }
    assert.equal(gh('api','repos/{owner}/{repo}/commits/'+tag).sha,sha);
    if(command==='prepublish'){
      mobileFiles('delivery');
      assert.equal(gh('api','repos/{owner}/{repo}/commits/'+process.env.GITHUB_REF_NAME).sha,sha);
      assert.ok(!releases.some(r=>r.tag_name===tag),'Release or draft already exists');
      releases.push({tag_name:tag,prerelease:nightly,draft:false});
    }
    gate(releases,version);
  }else if(command==='live'||command==='build'){
    const expected=command==='live'?process.env.BUILD_ID:json('dist/version.json').buildId;
    assert.match(expected,/^[a-f0-9-]{36}$/);
    const matches=data=>data.version===version && data.revision===sha && data.channel===channel && data.buildId===expected;
    if(command==='build'){
      assert.ok(matches(json('dist/version.json')));
      assert.ok(matches(json('dist/'+channel+'/version.json')));
      for(const track of ['stable','nightly']){
        const record=json('dist/'+track+'/version.json');
        assert.equal(record.distributionRevision,sha);
        assert.equal(record.channel,track);
        assert.equal(execFileSync('git',['rev-parse','v'+record.version+'^{commit}'],{encoding:'utf8'}).trim(),record.revision);
      }
    }
    else {
      for(let attempt=0;attempt<30;attempt++){
        const root='https://swarupcreates.github.io/component-as-code/';
        const [data,stable,nightly]=await Promise.all(['','stable/','nightly/'].map(path=>
          fetch(root+path+'version.json?check='+Date.now(),{signal:AbortSignal.timeout(10000)})
            .then(r=>r.ok?r.json():null).catch(()=>null)));
        if(data && matches(data) && stable?.channel==='stable' && nightly?.channel==='nightly'
          && stable.distributionRevision===sha && nightly.distributionRevision===sha
          && matches(nightly.channel===channel?nightly:stable)){
          console.log('Confirmed live',stable,nightly);process.exit(0);
        }
        await new Promise(resolve=>setTimeout(resolve,10000));
      }
      throw Error('Live Pages build did not match the release');
    }
  }else throw Error('Unknown release check');
}
