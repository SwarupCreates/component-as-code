import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { NumberInput } from '../components/PrecisionInput';
import { PrecisionSlider } from '../components/MaterialSlider';
import { Icon } from '../components/Icon';
import { cornerFields, cornerRadiusValue } from './shapes';
import type { LayerBase, LayerProps } from './types';

type Highlight = {layerId:string; x:number; y:number};
const highlight = (detail?:Highlight) => window.dispatchEvent(new CustomEvent('cac-corner',{detail}));
export function useCornerHighlight() {
  const [point,setPoint]=useState<Highlight>();
  useEffect(()=>{
    const change=(event:Event)=>setPoint((event as CustomEvent).detail);
    window.addEventListener('cac-corner',change);
    return ()=>window.removeEventListener('cac-corner',change);
  },[]);
  return point;
}

export function CornerControls({items,patch,selected,overrides}:{
  items:{layer:LayerBase;props:LayerProps}[];
  patch:(value:Partial<LayerProps>)=>void;
  selected?:string[];
  overrides?:Partial<LayerProps>;
}) {
  const [open,setOpen]=useState<'Individual corners'|'Corner smoothing'>();
  const panel=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    const node=panel.current, button=trigger.current;
    if(!open || !node || !button)return;
    function place(){
      const rect=button!.getBoundingClientRect();
      const {offsetWidth:w,offsetHeight:h}=node!;
      node!.style.left=Math.max(6,Math.min(innerWidth-w-6,rect.right-w))+'px';
      node!.style.top=Math.max(6,Math.min(innerHeight-h-6,rect.bottom+h+6<innerHeight?rect.bottom+5:rect.top-h-5))+'px';
    }
    function dismiss(e:PointerEvent){
      if(!node!.contains(e.target as Node)&&!button!.contains(e.target as Node))setOpen(undefined);
    }
    function key(e:KeyboardEvent){
      if(e.key==='Escape'){
        e.stopPropagation();e.preventDefault();setOpen(undefined);button!.focus();
      }
      if(e.key==='Tab'){
        const fields=Array.from(node!.querySelectorAll<HTMLElement>('input:not([disabled]),button:not([disabled])'))
          .filter(field=>field.tabIndex>=0);
        if(e.target===fields[e.shiftKey?0:fields.length-1]){
          e.preventDefault();fields[e.shiftKey?fields.length-1:0]?.focus();
        }
      }
    }
    place();
    const selected=node.querySelector<HTMLInputElement>('[data-selected=true] input');
    (selected??node.querySelector<HTMLInputElement>('input[role=spinbutton]'))?.focus({preventScroll:true});
    selected?.scrollIntoView({block:'nearest'});
    window.addEventListener('pointerdown',dismiss,true);
    window.addEventListener('keydown',key,true);
    window.addEventListener('resize',place);
    window.addEventListener('scroll',place,true);
    return ()=>{
      highlight();
      window.removeEventListener('pointerdown',dismiss,true);
      window.removeEventListener('keydown',key,true);
      window.removeEventListener('resize',place);
      window.removeEventListener('scroll',place,true);
    };
  },[open]);
  const lists=items.map(({layer,props})=>cornerFields(layer,props));
  if(!items.length||lists.some(fields=>!fields.length))return null;
  const {layer,props}=items[0];
  const fields=lists[0].slice().sort((a,b)=>Number(a.label==='Bottom right')-Number(b.label==='Bottom right'));
  const values=items.flatMap(({layer,props},i)=>lists[i].map(f=>props.cornerRadii?.[f.id]??cornerRadiusValue(layer,props)));
  const smooth=props.cornerSmoothing??0;
  const toggle=(name:NonNullable<typeof open>)=><button className="icon-button" type="button" title={name}
    aria-label={name} aria-expanded={open===name} aria-haspopup="dialog"
    onClick={e=>{trigger.current=e.currentTarget;setOpen(open===name?undefined:name);}}>
    {name==='Individual corners'?<Icon name="grid_view" size={16}/>:
      <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 17V12Q3 3 12 3H17M8 17C8 9 9 8 17 8" stroke="currentColor" strokeWidth="2" fill="none"/></svg>}
  </button>;
  return <div className="corner-row">
    <PrecisionSlider label="Corner radius" value={values[0]} mixed={values.some(v=>v!==values[0])} min={0}
      sliderMax={Math.max(1,Math.min(props.width,props.height)/2)} unit="px" step={1} liveTyping
      precision={{icon:'square',description:'Corner radius',decimals:2}}
      onChange={cornerRadius=>patch({cornerRadius,cornerRadii:{}})}/>
    {items.length===1 && toggle('Individual corners')}
    {toggle('Corner smoothing')}
    {open && createPortal(<div role="dialog" aria-label={open} ref={panel} className="corner-panel"
      onPointerDown={e=>e.stopPropagation()}>
      {open==='Individual corners'?<div className="precision-grid">{fields.map(field=>{
        const show=()=>highlight({...field,layerId:layer.id});
        const active=selected?.includes(field.id);
        return <div key={field.id} data-selected={active} onPointerEnter={show} onFocus={show}
          onPointerLeave={()=>highlight()} onBlur={()=>highlight()}>
          <NumberInput label={field.label+' radius'} displayLabel={field.label} density="compact" unit="px" min={0}
            value={props.cornerRadii?.[field.id]??cornerRadiusValue(layer,props)}
            onChange={v=>patch({...(overrides ? {} : {cornerRadius:cornerRadiusValue(layer,props)}),
              cornerRadii:{...(overrides?overrides.cornerRadii:props.cornerRadii),[field.id]:v}})}/>
        </div>;
      })}</div>:<>
        <PrecisionSlider label="Smoothing" min={0} max={100} step={1} snapTo={60} value={smooth*100} unit="%"
          mixed={items.some(item=>(item.props.cornerSmoothing??0)!==smooth)} liveTyping
          precision={{icon:'square',description:'Smoothing',decimals:2}}
          onChange={v=>patch({cornerSmoothing:v/100})}/>
        <button type="button" className="corner-reference" title="60% smoothing reference"
          onClick={()=>patch({cornerSmoothing:.6})}>iOS</button>
      </>}
    </div>,document.body)}
  </div>;
}
