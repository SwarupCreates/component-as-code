import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { layoutSpring, useLayoutMotion } from '../motion';

// Leave React order and the document untouched until pointer-up. Pointer capture
// stays on the initiating handle even as variable-height neighbours move.
export function useEffectOrder() {
  const motion = useLayoutMotion();
  const cancel = useRef<()=>void>(()=>{});
  const [drag,setDrag] = useState<{from:number; to:number; shift:number; distance:number}>();
  useEffect(()=>()=>cancel.current(),[]);

  function start(event:PointerEvent<HTMLButtonElement>, from:number, min:number, commit:(by:number)=>void) {
    if (event.button!==0 || !event.isPrimary) return;
    const handle=event.currentTarget;
    const body=handle.closest<HTMLElement>('.inspector-body');
    const section=handle.closest('.layer-effects');
    if(!body || !section) return;
    cancel.current();
    const rows=Array.from(section.querySelectorAll<HTMLElement>('.effect-row')).map(el=>el.getBoundingClientRect());
    const row=rows[from];
    const gap=rows[1].top-rows[0].bottom;
    const origin=event.clientY, scroll=body.scrollTop, pointer=event.pointerId;
    let y=origin, to=from, frame=0;
    handle.setPointerCapture(pointer);
    const update=()=>{
      const distance=y-origin+body.scrollTop-scroll;
      to=from;
      while(to+1<rows.length && row.bottom+distance>rows[to+1].top+rows[to+1].height/2)to++;
      while(to>min && row.top+distance<rows[to-1].top+rows[to-1].height/2)to--;
      setDrag({from,to,distance,shift:row.height+gap});
    };
    const scrollEdge=()=>{
      const bounds=body.getBoundingClientRect();
      const delta=Math.max(-12,Math.min(12,(Math.max(0,y-bounds.bottom+32)+Math.min(0,y-bounds.top-32))/3));
      if(delta && Math.abs(y-origin)>3){
        const old=body.scrollTop;
        body.scrollTop+=delta;
        if(body.scrollTop!==old)update();
      }
      frame=requestAnimationFrame(scrollEdge);
    };
    function move(e:globalThis.PointerEvent){
      if(e.pointerId===pointer){y=e.clientY;update();}
    }
    function finish(e:globalThis.PointerEvent){
      if(e.pointerId!==pointer)return;
      move(e);
      cleanup();
      if(to!==from)commit(to-from);
    }
    function escape(e:KeyboardEvent){
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cleanup();}
    }
    function cleanup(){
      cancelAnimationFrame(frame);
      handle.removeEventListener('pointermove',move);
      handle.removeEventListener('pointerup',finish);
      handle.removeEventListener('pointercancel',cleanup);
      handle.removeEventListener('lostpointercapture',cleanup);
      window.removeEventListener('blur',cleanup);
      window.removeEventListener('keydown',escape,true);
      if(handle.hasPointerCapture(pointer))handle.releasePointerCapture(pointer);
      cancel.current=()=>{};
      setDrag(undefined);
    }
    cancel.current=cleanup;
    handle.addEventListener('pointermove',move);
    handle.addEventListener('pointerup',finish);
    handle.addEventListener('pointercancel',cleanup);
    handle.addEventListener('lostpointercapture',cleanup);
    window.addEventListener('blur',cleanup);
    window.addEventListener('keydown',escape,true);
    update();
    frame=requestAnimationFrame(scrollEdge);
  }

  function position(i:number){
    const active=drag?.from===i;
    const y=!drag?0:active?drag.distance:
      i>drag.from && i<=drag.to ? -drag.shift : i<drag.from && i>=drag.to ? drag.shift : 0;
    return {animate:{y}, transition:drag && !active && motion ? layoutSpring : {duration:0},
      'data-dragging':active||undefined,
      'data-insert':drag && !active && drag.to===i ? (drag.from<i?'after':'before') : undefined};
  }
  return {start,position};
}
