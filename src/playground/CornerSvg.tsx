import { useLayoutEffect, useRef } from 'react';

// BEGIN EXPORT
// Sample the CSS adapter's easing on a paint-free Web Animation. SVG d
// transitions are unavailable in some WebKit versions, especially in defs.
export function CornerSvg({ timing, outline, ...svg }/*ts*/: React.SVGProps<SVGSVGElement> & {
  timing?: string | null; outline:string;
}/*end*/) {
  const root=useRef/*ts*/<SVGSVGElement>/*end*/(null);
  const previous=useRef(new WeakMap/*ts*/<Element,string>/*end*/());
  useLayoutEffect(()=>{
    const node=root.current;
    if(!node)return;
    const paths=Array.from(node.querySelectorAll('path[d]'));
    const number=/-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
    const tweens=paths.flatMap(path=>{
      const from=previous.current.get(path);
      const to=path.getAttribute('d')||'';
      previous.current.set(path,to);
      if(!from||from===to||from.replace(number,'#')!==to.replace(number,'#'))return [];
      const a=(from.match(number)||[]).map(Number), b=(to.match(number)||[]).map(Number);
      return [(fraction/*ts*/:number/*end*/)=>{
        let i=0;
        const d=fraction===1?to:to.replace(number,()=>{
          const j=i++;
          return String(a[j]+(b[j]-a[j])*fraction);
        });
        previous.current.set(path,d);
        path.setAttribute('d',d);
      }];
    });
    const parts=timing?.match(/^([\d.]+)ms (.+) ([\d.]+)ms$/);
    if(!tweens.length || !parts)return;
    const clock=node.animate([{},{}],{duration:Number(parts[1]),delay:Number(parts[3]),easing:parts[2],fill:'both'});
    let frame=0;
    const tick=()=>{
      const done=clock.playState==='finished';
      const t=done?1:Math.min(1,Math.max(0,clock.effect?.getComputedTiming().progress??0));
      tweens.forEach(draw=>draw(t));
      if(!done)frame=requestAnimationFrame(tick);
    };
    tick();
    return ()=>{cancelAnimationFrame(frame);clock.cancel();};
  },[outline,timing]);
  return <svg {...svg} ref={root}/>;
}
// END EXPORT
