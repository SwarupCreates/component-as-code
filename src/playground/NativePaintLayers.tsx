import { useLayoutEffect, useRef, type ElementType } from 'react';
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

export { NativePaintLayers };
