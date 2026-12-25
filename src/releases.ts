import valid from 'semver/functions/valid';
import gt from 'semver/functions/gt';
import rcompare from 'semver/functions/rcompare';
import prerelease from 'semver/functions/prerelease';

export const repo = 'SwarupCreates/component-as-code';
export const channel = (version: string) => String(prerelease(version)?.[0] ?? 'stable');
export type Release = { version: string; date: string; notes: string; files: string[] };
export function mobileAsset(version:string,platform:string,abi:string) {
  const suffix=platform==='ipados'?'ipad-unsigned.ipa':
    platform==='android' && ['arm64','x86_64'].includes(abi)?abi+'.apk':'';
  return suffix?'CAC-'+version+'-'+suffix:'';
}
const tracks = ['alpha','beta','rc','stable'];

// Only retry transport failures and temporary server errors. Respect GitHub
// rate limits and leave invalid release data to the validation path below.
async function releaseRows(request: typeof fetch, suffix='?per_page=30'): Promise<unknown> {
  for (const delay of [0, 350, 1050]) {
    if (delay) await new Promise(resolve => setTimeout(resolve,delay));
    try {
      const response = await request('https://api.github.com/repos/'+repo+'/releases'+suffix, {
        signal: AbortSignal.timeout(6000), credentials:'omit', referrerPolicy:'no-referrer', cache:'no-cache',
      });
      if ([403,429].includes(response.status)) throw Error('GitHub request limit reached. Try again later.');
      if ([408,500,502,503,504].includes(response.status) && !response.headers.has('Retry-After')) continue;
      if (!response.ok) throw Error('Release information is unavailable.');
      return await response.json();
    } catch (error) {
      if (!(error instanceof TypeError || (error instanceof Error && error.name==='TimeoutError'))) throw error;
      if (typeof navigator!=='undefined' && navigator.onLine===false) break;
    }
  }
  throw Error('Release service unavailable. Check your connection and retry.');
}

export async function history(request = fetch): Promise<Release[]> {
  const rows = await releaseRows(request);
  if (!Array.isArray(rows)) throw Error('Invalid release list.');
  // A busy Nightly stream can push Stable off the first page.
  if (rows.length>=30 && !rows.some(r=>!r?.draft && /^v\d+\.\d+\.\d+$/.test(r?.tag_name)))
    rows.push(await releaseRows(request,'/latest'));
  const items: Release[] = [];
  for (const row of rows) {
    if (row?.draft) continue;
    const version = typeof row?.tag_name==='string' ? row.tag_name.slice(1) : '';
    if (!version || valid(version)!==version || row.tag_name!=='v'+version ||
        typeof row.published_at!=='string' || !Number.isFinite(Date.parse(row.published_at)) || !Array.isArray(row.assets)) continue;
    if (typeof row.prerelease==='boolean' && row.prerelease!==!!prerelease(version)) continue;
    items.push({version, date:row.published_at.slice(0,10), notes:String(row.body || '').slice(0,16000),
      files:row.assets.filter((f:{state?:string;size?:number})=>f && (!f.state || f.state==='uploaded') &&
        (f.size===undefined || f.size>0)).map((f:{name:string})=>f.name)});
  }
  if (rows.length && !items.length) throw Error('Invalid release metadata.');
  return items.sort((a,b)=>rcompare(a.version,b.version));
}

export function choose(items: Release[], version: string, nightly=false) {
  const rank = tracks.indexOf(channel(version)==='nightly' ? 'stable' : channel(version));
  const latest = items.find(r=>rank>=0 && (tracks.indexOf(channel(r.version))>=rank ||
    (nightly && /^\d+\.\d+\.\d+-nightly\.[1-9]\d*$/.test(r.version))));
  const canary = items.find(r=>channel(r.version)==='canary');
  return {latest,canary,newer:!!latest && gt(latest.version,version)};
}

export type Native = {
  version():Promise<string>;
  verify(version:string,nightly:boolean):Promise<void>;
  download(progress:(received:number,total?:number)=>void):Promise<void>;
  install():Promise<void>;
};
type Phase = 'idle'|'checking'|'current'|'unavailable'|'available'|'downloading'|'ready'|'installing'|'failed';
export type Snapshot = {
  nightly:boolean; phase:Phase; version:string; releases:Release[]; error?:string; progress?:number; received?:number; total?:number; verified?:Release;
};
export function controller(version: string, native: Native | undefined, prepare:()=>string|undefined,
  list=history, mobileFile?: (version:string)=>string) {
  const key='cac.updateChannel';
  let nightly=false;
  try { nightly=!!(native || mobileFile) && localStorage.getItem(key)==='nightly'; } catch { /* Stable offline default */ }
  let state:Snapshot={phase:'idle',version,releases:[],nightly};
  const locked=()=>['checking','downloading','installing','ready'].includes(state.phase);
  function selectNightly(enabled:boolean) {
    if ((!native && !mobileFile) || locked() || enabled===state.nightly) return;
    try { localStorage.setItem(key,enabled?'nightly':'stable'); }
    catch { return set(state.phase,{error:'Could not save update channel.'}); }
    set('idle',{nightly:enabled,verified:undefined,releases:[]});
    return check();
  }
  const listeners = new Set<()=>void>();
  function set(phase:Phase, patch:Partial<Snapshot>={}) {
    state = {...state,phase,error:undefined,progress:undefined,received:undefined,total:undefined,...patch};
    listeners.forEach(fn=>fn());
  }
  const problem = (e:unknown) => typeof e==='string' ? e :
    e instanceof Error && !['TypeError','TimeoutError','AbortError'].includes(e.name)
    ? e.message : 'Release service unavailable. Check your connection.';
  async function check() {
    if (locked()) return;
    set('checking');
    try {
      if (native) {
        version=await native.version();
        set('checking',{version,verified:state.verified && gt(state.verified.version,version) ? state.verified : undefined});
      }
      const rows=await list();
      const releases=mobileFile ? rows.filter(r=>r.files.includes(mobileFile(r.version)) &&
        r.files.includes('MOBILE-SHA256SUMS.txt') && r.files.includes('mobile-revision.json')) : rows;
      const {latest,newer}=choose(releases,version,state.nightly);
      if (!latest) return set('unavailable',{releases,verified:undefined,error:'No compatible release published.'});
      if (mobileFile && newer) return set('available',{releases});
      if (!native || !newer) return set('current',{releases,verified:undefined});
      const expected=['latest.json','latest.json.sig','CAC-'+latest.version+'-windows-x64-setup.exe'];
      if (!expected.every(file=>latest.files.includes(file)))
        return set('unavailable',{releases,verified:undefined,error:'No signed Windows x64 package for this version.'});
      set('checking',{releases,verified:state.verified?.version===latest.version ? state.verified : undefined});
      await native.verify(latest.version,state.nightly);
      set('available',{releases,verified:latest});
    } catch(e) {set('failed',{error:problem(e)});}
  }
  async function apply() {
    const phase=state.phase;
    if (!native || (phase!=='available' && phase!=='ready')) return;
    try {
      const error=prepare();
      if (error) return set(phase,{error});
      if (phase==='available') {
        set('downloading');
        await native.download((received,total)=>{
          if (state.phase==='downloading') set('downloading',{received,total,progress:total ? Math.min(1,received/total) : undefined});
        });
        set('ready');
      } else {
        set('installing');
        await native.install();
      }
    } catch(e) {set(phase==='available'?'available':'failed',{error:problem(e)});}
  }
  return {check,apply,locked,selectNightly, native:!!native, snapshot:()=>state,
    subscribe:(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn);};}};
}
