import { m, type Transition } from 'motion/react';
import { compileStrokeContours, resolveStrokePattern, resolveStrokeTrim } from './strokeTrim';
import { StrokeDecoration } from './NativePaintLayers';
import { resolveLayerStrokePaint, vectorPaintToCss, type LayerProps, type VectorGeometry } from './types';

export function TrimmedVectorStroke({ geometry, props, transition, morph, animeDriven, paintId, patternTiming, patterned }: {
  geometry: VectorGeometry;
  props: LayerProps;
  transition?: string;
  morph?: Transition;
  animeDriven?: boolean;
  paintId?: string;
  patternTiming?: string;
  patterned?: boolean;
}) {
  const trim = resolveStrokeTrim(props);
  const stroke = vectorPaintToCss(resolveLayerStrokePaint(props));
  const pattern = patterned ? resolveStrokePattern(props) : undefined;
  return compileStrokeContours(geometry, Boolean(morph || animeDriven)).map((contour, index) => {
    const common = {
      className: 'shape-trim-stroke',
      id: paintId ? paintId + '-stroke-' + index : undefined,
      pathLength: 1,
      fill: 'none',
      strokeLinecap: pattern?.strokeLinecap ?? props.strokeLinecap ?? 'round',
      strokeLinejoin: props.strokeLinejoin ?? 'round',
      style: {
        stroke: pattern ? '#fff' : paintId ? undefined : stroke,
        strokeWidth: props.strokeWidth + (pattern ? 1 : 0),
        strokeDasharray: trim.dasharray,
        strokeDashoffset: trim.dashoffset,
        visibility: trim.visibility,
      },
    };
    const { style, ...attributes } = common;
    const d = animeDriven ? undefined : contour.d;
    const reveal = morph
      ? <m.path key={contour.id} {...attributes} initial={false} animate={{ d, ...style }} transition={morph} />
      : <path key={contour.id} {...attributes} style={{ ...style, transition: transition ?? 'none' }} d={d} />;
    return pattern && paintId ? <StrokeDecoration key={contour.id} id={paintId} index={index} d={d}
      width={geometry.width} height={geometry.height} strokeWidth={props.strokeWidth}
      strokeLinejoin={props.strokeLinejoin ?? 'round'} pattern={pattern}
      timing={patternTiming} motionPath={morph ? m.path : undefined} motionTiming={morph}>{reveal}</StrokeDecoration> : reveal;
  });
}
