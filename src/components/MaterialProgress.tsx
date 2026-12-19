import { handoffDuration, progressPaths, waveTarget, waveTransition, progressTokens as t } from './progressGeometry';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import './materialProgress.css';

const preference = () => window.matchMedia('(prefers-reduced-motion: reduce)');
function subscribe(change: () => void) {
  const query = preference();
  query.addEventListener('change', change);
  return () => query.removeEventListener('change', change);
}
const reduced = () => preference().matches;

// Original radial outlines, in the Material loading indicator sequence.
// Identical point counts let SVG interpolate every boundary point continuously.
function outline(radius: (a: number) => number) {
  return Array.from({ length: 96 }, (_,i) => {
    const a = i*Math.PI/48-Math.PI/2;
    const r = radius(a);
    return (i ? 'L' : 'M') + (24+r*Math.cos(a)).toFixed(2)+' '+(24+r*Math.sin(a)).toFixed(2);
  }).join('')+'Z';
}
const shapes = [
  outline(a => 16 + 2.3*Math.cos(12*a)),
  outline(a => 17 + 1.6*Math.cos(9*a)),
  outline(a => 16.8 + 1.6*Math.cos(5*a) + .45*Math.cos(10*a)),
  outline(a => 19/Math.hypot(Math.cos(a),1.58*Math.sin(a))**.85),
  outline(a => 16 + 3*Math.cos(8*a)),
  outline(a => 16.6 + 2.1*Math.cos(4*a)),
  outline(a => 18.5/Math.hypot(Math.cos(a),1.3*Math.sin(a))),
];
const morph = [...shapes,shapes[0]].join(';');
const easing = shapes.map(()=>'.28 0 .12 1').join(';');

type Props = { label: string; size?: number };
export function MaterialLoadingIndicator({label,size=48,contained=false}: Props & {contained?: boolean}) {
  const still = useSyncExternalStore(subscribe,reduced,()=>true);
  return <span role="status" className={'material-loader'+(contained?' contained':'')} style={{width:size,height:size}}>
    <span className="sr-only">{label}</span>
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path fill="currentColor" d={shapes[0]}>
        {!still && <animate attributeName="d" dur="4.55s" values={morph} calcMode="spline" keySplines={easing} repeatCount="indefinite" />}
      </path>
    </svg>
  </span>;
}

type Progress = Props & { value?: number; wavy?: boolean; completing?: boolean };
function ProgressIndicator({label,value,size,wavy=false,completing=false,circle}: Progress & {circle: boolean}) {
  const still = useSyncExternalStore(subscribe,reduced,()=>true);
  const svg = useRef<SVGSVGElement>(null);
  const epoch = useRef(0);
  const amount = value === undefined ? undefined : Math.max(0,Math.min(1,value));
  const [measured, setMeasured] = useState<number>();
  // A constrained line loses length, never stroke weight or wavelength.
  useLayoutEffect(() => {
    if (circle) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width) setMeasured(entry.contentRect.width);
    });
    observer.observe(svg.current!);
    return () => observer.disconnect();
  }, [circle]);
  const width = circle ? wavy ? t.waveSize : t.flatSize : measured ?? size ?? t.width;
  const target = wavy ? waveTarget(amount) : 0;
  const wave = useRef({ from: target, to: target, start: 0 });
  const height = circle ? width : (wavy ? 2*t.amplitude : 0)+t.stroke;
  const initial = progressPaths(circle,wavy,width,amount,600);
  useLayoutEffect(() => {
    const root = svg.current!;
    const active = root.querySelector('.progress-active')!;
    const track = root.querySelector('.progress-track')!;
    const stop = root.querySelector('circle');
    let frame = 0;
    const start = performance.now();
    if (!epoch.current) epoch.current = start;
    const handoff = handoffDuration(600+start-epoch.current);
    const strength = (now: number) => waveTransition(wave.current.from,wave.current.to,now-wave.current.start);
    if (still || target !== wave.current.to) {
      wave.current = { from: still ? target : strength(start), to: target, start };
    }
    function draw(now: number) {
      const elapsed = Math.max(0,now-start);
      const finish = completing ? still ? 1 : Math.min(1,elapsed/handoff) : 0;
      const time = still ? 600 : 600 + Math.max(0,(completing ? start : now)-epoch.current);
      const paths = progressPaths(circle,wavy,width,amount,time,finish,strength(now),size);
      active.setAttribute('d',paths.active);
      track.setAttribute('d',paths.track);
      stop?.setAttribute('visibility',paths.stop?'visible':'hidden');
      if (!still && finish<1 && (amount === undefined || completing || strength(now)>0 || target)) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  },[circle,wavy,width,amount,still,completing,target,size]);

  return <svg ref={svg} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={amount === undefined ? undefined : amount*100}
    className={'material-progress '+(circle?'ring':'linear')} data-completing={completing || undefined}
    width={size ?? (circle ? width : t.width)} height={circle ? size ?? width : height} viewBox={`0 0 ${width} ${height}`}
    fill="none" strokeWidth={t.stroke} strokeLinecap="round">
    <path className="progress-track" d={initial.track} />
    <path className="progress-active" d={initial.active} />
    {!circle && amount!==undefined && <circle cx={width-t.stop/2} cy={height/2} r={t.stop/2} fill="currentColor" />}
  </svg>;
}
export const MaterialLinearProgress = (props: Progress) => <ProgressIndicator {...props} circle={false} />;
export const MaterialCircularProgress = (props: Progress) => <ProgressIndicator {...props} circle />;
