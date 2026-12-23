import { useEffect, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from './AnimatedSegmentedControl';
import { ReactComponent as Brand } from '../reactComponents/brandLogo';
import './webDistribution.css';

type Channel = 'stable' | 'nightly';
const active:Channel = __CAC_VERSION__.includes('-nightly.') ? 'nightly' : 'stable';
const releases='https://github.com/SwarupCreates/component-as-code/releases';
const platforms = {
  windows:{suffix:'windows-x64-setup.exe',label:'Windows'},
  android:{suffix:'arm64.apk',label:'Android'},
  ipad:{suffix:'ipad-unsigned.ipa',label:'iPadOS'},
};
type Platform=keyof typeof platforms;
const targets=Object.keys(platforms) as Platform[];
function device():Platform {
  if (/Android/i.test(navigator.userAgent)) return 'android';
  if (/iPad/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints>1)) return 'ipad';
  return 'windows';
}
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
  const [selected,select]=useState<Platform>(device);
  const [downloads,setDownloads]=useState<Partial<Record<Platform,string>>>({});
  const installer=downloads[selected];
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    const tag='v'+__CAC_VERSION__;
    fetch('https://api.github.com/repos/SwarupCreates/component-as-code/releases/tags/'+tag,{signal:controller.signal})
      .then(async response=>{
        if(!response.ok)return;
        const data=await response.json();
        if(data.tag_name!==tag || data.draft!==false || data.prerelease!==(active==='nightly') || !Array.isArray(data.assets))return;
        const available:Partial<Record<Platform,string>>={};
        for(const target of targets){
          const name='CAC-'+__CAC_VERSION__+'-'+platforms[target].suffix;
          const expected=releases+'/download/'+tag+'/'+name;
          if(data.assets.some((asset:{name:string;state:string;size:number;browser_download_url:string})=>
            asset?.name===name && asset.state==='uploaded' && asset.size>0 && asset.browser_download_url===expected))
            available[target]=expected;
        }
        if(!controller.signal.aborted)setDownloads(available);
      }).catch(()=>{}).finally(()=>clearTimeout(timer));
    return ()=>{clearTimeout(timer);controller.abort();};
  },[]);
  return <aside className="desktop-promotion" aria-label="Download CAC">
    <Brand aria-hidden="true"/>
    <div><strong>Create beyond the browser.</strong>
      <p>{selected==='ipad'?'Unsigned IPA. Sign with your Apple Account before installing.':
        selected==='android'?'Android 8 or later · ARM64 tablets':'Windows · x64 installer'}</p>
    </div>
    <div className="download-targets">
      <AnimatedSegmentedControl<Platform> ariaLabel="Download platform" value={selected} onChange={select}
        options={targets.map(value=>({value,label:platforms[value].label}))} arrowNavigation wrapSafe/>
      <a href={installer||releases} target="_blank" rel="noopener noreferrer">
        {installer?(selected==='ipad'?'Download unsigned IPA':'Download for '+platforms[selected].label):'View releases'}
        {active==='nightly'?' · Nightly':''}
      </a>
    </div>
  </aside>;
}
