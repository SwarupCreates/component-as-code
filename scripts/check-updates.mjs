import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, hmr: false },
});

try {
  const { mobileAsset, channel, choose, controller, history } = await server.ssrLoadModule('/src/releases.ts');
  const rows = [
    { tag_name: 'v0.1.0-alpha.3', published_at: '2026-12-10T00:00:00Z', assets: [{ name: 'alpha.exe' }] },
    { tag_name: 'v0.1.0-beta.1', published_at: '2026-12-11T00:00:00Z', assets: [{ name: 'beta.exe' }] },
    { tag_name: 'v0.1.0-canary.1', published_at: '2026-12-12T00:00:00Z', assets: [{ name: 'canary.exe' }] },
    { tag_name: 'v0.1.0', published_at: '2026-12-13T00:00:00Z', assets: [
      { name: 'latest.json' }, { name: 'latest.json.sig' }, { name: 'CAC-0.1.0-windows-x64-setup.exe' },
    ] },
    { tag_name: 'v0.2.0', published_at: '2026-12-14T00:00:00Z', draft: true, assets: [] },
    { tag_name: 'invalid', published_at: '2026-12-14T00:00:00Z', assets: [] },
    { tag_name: 'v0.3.0', published_at: 'not-a-date', assets: [] },
  ];
  let requestUrl;
  let requestOptions;
  const releases = await history(async (url, options) => {
    requestUrl = url;
    requestOptions = options;
    return new Response(JSON.stringify(rows), { status: 200 });
  });

  assert.equal(requestUrl, 'https://api.github.com/repos/SwarupCreates/component-as-code/releases?per_page=30');
  assert.equal(requestOptions.credentials, 'omit');
  assert.equal(requestOptions.referrerPolicy, 'no-referrer');
  assert.deepEqual(releases.map(release => release.version), ['0.1.0', '0.1.0-canary.1', '0.1.0-beta.1', '0.1.0-alpha.3']);
  assert.equal(channel('0.1.0-alpha.1'), 'alpha');
  assert.equal(channel('0.1.0'), 'stable');

  const stream=await history(async()=>Response.json(['0.2.0-nightly.2','0.2.0-nightly.10','0.1.0'].map(version=>({
    tag_name:'v'+version,published_at:'2026-12-18',assets:[]}))));
  assert.equal(choose(stream,'0.1.0').latest.version,'0.1.0');
  assert.equal(choose(stream,'0.2.0-nightly.2',true).latest.version,'0.2.0-nightly.10');
  assert.equal(choose(stream,'0.2.0-nightly.10',true).newer,false);
  assert.equal(choose(stream,'0.2.0-nightly.2').newer,false);
  for(const opt of [true,false]) assert.equal(choose([{version:'0.2.0'}],'0.2.0-nightly.10',opt).newer,true);
  const crowded=await history(async url=>Response.json(url.endsWith('/latest')
    ? {tag_name:'v0.1.0',published_at:'2026-12-18',assets:[]}
    : Array.from({length:30},(_,i)=>({tag_name:'v0.2.0-nightly.'+(i+1),published_at:'2026-12-19',assets:[]}))));
  assert.equal(choose(crowded,'0.1.0').latest.version,'0.1.0');
  const transition = choose(releases, '0.1.0-alpha.5');
  assert.equal(transition.latest.version, '0.1.0');
  assert.equal(transition.newer, true);
  for (const version of ['0.1.0','0.1.1']) {
    const choice = choose(['2.0.0-canary.1','2.0.0-rc.1','2.0.0-beta.1','2.0.0-alpha.1','0.1.0'].map(version=>({version})),version);
    assert.equal(choice.latest.version,'0.1.0');
    assert.equal(choice.newer,false);
  }
  const alphaChoice = choose(releases, '0.1.0-alpha.2');
  assert.equal(alphaChoice.latest.version, '0.1.0');
  assert.equal(alphaChoice.newer, true);
  assert.equal(alphaChoice.canary.version, '0.1.0-canary.1');
  assert.equal(choose(releases, '0.1.0').newer, false);
  assert.equal(choose(releases, '0.1.0-canary.1').latest, undefined);
  console.log('Release metadata validation, ordering and channel selection passed');

  await assert.rejects(
    history(async () => new Response(null, { status: 403 })),
    /GitHub request limit reached/,
  );
  await assert.rejects(
    history(async () => new Response(JSON.stringify({ releases: [] }), { status: 200 })),
    /Invalid release list/,
  );
  await assert.rejects(
    history(async () => new Response(JSON.stringify([{ tag_name: 'invalid' }]), { status: 200 })),
    /Invalid release metadata/,
  );
  let attempts=0;
  const recovered=await history(async()=>{
    attempts++;
    if(attempts===1) throw TypeError('Offline');
    if(attempts===2) return new Response(null,{status:503});
    return Response.json(rows);
  });
  assert.deepEqual(recovered,releases);
  assert.equal(attempts,3);
  attempts=0;
  await assert.rejects(history(async()=>{attempts++;return new Response(null,{status:429})}),/limit/);
  assert.equal(attempts,1);
  attempts=0;
  await assert.rejects(history(async()=>{attempts++;throw TypeError('Offline')}),/connection/);
  assert.equal(attempts,3);
  const empty=controller('0.1.0-alpha.2',undefined,()=>undefined,async()=>[]);
  await empty.check();
  assert.equal(empty.snapshot().phase,'unavailable');
  assert.match(empty.snapshot().error,/No compatible release/);
  console.log('Bounded recovery, network failure, rate limit and no compatible release passed');

  const installed = '0.1.0-alpha.2';
  const nativeCalls = [];
  let saveError = 'Save before updating';
  const service = controller(installed, {
    version: async () => installed,
    verify: async version => { nativeCalls.push(['verify', version]); },
    download: async progress => {
      nativeCalls.push(['download']);
      progress(40, 100);
    },
    install: async () => { nativeCalls.push(['install']); },
  }, () => saveError, async () => releases);
  const snapshots = [];
  const unsubscribe = service.subscribe(() => snapshots.push(service.snapshot()));

  await service.check();
  assert.equal(service.snapshot().phase, 'available');
  assert.deepEqual(nativeCalls, [['verify', '0.1.0']]);

  await service.apply();
  assert.equal(service.snapshot().phase, 'available');
  assert.equal(service.snapshot().error, 'Save before updating');

  saveError = undefined;
  await service.apply();
  assert.equal(service.snapshot().phase, 'ready');
  assert.ok(snapshots.some(snapshot => snapshot.phase === 'downloading' && snapshot.progress === 0.4));
  saveError = 'Project could not be saved';
  await service.apply();
  assert.equal(service.snapshot().phase, 'ready');
  assert.equal(service.snapshot().error,saveError);
  assert.equal(service.snapshot().verified.version,'0.1.0');
  assert.ok(!nativeCalls.some(([name])=>name==='install'));
  saveError = undefined;
  await service.apply();
  assert.equal(service.snapshot().phase, 'installing');
  assert.deepEqual(nativeCalls, [['verify', '0.1.0'], ['download'], ['install']]);
  unsubscribe();
  console.log('Signed update gating, save protection, download progress and install lifecycle passed');

  const missingPackage = controller(installed, {
    version: async () => installed,
    verify: async () => { throw new Error('must not verify an incomplete package'); },
    download: async () => {},
    install: async () => {},
  }, () => undefined, async () => [{ version: '0.1.0', date: '2026-12-13', notes: '', files: [] }]);
  await missingPackage.check();
  assert.equal(missingPackage.snapshot().phase, 'unavailable');
  assert.match(missingPackage.snapshot().error, /No signed Windows x64 package/);

  const verificationFailure = controller(installed, {
    version: async () => installed,
    verify: async () => { throw new Error('signature check failed'); },
    download: async () => {},
    install: async () => {},
  }, () => undefined, async () => releases);
  await verificationFailure.check();
  assert.equal(verificationFailure.snapshot().phase, 'failed');
  assert.equal(verificationFailure.snapshot().error, 'signature check failed');
  assert.equal(verificationFailure.snapshot().verified,undefined);
  let current=installed, checks=0, downloads=0, offline=false;
  const retry=controller(installed,{
    version:async()=>current, verify:async()=>{checks++},
    download:async()=>{downloads++; throw Error('Invalid signature')},
    install:async()=>assert.fail('unexpected install')
  },()=>undefined,async()=>{
    if(offline) throw TypeError('offline');
    return releases;
  });
  await Promise.all([retry.check(),retry.check()]);
  assert.equal(checks,1);
  await Promise.all([retry.apply(),retry.apply()]);
  assert.equal(downloads,1);
  assert.equal(retry.snapshot().error,'Invalid signature');
  offline=true;
  await retry.check();
  assert.equal(retry.snapshot().verified.version,'0.1.0');
  current='0.1.0';
  await retry.check();
  assert.equal(retry.snapshot().verified,undefined);
  const rc={...releases[0],version:'0.2.0-rc.1'};
  assert.equal(choose([rc],'0.1.0').newer,false);
  assert.equal(choose([rc],'0.2.0-beta.1').newer,true);
  const prefs=new Map([['theme','dark']]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>prefs.get(key),setItem:(key,value)=>prefs.set(key,value)}});
  for (const [platform,abi,suffix] of [['android','arm64','arm64.apk'],['android','x86_64','x86_64.apk'],['ipados','','ipad-unsigned.ipa']]) {
    const asset=v=>mobileAsset(v,platform,abi);
    const v='0.2.0-nightly.11';
    assert.equal(asset(v),'CAC-'+v+'-'+suffix);
    const releases=['0.2.0-nightly.12',v,'0.1.0'].map(version=>({version,files:[version===v?asset(version):'wrong.apk','mobile-revision.json','MOBILE-SHA256SUMS.txt']}));
    const service=controller('0.2.0-nightly.10',undefined,()=>{},async()=>releases,asset);
    await service.check();
    assert.equal(service.snapshot().phase,'unavailable');
    await service.selectNightly(true);
    assert.equal(service.snapshot().phase,'available');
    assert.equal(service.snapshot().verified,undefined);
    await service.apply();
    await service.selectNightly(false);
    assert.equal(service.snapshot().phase,'unavailable');
    prefs.delete('cac.updateChannel');
  }
  const opted=[];
  const make=()=>controller('0.1.0',{
    version:async()=>'0.1.0',verify:async(v,enabled)=>opted.push([v,enabled])
  },()=>undefined,async()=>stream.map(r=>({...r,files:['latest.json','latest.json.sig',`CAC-${r.version}-windows-x64-setup.exe`]})));
  const fresh=make();
  await fresh.check();
  assert.equal(fresh.snapshot().phase,'current');
  await fresh.selectNightly(true);
  const restored=make();
  await restored.check();
  assert.deepEqual(opted,Array(2).fill(['0.2.0-nightly.10',true]));
  await restored.selectNightly(false);
  assert.equal(restored.snapshot().verified,undefined);
  assert.equal(make().snapshot().nightly,false);
  assert.equal(prefs.get('theme'),'dark');
  console.log('Nightly persistence, Stable fallback and opt-out passed');
  console.log('Incomplete package and signature-verification failures passed');
} finally {
  await server.close();
}
