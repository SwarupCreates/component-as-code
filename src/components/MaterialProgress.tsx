import { progressPaths, progressTokens as t } from './progressGeometry';
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';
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
  const width = circle ? wavy ? t.waveSize : t.flatSize : size ?? t.width;
  const height = circle ? width : 2*t.amplitude+t.stroke;
  const initial = progressPaths(circle,wavy,width,amount,600);
  useLayoutEffect(() => {
    const root = svg.current!;
    const active = root.querySelector('.progress-active')!;
    const track = root.querySelector('.progress-track')!;
    const stop = root.querySelector('circle');
    let frame = 0;
    const start = performance.now();
    if (!epoch.current) epoch.current = start;
    const animate = !still && (amount === undefined || (wavy && amount>.1 && amount<.95));
    function draw(now: number) {
      const elapsed = Math.max(0,now-start);
      const finish = completing ? still ? 1 : Math.min(1,elapsed/(t.finish-60)) : 0;
      const time = still ? 600 : 600 + Math.max(0,now-epoch.current);
      const paths = progressPaths(circle,wavy,width,amount,time,finish);
      active.setAttribute('d',paths.active);
      track.setAttribute('d',paths.track);
      stop?.setAttribute('visibility',paths.stop?'visible':'hidden');
      if (animate && finish<1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  },[circle,wavy,width,amount,still,completing]);

  return <svg ref={svg} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={amount === undefined ? undefined : amount*100}
    className={'material-progress '+(circle?'ring':'linear')} data-completing={completing || undefined}
    width={size ?? width} height={circle ? size ?? width : height} viewBox={`0 0 ${width} ${height}`}
    fill="none" strokeWidth={t.stroke} strokeLinecap="round">
    <path className="progress-track" d={initial.track} />
    <path className="progress-active" d={initial.active} />
    {!circle && amount!==undefined && <circle cx={width-t.stop/2} cy={height/2} r={t.stop/2} fill="currentColor" />}
  </svg>;
}
export const MaterialLinearProgress = (props: Progress) => <ProgressIndicator {...props} circle={false} />;
export const MaterialCircularProgress = (props: Progress) => <ProgressIndicator {...props} circle />;
