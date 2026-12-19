import { cubicBezier } from 'motion/react';

// AndroidX Material 3 ProgressIndicator and WavyProgressIndicator tokens.
// Dimensions are in SVG units at the reference size.
export const progressTokens = {
  stroke: 4, gap: 4, stop: 4, width: 240, flatSize: 40, waveSize: 48,
  amplitude: 3, wavelength: 40, movingWavelength: 20,
  radialAmplitude: 1.6, radialWavelength: 15,
  linearCycle: 1750, circularCycle: 6000, tween: 500, finish: 660, period: 1000,
};
const t = progressTokens;
const tau = Math.PI * 2;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const standard = cubicBezier(.2, 0, 0, 1);
const accelerate = cubicBezier(.3, 0, .8, .15);
const ease = (x: number) => standard(clamp(x));
const cap = t.stroke / 2;
// Suppress subpixel centerlines that rasterize as isolated round caps.
const minSegment = 1;
type Interval = [number, number];

// Clip each AndroidX quadratic half-wave at the actual progress boundaries.
// Its control point is twice the desired peak height. Adjacent slopes match.
function linearWave(start: number, end: number, y: number, height: number, wavelength: number, time: number) {
  const half = wavelength / 2;
  const shift = (time % t.period) / t.period * wavelength;
  let path = '';
  for (let i = Math.floor((start-shift)/half); shift+i*half < end; i++) {
    const base = shift+i*half;
    const x = Math.max(start,base), next = Math.min(end,base+half);
    const u = (x-base)/half, v = (next-base)/half;
    const h = (i%2 ? -4 : 4)*height;
    const at = (f: number) => y+h*f*(1-f);
    if (!path) path = 'M'+xy(x,at(u));
    path += 'Q'+xy((x+next)/2,at(u)+h*(1-2*u)*(v-u)/2)+' '+xy(next,at(v));
  }
  return path;
}

// Hermite cubics in polar coordinates, with shared analytic tangents at every
// crest, trough and crossing. Whole lobes keep the rotating seam continuous.
function ringWave(c: number, radius: number, depth: number, cycles: number, time: number, start: number, end: number) {
  const step = tau/(4*cycles);
  const phase = tau*(time%t.period)/t.period/cycles;
  function point(a: number, tangent: number) {
    const u = cycles*(a-phase);
    const r = radius-depth*(1-Math.cos(u));
    const dr = -depth*cycles*Math.sin(u);
    const x = Math.cos(a), y = Math.sin(a);
    return xy(c+r*x+tangent*(dr*x-r*y),c+r*y+tangent*(dr*y+r*x));
  }
  let path = 'M'+point(start,0), a = start;
  for (let i = Math.floor((start-phase)/step)+1; a<end; i++) {
    const b = Math.min(end,phase+i*step), h = (b-a)/3;
    path += 'C'+point(a,h)+' '+point(b,-h)+' '+point(b,0);
    a = b;
  }
  return path;
}

const xy = (x: number, y: number) => x.toFixed(3)+' '+y.toFixed(3);

function linear(width: number, wavy: boolean, value: number | undefined, time: number, amplitude: number) {
  const clock = time % t.linearCycle;
  const step = (start: number, duration: number) => width * accelerate(clamp((clock-start)/duration));
  const intervals: Interval[] = value === undefined
    ? [[step(900,850),step(650,850)], [step(250,1000),step(0,1000)]]
    : [[0, width*value]];
  const wavelength = value === undefined ? t.movingWavelength : t.wavelength;
  const y = (wavy ? t.amplitude : 0)+cap;
  let active = '', track = '', cursor = 0;
  function remaining(end: number) {
    if (end-cursor >= t.stroke+minSegment) track += 'M'+(cursor+cap)+' '+y+'H'+(end-cap);
  }
  for (const [left,right] of intervals) {
    if (right-left < t.stroke+minSegment) continue;
    remaining(left-t.gap);
    const start = left+cap, length = right-left-t.stroke;
    active += amplitude ? linearWave(start,start+length,y,amplitude*t.amplitude,wavelength,time) : 'M'+start+' '+y+'H'+(right-cap);
    cursor = right+t.gap;
  }
  remaining(width);
  return { active, track, stop: value !== undefined && width-cursor >= t.stop };
}

function rotationAt(time: number) {
  const clock = time % t.circularCycle;
  const quarter = clock % 1500;
  return clock/2000 + (Math.floor(clock/1500)+ease(quarter/300))/4;
}

const decelerate = cubicBezier(.05,.7,.1,1);
export function handoffDuration(time: number) {
  const turn = rotationAt(time)%1;
  return Math.round(300+300*(turn ? 1-turn : 0));
}

function circular(size: number, value: number | undefined, time: number, amplitude: number, finish: number, diameter: number) {
  const c = size/2;
  const radius = c-cap;
  const clock = time % t.circularCycle;
  const turn = rotationAt(time)%1;
  const rotation = turn+(turn ? 1-turn : 0)*finish;
  const fraction = value ?? .1 + .77*ease(1-Math.abs(clock/3000-1));
  const amount = fraction+(1-fraction)*finish;
  const origin = (value===undefined ? rotation : 0)*tau - Math.PI/2;
  const point = (angle: number, r=radius) => xy(c+r*Math.cos(angle),c+r*Math.sin(angle));
  function arc(a: number, b: number) {
    if ((b-a)*radius < minSegment) return '';
    return 'M'+point(a)+'A'+radius+' '+radius+' 0 '+(b-a>Math.PI?1:0)+' 1 '+point(b);
  }
  const whole = 'M'+point(0)+'a'+radius+' '+radius+' 0 1 1 '+(-2*radius)+' 0a'+radius+' '+radius+' 0 1 1 '+(2*radius)+' 0Z';
  // Reserve a cap at each end. The tangent from the track to a clearance
  // disk around the wave bounds the gap even when a trough faces the track.
  const trim = Math.asin(cap/radius);
  if ((amount*tau-2*trim)*radius < minSegment) return {active:'',track:whole,stop:false};
  if (amount>=1) return {active:whole,track:'',stop:false};
  const start = origin+trim, end = origin+amount*tau-trim;
  const gap = amplitude ? Math.asin((t.stroke+t.gap)/radius) : 2*Math.asin((t.stroke+t.gap)/(2*radius));
  const track = arc(end+gap,start+tau-gap);
  const cycles = Math.max(5,Math.round(tau*radius*(diameter/size)/t.radialWavelength));
  const active = amplitude ? ringWave(c,radius,t.radialAmplitude*amplitude,cycles,time,start,end) : arc(start,end);
  return {active,track,stop:false};
}

export const waveTarget = (value?: number) => value === undefined || (value>.1 && value<.95) ? 1 : 0;
export function waveTransition(from: number, to: number, elapsed: number) {
  const fraction = clamp(elapsed/t.tween);
  return from+(to-from)*(to>from ? standard(fraction) : accelerate(fraction));
}

export function progressPaths(circle: boolean, wavy: boolean, width: number,
  value: number | undefined, time: number, completion = 0, strength = waveTarget(value), diameter = width) {
  const finish = decelerate(clamp(completion));
  const amplitude = wavy ? strength*(1-accelerate(clamp(completion))) : 0;
  return circle ? circular(width,value,time,amplitude,finish,diameter) : linear(width,wavy,value,time,amplitude);
}
