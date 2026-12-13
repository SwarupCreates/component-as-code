import { cubicBezier } from 'motion/react';

// AndroidX Material 3 ProgressIndicator and WavyProgressIndicator tokens.
// Dimensions are in SVG units at the reference size.
export const progressTokens = {
  stroke: 4, gap: 4, stop: 4, width: 240, flatSize: 40, waveSize: 48,
  amplitude: 3, wavelength: 40, movingWavelength: 20,
  radialAmplitude: 1.6, radialWavelength: 15,
  linearCycle: 1750, circularCycle: 6000, finish: 320,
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

// Smooth quadratic joins between evenly spaced samples. Exact ends matter for cap clearance.
function wave(length: number, wavelength: number, point: (fraction: number) => string) {
  const count = Math.max(2, Math.ceil(16 * length / wavelength));
  let d = 'M' + point(0);
  for (let i = 0; i < count; i++) d += 'Q' + point((i+.5)/count) + ' ' + point((i+1)/count);
  return d;
}
const xy = (x: number, y: number) => x.toFixed(3)+' '+y.toFixed(3);

function linear(width: number, value: number | undefined, time: number, amplitude: number) {
  const clock = time % t.linearCycle;
  const step = (start: number, duration: number) => width * accelerate(clamp((clock-start)/duration));
  const intervals: Interval[] = value === undefined
    ? [[step(900,850),step(650,850)], [step(250,1000),step(0,1000)]]
    : [[0, width*value]];
  const wavelength = value === undefined ? t.movingWavelength : t.wavelength;
  const y = t.amplitude+cap;
  let active = '', track = '', cursor = 0;
  function remaining(end: number) {
    if (end-cursor >= t.stroke+minSegment) track += 'M'+(cursor+cap)+' '+y+'H'+(end-cap);
  }
  for (const [left,right] of intervals) {
    if (right-left < t.stroke+minSegment) continue;
    remaining(left-t.gap);
    const start = left+cap, length = right-left-t.stroke;
    active += amplitude ? wave(length,wavelength,f => {
      const x = start+f*length;
      return xy(x,y+amplitude*t.amplitude*Math.sin(tau*(x/wavelength-time/1000)));
    }) : 'M'+start+' '+y+'H'+(right-cap);
    cursor = right+t.gap;
  }
  remaining(width);
  return { active, track, stop: value !== undefined && width-cursor >= t.stop };
}

function circular(size: number, value: number | undefined, time: number, amplitude: number, finish: number) {
  const c = size/2;
  const radius = c-cap-(size===t.waveSize ? t.radialAmplitude : 0);
  const clock = time % t.circularCycle;
  const quarter = clock % 1500;
  const rotation = clock/2000 + (Math.floor(clock/1500)+ease(quarter/300))/4;
  const fraction = value ?? .1 + .77*ease(1-Math.abs(clock/3000-1));
  const amount = fraction+(1-fraction)*finish;
  const origin = (value===undefined ? rotation : 0)*tau - Math.PI/2;
  const point = (angle: number, r=radius) => xy(c+r*Math.cos(angle),c+r*Math.sin(angle));
  function arc(a: number, b: number) {
    if ((b-a)*radius < minSegment) return '';
    return 'M'+point(a)+'A'+radius+' '+radius+' 0 '+(b-a>Math.PI?1:0)+' 1 '+point(b);
  }
  const whole = 'M'+point(0)+'a'+radius+' '+radius+' 0 1 1 '+(-2*radius)+' 0a'+radius+' '+radius+' 0 1 1 '+(2*radius)+' 0Z';
  // A cap consumes half a stroke at each end. Use angular clearance at the
  // smallest possible radius so a moving trough cannot touch the track.
  const trim = Math.asin(cap/radius);
  if ((amount*tau-2*trim)*radius < minSegment) return {active:'',track:whole,stop:false};
  if (amount>=1) return {active:whole,track:'',stop:false};
  const start = origin+trim, end = origin+amount*tau-trim;
  const gap = 2*Math.asin((t.stroke+t.gap)/(2*(radius-t.radialAmplitude*amplitude)));
  const track = arc(end+gap,start+tau-gap);
  const cycles = Math.round(tau*radius/t.radialWavelength);
  const active = amplitude ? wave((end-start)*radius,t.radialWavelength,f=>{
    const a = start+f*(end-start);
    return point(a,radius+amplitude*t.radialAmplitude*Math.sin(a*cycles-tau*time/1000));
  }) : arc(start,end);
  return {active,track,stop:false};
}

export function progressPaths(circle: boolean, wavy: boolean, width: number,
  value: number | undefined, time: number, completion = 0) {
  const finish = ease(completion);
  const amplitude = !wavy ? 0 : value === undefined ? 1-finish
    : Math.min(ease((value-.1)/.05),ease((.95-value)/.05));
  return circle ? circular(width,value,time,amplitude,finish) : linear(width,value,time,amplitude);
}
