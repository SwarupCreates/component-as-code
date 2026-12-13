import { createElement as el } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MAJOR_LOADING_MS, useOperation } from '../src/components/useOperation.ts';
import { MaterialLoadingIndicator,MaterialLinearProgress,MaterialCircularProgress } from '../src/components/MaterialProgress.tsx';

export async function runFixture() {
  const root=createRoot(document.querySelector('main'));
  let op;
  function Example(){
    op=useOperation();
    return el('section', {style:{display:'grid',gap:32,justifyItems:'center',padding:48}},
      el(MaterialLoadingIndicator,{label:'Loading'}),
      el(MaterialLoadingIndicator,{label:'Contained',contained:true,size:64}),
      el(MaterialLinearProgress,{label:'Wavy',wavy:true}),
      el(MaterialLinearProgress,{label:'Flat',value:.6}),
      el(MaterialCircularProgress,{label:'Circular',size:56,wavy:true}),
      el(MaterialCircularProgress,{label:'Measured',value:.7}));
  }
  flushSync(()=>root.render(el(Example)));
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const data=[];
  for(const duration of [0,500,1250,'error','cancel']){
    const start=performance.now();
    let launched,visible=false;
    const task=op.run(async()=>{
      launched=performance.now()-start;
      if(duration==='error') throw Error('immediate');
      await sleep(typeof duration==='number'?duration:80);
    },()=>{visible=true;},MAJOR_LOADING_MS);
    if(duration==='cancel') op.cancel();
    await task;
    await sleep(18);
    data.push({duration,launched,elapsed:Math.round(performance.now()-start),status:op.status,visible});
  }
  const results=[];
  const first=op.run(async()=>{await sleep(80);return 1;},v=>results.push(v));
  await op.run(()=>2,v=>results.push(v));
  await first;
  return {data,results};
}
