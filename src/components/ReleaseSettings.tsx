import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { m } from 'motion/react';
import { channel, choose, controller, repo, type Native } from '../releases';
import { useLayoutMotion } from '../motion';
import { Icon } from './Icon';
import { MaterialLinearProgress, MaterialLoadingIndicator } from './MaterialProgress';
import changes from '../../CHANGELOG.md?raw';
import './releaseSettings.css';

const desktop: Native | undefined = __CAC_NATIVE__ && !__CAC_CI__ ? {
  version: async()=> (await import('../nativeUpdates')).desktop.version(),
  verify: async v=> (await import('../nativeUpdates')).desktop.verify(v),
  download: async cb=> (await import('../nativeUpdates')).desktop.download(cb),
  install: async()=> (await import('../nativeUpdates')).desktop.install(),
} : undefined;

export function useReleases(starting:boolean,prepare:()=>string|undefined) {
  const save = useRef(prepare);
  save.current = prepare;
  const [service] = useState(()=>controller(__CAC_VERSION__,desktop,()=>save.current()));
  const data = useSyncExternalStore(service.subscribe,service.snapshot);
  const [dismissed,dismiss] = useState('');
  useEffect(()=>{
    if (!starting && service.native && service.snapshot().phase==='idle') void service.check();
  },[starting,service]);
  return {service,data,dismissed,dismiss,...choose(data.releases,data.version)};
}

export type Model = ReturnType<typeof useReleases>;
const local = changes.split(/^## /m).slice(1,9).map(section=>{
  const [title,...text]=section.split('\n');
  const [version,date]=title.split(' — ');
  return {version,date,notes:text.join('\n').trim()};
});

function Action({model}:{model:Model}) {
  const {phase,progress,received,total}=model.data;
  if (phase==='downloading') return <div className="update-transfer" role="status">
    <span>Downloading{progress===undefined?'':' · '+Math.floor(100*progress)+'%'}</span>
    {received!==undefined && <small>{received.toLocaleString()}{total?' / '+total.toLocaleString():''} bytes</small>}
    <MaterialLinearProgress wavy label="Downloading update" value={progress} size={170}/>
  </div>;
  if (phase==='installing') return <span role="status">Installing and restarting…</span>;
  if (phase==='checking') return <span className="update-check"><MaterialLoadingIndicator size={24} label="Checking releases"/>Checking…</span>;
  if (phase==='available' || phase==='ready') return <button className="update-action" onClick={model.service.apply}>
    <Icon name="installDesktop" size={19}/>{phase==='ready'?'Install and restart':'Update now'}</button>;
  return <button className="update-action" onClick={model.service.check}>
    {model.service.native?'Check for updates':'Refresh releases'}</button>;
}

export function UpdateBanner({model,notes}:{model:Model;notes:()=>void}) {
  const motion=useLayoutMotion();
  const {latest,dismiss,dismissed,service,data}=model;
  if (!service.native || !latest || dismissed===latest.version ||
      !['available','downloading','ready','installing'].includes(data.phase)) return null;
  return <m.aside className="update-banner" aria-label="Windows update"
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

export function ReleaseSettings({model}:{model:Model}) {
  const {data,service,latest,canary}=model;
  const {version,phase,error,releases}=data;
  const motion=useLayoutMotion();
  useEffect(()=>{if(service.snapshot().phase==='idle')void service.check();},[service]);
  const release=latest ?? local.find(r=>r.version===version);
  const past=[...releases,...local.filter(r=>!releases.some(p=>p.version===r.version))]
    .filter(r=>r.version!==release?.version).slice(0,10);
  return <m.div className="personalize-body release-settings" role="tabpanel" aria-label="Settings"
    initial={motion?{opacity:0,x:6}:false} animate={{opacity:1,x:0}} transition={{duration:.16}}>
    <dl>
      <dt>Platform</dt><dd>{__CAC_NATIVE__?'Windows · x64':'Web'}</dd>
      <dt>Channel</dt><dd>{__CAC_CI__?'CI build':channel(version)}</dd>
      <dt>{__CAC_NATIVE__?'Installed':'Web build'}</dt><dd>{version}</dd>
      <dt>Latest release</dt><dd>{latest?.version ?? (phase==='checking'?'Checking…':'Unavailable')}</dd>
      {canary && <><dt>Canary</dt><dd>{canary.version}</dd></>}
    </dl>
    <div className="update-status">
      {error && <p role="status">{error}</p>}
      {service.native && phase==='current' && <p role="status">Up to date</p>}
      {phase==='ready' && !error && <p role="status">Signature verified. Ready to install.</p>}
      <Action model={model}/>
      {phase==='available' && <button className="update-refresh" onClick={service.check}>Check for updates</button>}
    </div>
    {release && <section><h3>Release notes</h3>
      <p>{release.version} · {release.date}{!latest?' · Bundled':''}</p>
      <Notes body={release.notes}/>
      {latest && <a href={'https://github.com/'+repo+'/releases/tag/v'+latest.version} target="_blank" rel="noopener noreferrer">View GitHub release <Icon name="arrow_outward" size={14}/></a>}
    </section>}
    <section><h3>Changelog</h3>{past.map(r=><details key={r.version}>
      <summary>{r.version} · {r.date}</summary><Notes body={r.notes}/>
    </details>)}</section>
  </m.div>;
}
