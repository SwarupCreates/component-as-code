import { useLayoutEffect, useRef, type ElementType, type ReactNode } from 'react';
import type { NativePaintTrack } from './nativePaint';

// This renderer is also embedded by codegen so preview and starter projects share the same SVG.
// BEGIN EXPORT
type NativePaintLayerProps = {
  id: string;
  tracks: NativePaintTrack[];
  fill: boolean;
  strokes: string[];
  timing?: string;
  motion?: { linearGradient: ElementType; radialGradient: ElementType };
  motionTiming?: unknown;
  tween?: (node: SVGGradientElement, coords: Record<string, number>) => { pause(): void };
};

// BEGIN STROKE DECORATION
type StrokeDecorationProps = {
  id: string;
  index: number;
  d?: string;
  width: number;
  height: number;
  strokeWidth: number;
  strokeLinejoin: 'miter' | 'round' | 'bevel';
  pattern: { strokeDasharray: string; strokeDashoffset: number; strokeLinecap: 'butt' | 'round' | 'square' };
  timing?: string;
  motionPath?: ElementType;
  motionTiming?: unknown;
  children: ReactNode;
};

function StrokeDecoration({ id, index, d, width, height, strokeWidth, strokeLinejoin, pattern, timing, motionPath, motionTiming, children }/*ts*/: StrokeDecorationProps/*end*/) {
  const stroke = id + '-stroke-' + index;
  const mask = stroke + '-reveal';
  const outset = Math.max(strokeWidth * 3, 4);
  const properties = motionPath ? ['stroke-dasharray', 'stroke-dashoffset'] : ['stroke-width', 'stroke-dasharray', 'stroke-dashoffset'];
  const Path/*ts*/: ElementType/*end*/ = motionPath ?? 'path';
  return <>
    <mask id={mask} maskUnits="userSpaceOnUse" x={-width / 2 - outset} y={-height / 2 - outset}
      width={width + 2 * outset} height={height + 2 * outset} style={{ maskType: 'alpha' }}>
      {children}
    </mask>
    <Path id={stroke + '-ink'} className="shape-decorative-stroke" data-contour-index={index}
      {...(motionPath ? { initial: false, animate: { d, strokeWidth }, transition: motionTiming } : { d, strokeWidth })}
      fill="none" mask={'url(#' + mask + ')'} strokeLinejoin={strokeLinejoin}
      style={{ ...pattern, transition: timing
        ? properties.map(property => property + ' ' + timing).join(', ')
        : undefined }} />
  </>;
}
// END STROKE DECORATION

function NativeGradientTrack({ id, gradient, timing, motion, motionTiming, tween }/*ts*/: Pick<NativePaintLayerProps, 'id' | 'timing' | 'motion' | 'motionTiming' | 'tween'> & { gradient: NonNullable<NativePaintTrack['gradient']> }/*end*/) {
  const node = useRef/*ts*/<SVGGradientElement | null>/*end*/(null);
  const initialCoords = useRef(gradient.coords).current;
  const latestTween = useRef(tween);
  latestTween.current = tween;
  const coordinateKey = JSON.stringify(gradient.coords);
  useLayoutEffect(() => {
    if (!node.current || !latestTween.current) return;
    const active = latestTween.current(node.current, gradient.coords);
    return () => { active.pause(); };
  }, [coordinateKey]);
  const name = gradient.kind === 'linear' ? 'linearGradient' : 'radialGradient';
  const Gradient/*ts*/: ElementType/*end*/ = motion?.[name] ?? name;
  return (
    <Gradient id={id} gradientUnits="userSpaceOnUse"
      {...(motion ? { initial: false, animate: gradient.coords, transition: motionTiming }
        : tween ? { ...initialCoords, ref: node } : gradient.coords)}>
      {gradient.stops.map((stop, index) =>
        <stop key={index} offset={stop.offset} stopColor={stop.color} stopOpacity={stop.opacity}
          style={{ transition: timing ? 'stop-color ' + timing + ', stop-opacity ' + timing : undefined }} />,
      )}
    </Gradient>
  );
}

function NativePaintLayers({ id, tracks, fill, strokes, timing, motion, motionTiming, tween }/*ts*/: NativePaintLayerProps/*end*/) {
  return <>{tracks.map(track => (
    <NativePaintTrackLayer key={track.key} id={id} track={track} fill={fill} strokes={strokes}
      timing={timing} motion={motion} motionTiming={motionTiming} tween={tween} />
  ))}</>;
}

function NativePaintTrackLayer({ id, track, fill, strokes, timing, motion, motionTiming, tween }/*ts*/: Omit<NativePaintLayerProps, 'tracks'> & { track: NativePaintTrack }/*end*/) {
  // Keep the last painted gradient during a fade out, including on rapid re-entry.
  const visiblePaint = useRef(track);
  if (track.opacity !== 0 || track.gradient && visiblePaint.current.opacity === 0) visiblePaint.current = track;
  const { gradient, color } = visiblePaint.current;
  const key = id + '-' + track.key;
  const paint = gradient ? 'url(#' + key + ')' : color;
  const stroke = track.channel === 'stroke';
  if (stroke ? !strokes.length : !fill) return null;
  return (
    <>
      {gradient && <defs><NativeGradientTrack id={key} gradient={gradient} timing={timing}
        motion={motion} motionTiming={motionTiming} tween={tween} /></defs>}
      <g style={{ opacity: track.opacity, transition: timing ? 'opacity ' + timing : undefined }}>
        {stroke
          ? strokes.map(href => <use key={href} href={'#' + href} fill="none" stroke={paint}
              style={{ transition: timing ? 'stroke ' + timing : undefined }} />)
          : <use href={'#' + id + '-path'} fill={paint} stroke="none"
              style={{ transition: timing ? 'fill ' + timing : undefined }} />}
      </g>
    </>
  );
}
// END EXPORT

export { NativePaintLayers, StrokeDecoration };
