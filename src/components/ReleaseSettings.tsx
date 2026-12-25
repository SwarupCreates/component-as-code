import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { m } from 'motion/react';
import { AnimatedSegmentedControl } from './AnimatedSegmentedControl';
import { channel, choose, controller, mobileAsset, history, repo, type Native } from '../releases';
import { useLayoutMotion } from '../motion';
import { Icon } from './Icon';
import { MaterialLinearProgress, MaterialLoadingIndicator } from './MaterialProgress';
import { WebChannel } from './WebDistribution';
import changes from '../../CHANGELOG.md?raw';
import './releaseSettings.css';

import { mobile } from '../mobile';
const file = (v:string)=>mobileAsset(v,__CAC_PLATFORM__,__CAC_ABI__);
const desktop: Native | undefined = __CAC_NATIVE__ && !mobile && !__CAC_CI__ ? {
  version: async()=> (await import('../nativeUpdates')).desktop.version(),
  verify: async (v,n)=> (await import('../nativeUpdates')).desktop.verify(v,n),
  download: async cb=> (await import('../nativeUpdates')).desktop.download(cb),
  install: async()=> (await import('../nativeUpdates')).desktop.install(),
} : undefined;

export function useReleases(starting:boolean,prepare:()=>string|undefined) {
  const save = useRef(prepare);
  save.current = prepare;
  const [service] = useState(()=>controller(__CAC_VERSION__,desktop,()=>save.current(),history,mobile?file:undefined));
  const data = useSyncExternalStore(service.subscribe,service.snapshot);
  const [dismissed,dismiss] = useState('');
  useEffect(()=>{
    if (!starting && (mobile || service.native) && service.snapshot().phase==='idle') void service.check();
  },[starting,service]);
  return {notify:!!data.verified || (mobile && data.phase==='available'),prepare,service,data,dismissed,dismiss,...choose(data.releases,data.version,data.nightly)};
}

export type Model = ReturnType<typeof useReleases>;
const local = changes.split(/^## /m).slice(1).map(section=>{
  const [title,...text]=section.split('\n');
  const [version,date]=title.split(' — ');
  return {version,date,notes:text.join('\n').trim()};
});

function Action({model}:{model:Model}) {
  const {phase,progress,received,total}=model.data;
  if (mobile && phase==='available' && model.latest) {
    const v=model.latest.version;
    return <a className="update-action" href={'https://github.com/'+repo+'/releases/download/v'+v+'/'+file(v)}>
      <Icon name="download" size={18}/>{__CAC_PLATFORM__==='android'?'Download APK':'Get unsigned IPA'}</a>;
  }
  if (phase==='downloading') return <div className="update-transfer" role="status">
    <span className="update-check"><Icon name="download" size={18}/>Downloading{progress===undefined?'':' · '+Math.floor(100*progress)+'%'}</span>
    {received!==undefined && <small>{received.toLocaleString()}{total?' / '+total.toLocaleString():''} bytes</small>}
    <MaterialLinearProgress wavy label="Downloading update" value={progress} size={170}/>
  </div>;
  if (phase==='installing') return <span className="update-check" role="status"><Icon name="reset" size={18}/>Installing and restarting…</span>;
  if (phase==='checking') return <span className="update-check"><MaterialLoadingIndicator size={24} label="Checking releases"/>Checking…</span>;
  if (phase==='available' || phase==='ready') return <button className="update-action" onClick={model.service.apply}>
    <Icon name={phase==='ready'?'reset':'installDesktop'} size={19}/>{phase==='ready'?'Install and restart':'Update now'}</button>;
  return <button className="update-action" onClick={model.service.check}>
    <Icon name="refresh" size={18}/>{model.service.native?'Check for updates':'Refresh releases'}</button>;
}

export function UpdateBanner({model,notes}:{model:Model;notes:()=>void}) {
  const motion=useLayoutMotion();
  const {latest,dismiss,dismissed,service,data}=model;
  if ((!mobile && !service.native) || !latest || dismissed===latest.version ||
      !['available','downloading','ready','installing'].includes(data.phase)) return null;
  return <m.aside className="update-banner" aria-label={mobile?'Mobile update':'Windows update'}
    initial={motion?{opacity:0,y:-8}:false} animate={{opacity:1,y:0}}>
    <div className="update-title">
      <strong>CAC {latest.version} is available</strong>
      <button onClick={notes}>Release notes</button>
      {data.error && <p role="alert">{data.error}</p>}
    </div>
    <div className="update-actions"><Action model={model}/>
    <button className="icon-button" aria-label="Dismiss update" title="Dismiss update" onClick={()=>dismiss(latest.version)}><Icon name="close"/></button></div>
  </m.aside>;
}

