import { useEffect, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from './AnimatedSegmentedControl';
import { ReactComponent as Brand } from '../reactComponents/brandLogo';
import './webDistribution.css';

type Channel = 'stable' | 'nightly';
const active:Channel = __CAC_VERSION__.includes('-nightly.') ? 'nightly' : 'stable';
const releases='https://github.com/SwarupCreates/component-as-code/releases';
const platforms = {windows:{suffix:'-windows-x64-setup.exe',label:'Windows'}};
const base = import.meta.env.BASE_URL.replace(/(stable|nightly)\/$/,'');

export function WebChannel({prepare}:{prepare:()=>string|undefined}){
  const [problem,setProblem]=useState('');
  const [pending,setPending]=useState(false);
  const latest=useRef(prepare);
  latest.current=prepare;
  const request=useRef<AbortController | undefined>(undefined);
  useEffect(()=>()=>request.current?.abort(),[]);
  async function select(channel:Channel){
    if(pending)return;
    setProblem('');
    const controller=new AbortController();
    request.current=controller;
    const timeout=setTimeout(()=>controller.abort(),8000);
    setPending(true);
    try{
      const url=new URL(base+channel+'/',location.origin);
      if(channel!==active){
        const response=await fetch(new URL('version.json',url),{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw Error();
        const data=await response.json();
        const format=channel==='stable'?/^\d+\.\d+\.\d+$/:/^\d+\.\d+\.\d+-nightly\.\d+$/;
        if(data.channel!==channel || !/^[0-9a-f]{40}$/.test(data.revision) ||
          !/^[a-f0-9-]{36}$/.test(data.buildId) || !format.test(data.version))throw Error();
        if(controller.signal.aborted)return;
        url.searchParams.set('build',data.buildId);
        url.hash=location.hash;
        const reason=latest.current();
        if(reason){setProblem(reason);return;}
      }
      localStorage.setItem('cac.webChannel',channel);
      if(channel!==active)location.assign(url);
    }catch{setProblem('Could not switch web builds. Your current workspace is still open.');}
    finally{clearTimeout(timeout);setPending(false);}
  }
  return <>
    <AnimatedSegmentedControl<Channel> ariaLabel="Web channel" className="release-tabs" tone="primary-container"
      arrowNavigation value={active} onChange={select} options={[
        {value:'stable',label:'Stable',disabled:pending},{value:'nightly',label:'Nightly',disabled:pending}]}/>
    <small>Switching saves your work. Stable and Nightly have separate projects and fonts.</small>
    {problem && <p role="alert">{problem}</p>}
  </>;
}

export function DesktopPromotion(){
  const [installer,setInstaller]=useState('');
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    const tag='v'+__CAC_VERSION__;
    fetch('https://api.github.com/repos/SwarupCreates/component-as-code/releases/tags/'+tag,{signal:controller.signal})
      .then(async response=>{
        if(!response.ok)return;
        const data=await response.json();
        if(data.tag_name!==tag || data.draft!==false || data.prerelease!==(active==='nightly') || !Array.isArray(data.assets))return;
        for(const asset of data.assets){
          const name=asset.name;
          if(typeof name!=='string'|| !/^[a-zA-Z0-9._-]+$/.test(name) || !name.endsWith('-'+__CAC_VERSION__+platforms.windows.suffix))continue;
          const expected=releases+'/download/'+tag+'/'+name;
          if(asset.state==='uploaded' && asset.size>0 && asset.browser_download_url===expected)setInstaller(expected);
        }
      }).catch(()=>{}).finally(()=>clearTimeout(timer));
    return ()=>{clearTimeout(timer);controller.abort();};
  },[]);
  return <aside className="desktop-promotion" aria-label="CAC for Windows">
    <Brand aria-hidden="true"/>
    <div><strong>Create beyond the browser.</strong><p>Design, animate and export your components, even offline.</p></div>
    <a href={installer||releases} target="_blank" rel="noopener noreferrer">
      <svg aria-hidden="true" viewBox="0 0 20 20" width="17" height="17" fill="currentColor"><path d="M1 1h8v8H1zM11 1h8v8h-8zM1 11h8v8H1zM11 11h8v8h-8z"/></svg>
      {installer?'Download for '+platforms.windows.label:'Windows releases'}{active==='nightly'?' · Nightly':''}
    </a>
  </aside>;
}
