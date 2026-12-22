import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';


// BEGIN EXPORT
/*ts*/type EffectFrame = { type: string; id: string; visible: boolean; x: number; y: number; spread: number; blur: number; color: string; opacity: number };/*end*/
export function LayerEffects({ effects, timing, overflow, clip, children }/*ts*/: {
  effects: EffectFrame[]; clip?: '' | {d:string; evenOdd:boolean; width:number; height:number; flipX:boolean; flipY:boolean}; overflow: number; timing?: string | null; children: ReactNode;
}/*end*/) {
  const id = 'shadow-' + useId().replace(/:/g, '_');
  const neutral = (e/*ts*/: EffectFrame/*end*/) => e.type.endsWith('-blur') ? { ...e, blur: 0 } : { ...e, opacity: 0 };
  const target = effects.map(e => e.visible ? e : neutral(e));
  const [frame, setFrame] = useState(target);
  const current = useRef(frame);
  const signature = JSON.stringify(target);
  useLayoutEffect(() => {
    const start = current.current;
    if (JSON.stringify(start) === signature) return;
    const draw = (next/*ts*/: EffectFrame[]/*end*/) => {
      current.current = next;
      setFrame(next);
    };
    const parts = timing?.match(/^([\d.]+)ms (.+) ([\d.]+)ms$/);
    const from = new Map(start.map(e => [e.id, e]/*ts*/ as const/*end*/));
    const to = new Map(target.map(e => [e.id, e]/*ts*/ as const/*end*/));
    const shared = target.filter(e => from.has(e.id));
    const reordered = start.filter(e => to.has(e.id)).some((e,i) => e.id !== shared[i].id || e.type !== shared[i].type);
    if (!parts || reordered ||
        typeof KeyframeEffect === 'undefined' || !CSS.supports('animation-timing-function',parts[2])) {
      draw(target);
      return;
    }
    // Retain a removed shadow's paint order until its opacity reaches zero.
    const ordered = [...target];
    for (let i = start.length - 1; i >= 0; i--) {
      if (to.has(start[i].id)) continue;
      const next = ordered.findIndex(e => e.id === start[i+1]?.id);
      ordered.splice(next < 0 ? ordered.length : next, 0, start[i]);
    }
    const pairs = ordered.map(e =>
      [from.get(e.id) ?? neutral(e), to.get(e.id) ?? neutral(e)]);
    // Sample the exact driver CSS timing, including linear() spring overshoot.
    const clock = new Animation(new KeyframeEffect(null, [], {
      duration: Number(parts[1]), easing: parts[2], delay: Number(parts[3]), fill: 'both',
    }), document.timeline);
    clock.play();
    let request = 0;
    function tick() {
      if (clock.playState === 'finished') { draw(target); return; }
      const t = clock.effect?.getComputedTiming().progress ?? 0;
      const mix = (a/*ts*/: number/*end*/, b/*ts*/: number/*end*/) => a + (b-a)*t;
      draw(pairs.map(([a,b]) => {
        const channel = (i/*ts*/: number/*end*/) => Math.min(255, Math.max(0, Math.round(mix(
          parseInt(a.color.slice(i,i+2),16), parseInt(b.color.slice(i,i+2),16))))).toString(16).padStart(2,'0');
        return { ...b, x: mix(a.x,b.x), y: mix(a.y,b.y), blur: Math.min(128,Math.max(0,mix(a.blur,b.blur))),
          spread: mix(a.spread,b.spread), opacity: Math.max(0,Math.min(1,mix(a.opacity,b.opacity))),
          color: '#' + channel(1) + channel(3) + channel(5) };
      }));
      request = requestAnimationFrame(tick);
    }
    request = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(request); clock.cancel(); };
  }, [signature, timing]);
  const visible = frame.filter(e => e.type === 'layer-blur' ? e.blur > 0 : e.type !== 'background-blur' && e.opacity > 0);
  // Gaussian convolutions combine by variance. Keep the glass plane behind the foreground filters.
  const glass = Math.hypot(...frame.filter(e=>e.type==='background-blur').map(e=>e.blur/2));
  const marker = useRef/*ts*/<HTMLDivElement>/*end*/(null);
  const [matrixText,setMatrixText] = useState('');
  const [coverage,setCoverage] = useState(1);
  const active = Boolean(clip && glass>0);
  useLayoutEffect(()=>{
    if (!active || !clip || !marker.current) return;
    const parent = marker.current.parentElement;
    const layer = parent?.hasAttribute('data-artwork-reflection') ? parent.parentElement : parent;
    const source = layer?.previousElementSibling;
    if (!layer || !(source instanceof HTMLElement) || !source.hasAttribute('data-backdrop-source')) return;
    // Follow the actual driver transform. No screen capture or readback.
    const align=()=>{
      const pad=parseFloat(source.style.width)/2;
      const style=getComputedStyle(layer);
      const matrix=new DOMMatrix(style.transform==='none' ? undefined : style.transform);
      const w=parseFloat(style.width), h=parseFloat(style.height);
      if(!(w>0 && h>0 && clip.width>0 && clip.height>0))return;
      setCoverage(Number(style.opacity));
      const transform=new DOMMatrix().translate(pad,pad).multiply(matrix)
        .scale((clip.flipX?-1:1)*w/clip.width,(clip.flipY?-1:1)*h/clip.height)
        .translate(-clip.width/2,-clip.height/2).toString();
      setMatrixText(transform);
    };
    align();
    // Connecting before the transformed mask is laid out can cache the
    // untransformed path on the first zero-to-positive radius change.
    let connect=requestAnimationFrame(()=>{
      connect=requestAnimationFrame(()=>{
        source.style.filter='url(#'+id+'-glass)';
      });
    });
    let request=0;
    const observe=new MutationObserver(align);
    // The backdrop must follow the pen's current frame through reversals.
    const ink = parent?.querySelector(':scope > [data-effect-surface] svg path[d]');
    const mask = marker.current.querySelector('path');
    const sync = () => {
      const d = ink?.getAttribute('d');
      if (d && mask && d !== mask.getAttribute('d')) mask.setAttribute('d',d);
    };
    const outline = new MutationObserver(sync);
    if (ink) { sync(); outline.observe(ink,{attributes:true,attributeFilter:['d']}); }
    observe.observe(layer,{attributes:true,attributeFilter:['style']});
    observe.observe(source,{attributes:true,attributeFilter:['style']});
    const track=()=>{
      cancelAnimationFrame(request);
      align();
      if(layer.getAnimations().length)request=requestAnimationFrame(track);
    };
    request=requestAnimationFrame(track);
    layer.addEventListener('transitionrun',track);
    return ()=>{cancelAnimationFrame(connect);outline.disconnect();observe.disconnect();cancelAnimationFrame(request);layer.removeEventListener('transitionrun',track);source.style.filter='';};
  },[active,id,!!matrixText,JSON.stringify(clip)]);
  let extent = 0;
  let input = 'SourceGraphic';
  // Merge consecutive drop shadows in original paint order, including pre-stack projects.
  let drops/*ts*/: number[]/*end*/ = [];
  const stages = visible.map((e,i) => {
    const previous = input;
    const drop = e.type === 'drop-shadow';
    if (drop) drops.push(i);
    const merge = drop && visible[i+1]?.type !== 'drop-shadow';
    const run = drops;
    if (merge) drops = [];
    if (!drop || merge) input = 'stage'+i;
    if (e.type === 'layer-blur') {
      extent += 2*e.blur;
      return <feGaussianBlur key={e.id} in={previous} stdDeviation={e.blur/2} result={input}/>;
    }
    const inner = e.type === 'inner-shadow';
    if (!inner) extent = Math.max(extent,Math.max(Math.abs(e.x),Math.abs(e.y)) + Math.abs(e.spread) + 2*e.blur);
    // Shadows derive from the original silhouette, never from neighbouring shadows.
    return [
      e.spread !== 0 && <feMorphology key={'m'+i} in="SourceAlpha" operator={(e.spread < 0) !== inner ? 'erode' : 'dilate'} radius={Math.abs(e.spread)} result={'mask'+i}/>,
      <feGaussianBlur key={'b'+i} in={e.spread ? 'mask'+i : 'SourceAlpha'} stdDeviation={e.blur/2} result={'blur'+i}/>,
      <feOffset key={'o'+i} in={'blur'+i} dx={e.x} dy={e.y} result={'offset'+i}/>,
      <feFlood key={'f'+i} floodColor={e.color} floodOpacity={e.opacity} result={'color'+i}/>,
      <feComposite key={'c'+i} operator={inner?'out':'in'} in={'color'+i} in2={'offset'+i} result={'shadow'+i}/>,
      inner && <feComposite key={'a'+i} operator="in" in={'shadow'+i} in2="SourceAlpha" result={'inside'+i}/>,
      inner ? <feComposite key={'i'+i} operator="atop" in={'inside'+i} in2={previous} result={input}/> :
        merge && <feMerge key={'d'+i} result={input}>
          {run.map(n=><feMergeNode key={n} in={'shadow'+n}/>)}<feMergeNode in={previous}/>
        </feMerge>,
    ];
  });
  const pad = overflow + Math.ceil(extent) + 2;
  return <>
    {clip && glass > 0 && <div ref={marker} aria-hidden="true" data-effect-backdrop="" style={{position:'absolute',inset:0,pointerEvents:'none'}}>
      <svg width="0" height="0"><defs>
        {/* WebKit drops a referenced element's own transform. Transform its child instead. */}
        <g id={id+'-mask'}><path transform={matrixText} fillOpacity={coverage} d={clip.d} fillRule={clip.evenOdd?'evenodd':'nonzero'}/></g>
        {matrixText && <filter id={id+'-glass'} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation={glass} result="soft"/>
          <feImage key={matrixText} xlinkHref={'#'+id+'-mask'} result="mask"/>
          <feComposite operator="in" in="soft" in2="mask" result="inside"/>
          <feComposite operator="out" in="SourceGraphic" in2="mask" result="outside"/>
          <feComposite operator="arithmetic" in="inside" in2="outside" k2="1" k3="1"/>
        </filter>}
      </defs></svg>
    </div>}
    {visible.length > 0 && <svg width="0" height="0" aria-hidden="true" style={{ position:'absolute', pointerEvents:'none' }}>
      <defs><filter id={id} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        {stages}
      </filter></defs>
    </svg>}
    {/* WebKit clips nested SourceGraphic to the surface even with wider filter bounds. */}
    <div data-effect-surface="" style={{ position:'absolute', inset:-pad, pointerEvents:'none',
      filter:visible.length ? 'url(#'+id+')' : undefined }}>
      <div style={{ position:'absolute', inset:pad, pointerEvents:'auto' }}>{children}</div>
    </div>
  </>;
}
// END EXPORT