function Notes({body}:{body:string}) {
  return <div className="release-notes">{body.split('\n').map((line,i)=>
    /^#{1,4} /.test(line)?<strong key={i}>{line.replace(/^#+ /,'')}</strong>:
    line.trim()?<p key={i}>{line.replace(/^- /,'• ')}</p>:null)}</div>;
}

function Entry({release, current=false, published=false, expanded=false}:{
  release:{version:string;date:string;notes:string}; current?:boolean; published?:boolean; expanded?:boolean;
}) {
  const [open,setOpen]=useState(expanded);
  return <details open={open} onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>
      <Icon name={current?'notes':'history'} size={18}/>
      <span>{current?'Release notes':release.version}</span>
      {current && <small>{release.version}</small>}
      <Icon className="release-chevron" name="chevronDown" size={18}/>
    </summary>
    <p>{release.date}{!published?' · Bundled':''}</p>
    <Notes body={release.notes}/>
    {published && <a href={'https://github.com/'+repo+'/releases/tag/v'+release.version} target="_blank" rel="noopener noreferrer">View GitHub release <Icon name="arrow_outward" size={14}/></a>}
  </details>;
}

export function ReleaseSettings({model,openNotes}:{model:Model;openNotes:boolean}) {
  const {data,service,latest}=model;
  const {version,phase,error,releases}=data;
  const motion=useLayoutMotion();
  useEffect(()=>{if(!mobile && service.snapshot().phase==='idle')void service.check();},[service]);
  const platform=__CAC_PLATFORM__==='ipados'?'iPadOS':__CAC_PLATFORM__==='android'?'Android · '+(__CAC_ABI__ || 'unknown ABI'):__CAC_NATIVE__?'Windows · x64':'Web';
  const release=latest ?? local.find(r=>r.version===version);
  const past=[...releases,...local.filter(r=>!releases.some(p=>p.version===r.version))]
    .filter(r=>r.version!==release?.version && (data.nightly || channel(r.version)!=='nightly')).slice(0,10);
  return <m.div className="personalize-body release-settings" role="tabpanel" aria-label="Settings"
    initial={motion?{opacity:0,x:6}:false} animate={{opacity:1,x:0}} transition={{duration:.16}}>
    <dl>
      <dt><Icon name="platform" size={18}/>Platform</dt><dd>{platform}</dd>
      <dt><Icon name="channel" size={18}/>Channel</dt><dd>{__CAC_CI__?'CI build':channel(version)}</dd>
      <dt><Icon name="installed" size={18}/>{__CAC_NATIVE__?'Installed':'Web build'}</dt><dd>{version}</dd>
      <dt><Icon name="latest" size={18}/>{__CAC_NATIVE__?'Latest release':'Latest Stable'}</dt><dd>{latest?.version ?? (phase==='checking'?'Checking…':'Unavailable')}</dd>
    </dl>
    {!__CAC_NATIVE__ && <WebChannel prepare={model.prepare}/>}
    {(service.native || mobile) && <AnimatedSegmentedControl<'stable'|'nightly'>
      ariaLabel="Update channel" className="release-tabs" tone="primary-container" arrowNavigation
      value={data.nightly?'nightly':'stable'} onChange={v=>void service.selectNightly(v==='nightly')}
      options={[{value:'stable',label:'Stable',disabled:service.locked()},
        {value:'nightly',label:'Nightly',disabled:service.locked()}]}/>}
    {(service.native || mobile) && !data.nightly && channel(version)==='nightly' && !model.newer &&
      <p>Stable updates resume when a newer stable build ships. No downgrade.</p>}
    {mobile && (__CAC_PLATFORM__==='ipados'
      ? <p>Personal signing required. <a href={'https://github.com/'+repo+'/blob/v'+version+'/docs/ipados.md'}>Signing instructions</a></p>
      : <p>Open the APK from Downloads and confirm the update in Android. Keep your existing app installed.</p>)}
    <div className="update-status">
      {error && <p role="status">{error}</p>}
      {(service.native || mobile) && phase==='current' && <p role="status">Up to date</p>}
      {phase==='ready' && !error && <p role="status">Signature verified. Ready to install.</p>}
      <Action model={model}/>
      {phase==='available' && <button className="update-refresh" onClick={service.check}><Icon name="refresh" size={18}/>Check for updates</button>}
    </div>
    {release && <Entry key={release.version} release={release} current published={!!latest} expanded={openNotes}/>}
    {past.length>0 && <section>
      <h3><Icon name="history" size={18}/>Changelog</h3>
      {past.map(r=><Entry key={r.version} release={r} published={releases.some(item=>item.version===r.version)}/>)}
    </section>}
  </m.div>;
}
