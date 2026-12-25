import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import semver from 'semver';
import {mobileCode} from './mobile-version.mjs';

const repo='SwarupCreates/component-as-code';
const version=JSON.parse(readFileSync('package.json')).version;
const tag='v'+version;
const branch=version.includes('-nightly.')?'feature/firstcommit-v1.0':'main';
const run=(...args)=>execFileSync(args.shift(),args,{encoding:'utf8'}).trim();
const git=(...args)=>run('git',...args);
const api=path=>JSON.parse(run('gh','api','repos/'+repo+'/'+path));
const sha=git('rev-parse','HEAD');
assert.equal(git('status','--porcelain'),'','Commit the reviewed tree, including the handoff');
assert.equal(git('branch','--show-current'),branch);
assert.equal(api('commits/'+branch).sha,sha);
assert.equal(api('contents/handoff.md?ref='+sha).sha,git('rev-parse','HEAD:handoff.md'));
assert.ok(readFileSync('handoff.md','utf8').includes(tag));
assert.match(git('remote','get-url','--push','origin'),/^(?:https:\/\/github\.com\/|git@github\.com:)SwarupCreates\/component-as-code(?:\.git)?$/);
mobileCode(version);
for (const workflow of ['mobile','windows']) {
  const runs=api('actions/workflows/'+workflow+'.yml/runs?head_sha='+sha+'&event=push').workflow_runs;
  const push=runs.find(r=>r.head_branch===branch && r.head_repository.full_name===repo);
  assert.equal(push?.conclusion,'success',workflow+' push validation must pass');
  console.log(workflow,push.html_url);
}
const tags=git('ls-remote','--tags','--refs','origin').split('\n');
for(const ref of tags){
  const previous=ref.split('refs/tags/v')[1];
  if(semver.valid(previous))assert.ok(semver.gt(version,previous),'Tag already used or newer tag exists. Retry failed jobs on original run.');
}
if(process.argv.includes('--dispatch')){
  git('tag',tag,sha);
  git('push','origin','refs/tags/'+tag);
  assert.equal(api('commits/'+tag).sha,sha);
  console.log(run('gh','workflow','run','windows.yml','-R',repo,'--ref',branch,'-f','release_tag='+tag));
}else console.log('Validated',tag,sha,'(dry run)');
