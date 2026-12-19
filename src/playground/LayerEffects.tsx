import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';


// BEGIN EXPORT
/*ts*/type ShadowFrame = { id: string; visible: boolean; x: number; y: number; spread: number; blur: number; color: string; opacity: number };/*end*/
export function LayerEffects({ effects, timing, overflow, children }/*ts*/: {
  effects: ShadowFrame[]; overflow: number; timing?: string | null; children: ReactNode;
}/*end*/) {
  const id = 'shadow-' + useId().replace(/:/g, '_');
  const target = effects.map(e => ({ ...e, opacity: e.visible ? e.opacity : 0 }));
  const [frame, setFrame] = useState(target);
  const current = useRef(frame);
  const signature = JSON.stringify(target);
  useLayoutEffect(() => {
    const start = current.current;
    const draw = (next/*ts*/: ShadowFrame[]/*end*/) => {
      current.current = next;
      setFrame(next);
    };
    const parts = timing?.match(/^([\d.]+)ms (.+) ([\d.]+)ms$/);
    const from = new Map(start.map(e => [e.id, e]/*ts*/ as const/*end*/));
    const to = new Map(target.map(e => [e.id, e]/*ts*/ as const/*end*/));
    const shared = target.filter(e => from.has(e.id));
    const reordered = start.filter(e => to.has(e.id)).some((e,i) => e.id !== shared[i].id);
    if (!parts || reordered || JSON.stringify(start) === signature ||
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
      [from.get(e.id) ?? { ...e, opacity: 0 }, to.get(e.id) ?? { ...e, opacity: 0 }]);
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
        return { ...b, x: mix(a.x,b.x), y: mix(a.y,b.y), blur: Math.max(0,mix(a.blur,b.blur)),
          spread: mix(a.spread,b.spread), opacity: Math.max(0,Math.min(1,mix(a.opacity,b.opacity))),
          color: '#' + channel(1) + channel(3) + channel(5) };
      }));
      request = requestAnimationFrame(tick);
    }
    request = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(request); clock.cancel(); };
  }, [signature, timing]);
  const visible = frame.filter(e => e.opacity > 0);
  const pad = overflow + Math.ceil(Math.max(0,...visible.map(e =>
    Math.max(Math.abs(e.x),Math.abs(e.y)) + Math.abs(e.spread) + 2*e.blur))) + 2;
  return <>
    {visible.length > 0 && <svg width="0" height="0" aria-hidden="true" style={{ position:'absolute', pointerEvents:'none' }}>
      <defs><filter id={id} x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        {visible.flatMap((e,i) => [
          e.spread !== 0 && <feMorphology key={'m'+i} in="SourceAlpha" operator={e.spread < 0 ? 'erode' : 'dilate'} radius={Math.abs(e.spread)} result={'mask'+i}/>,
          <feGaussianBlur key={'b'+i} in={e.spread ? 'mask'+i : 'SourceAlpha'} stdDeviation={e.blur/2} result={'blur'+i}/>,
          <feOffset key={'o'+i} in={'blur'+i} dx={e.x} dy={e.y} result={'offset'+i}/>,
          <feFlood key={'f'+i} floodColor={e.color} floodOpacity={e.opacity} result={'color'+i}/>,
          <feComposite key={'c'+i} operator="in" in={'color'+i} in2={'offset'+i} result={'shadow'+i}/>,
        ])}
        <feMerge>{visible.map((e,i) => <feMergeNode key={e.id} in={'shadow'+i}/>)}<feMergeNode in="SourceGraphic"/></feMerge>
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
