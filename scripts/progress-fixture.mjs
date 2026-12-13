import {createElement as h} from 'react';
import {createRoot} from 'react-dom/client';
import {MaterialLinearProgress as L, MaterialCircularProgress as C} from '../src/components/MaterialProgress.tsx';

export function mount() {
  const root=document.createElement('main');
  document.body.append(root);
  root.style.cssText='position:fixed;inset:0;z-index:50000;display:grid;align-content:center;justify-content:center;align-items:center;grid-template-columns:60px 240px 240px 52px 52px;gap:26px;background:var(--md-sys-color-surface);color:var(--md-sys-color-on-surface)';
  root.id='demo';
  createRoot(root).render([0,.05,.25,.5,.75,.95,1,undefined].flatMap((value,i)=>[
    h('span',{key:'label'+i},value===undefined?'Auto':value*100+'%'),
    ...[L,L,C,C].map((Control,j)=>h(Control,{key:i+'-'+j,value,label:'Sample '+i+' '+j,wavy:!!(j%2)}))]));
}
