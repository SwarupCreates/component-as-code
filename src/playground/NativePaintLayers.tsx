import { Fragment, useLayoutEffect, useRef, type ElementType, type ReactNode } from 'react';
import type { NativePaintTrack } from './nativePaint';
import type { ArtworkPaintFrame } from './artworkPaint';

// This renderer is also embedded by codegen so preview and starter projects share the same SVG.
// BEGIN EXPORT
type NativePaintLayerProps = {
  id: string;
  tracks: NativePaintTrack[];
  // WebKit does not animate inherited geometry from a transitioning path in defs.
  cssWidth?: number;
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

// BEGIN NATIVE GEOMETRY PAINT
function NativePaintLayers({ id, tracks, fill, cssWidth, strokes, timing, motion, motionTiming, tween }/*ts*/: NativePaintLayerProps/*end*/) {
  const mode = tracks[0]?.alignment;
  const outside = mode === 'outer';
  return <>
    {(outside || mode === 'inner') && <defs>
      <mask id={id + '-alignment'} maskUnits="userSpaceOnUse" {...tracks[0].maskBounds}>
        {outside && <rect {...tracks[0].maskBounds} fill="white" />}
        <use href={'#' + id + '-path'} fill={outside ? 'black' : 'white'} stroke="none" />
      </mask>
    </defs>}
    {tracks.map(track => (
      <NativePaintTrackLayer key={track.key} id={id} track={track} cssWidth={cssWidth} fill={fill} strokes={strokes}
        timing={timing} motion={motion} motionTiming={motionTiming} tween={tween} />
    ))}</>;
}

function NativePaintTrackLayer({ id, track, fill, cssWidth, strokes, timing, motion, motionTiming, tween }/*ts*/: Omit<NativePaintLayerProps, 'tracks'> & { track: NativePaintTrack }/*end*/) {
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
      <g mask={stroke && (track.alignment === 'inner' || track.alignment === 'outer') ? 'url(#' + id + '-alignment)' : undefined}
        style={{ opacity: track.opacity, transition: timing ? 'opacity ' + timing : undefined }}>
        {stroke
          ? strokes.map(href => <use key={href} href={'#' + href} fill="none" stroke={paint}
              strokeWidth={cssWidth}
              style={{ transition: timing ? 'stroke ' + timing + ', stroke-width ' + timing : undefined }} />)
          : <use href={'#' + id + '-path'} fill={paint} stroke="none"
              style={{ transition: timing ? 'fill ' + timing : undefined }} />}
      </g>
    </>
  );
}
// END NATIVE GEOMETRY PAINT

// BEGIN ARTWORK PAINT
type ArtworkPaintLayersProps = Pick<NativePaintLayerProps, 'id' | 'timing' | 'motion' | 'motionTiming' | 'tween'> & {
  frames: ArtworkPaintFrame[] | null;
  transforms: string[];
  render: (id: string, frame: ArtworkPaintFrame, timing?: string) => ReactNode;
};

function artworkShapePaint(id/*ts*/: string/*end*/, frame/*ts*/: ArtworkPaintFrame/*end*/, index/*ts*/: number/*end*/) {
  const value = (track/*ts*/: NativePaintTrack/*end*/) => track.gradient
    ? 'url(#' + id + '-' + track.channel + '-' + index + ')' : track.color ?? 'none';
  return {
    fill: value(frame.fill), fillOpacity: frame.fill.opacity,
    stroke: frame.strokeWidth > 0 ? value(frame.stroke) : 'none', strokeOpacity: frame.stroke.opacity,
    strokeWidth: frame.strokeWidth, strokeLinecap: frame.strokeLinecap, strokeLinejoin: frame.strokeLinejoin,
  };
}

function artworkShapeTransition(timing/*ts*/?: string/*end*/) {
  return timing ? ['fill', 'stroke', 'fill-opacity', 'stroke-opacity', 'stroke-width']
    .map(property => property + ' ' + timing).join(', ') : undefined;
}

function ArtworkPaintLayers({ frames, ...props }/*ts*/: ArtworkPaintLayersProps/*end*/) {
  const last = useRef(frames);
  if (frames) last.current = frames;
  return <>{last.current?.map(frame => <ArtworkPaintLayer key={frame.key} {...props} frame={frame} />)}</>;
}

function ArtworkPaintLayer({ id, frame, transforms, render, timing, motion, motionTiming, tween }/*ts*/: Omit<ArtworkPaintLayersProps, 'frames'> & { frame: ArtworkPaintFrame }/*end*/) {
  const visible = useRef(frame);
  if (frame.opacity > 0) visible.current = frame;
  const branch = id + '-' + frame.key;
  const paint = visible.current;
  if (!transforms.length) return <>{render(branch, paint, timing)}</>;
  return <g data-artwork-paint={frame.key} style={{ opacity: frame.opacity, transition: timing ? 'opacity ' + timing : undefined }}>
    <defs>{[paint.fill, paint.stroke].map(track => {
      if (!track.gradient) return null;
      const root = branch + '-' + track.channel;
      const Gradient = track.gradient.kind === 'linear' ? 'linearGradient' : 'radialGradient';
      return <Fragment key={track.channel}>
        <NativeGradientTrack id={root} gradient={track.gradient} timing={timing} motion={motion} motionTiming={motionTiming} tween={tween} />
        {transforms.map((matrix, index) => <Gradient key={index} id={root + '-' + index} href={'#' + root}
          gradientUnits="userSpaceOnUse" gradientTransform={matrix || undefined} />)}
      </Fragment>;
    })}</defs>
    {render(branch, paint, timing)}
  </g>;
}
// END ARTWORK PAINT
// END EXPORT

export { NativePaintLayers, StrokeDecoration, ArtworkPaintLayers, artworkShapePaint, artworkShapeTransition };
