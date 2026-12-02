import { m, type Transition } from 'motion/react';
import { compileStrokeContours, resolveStrokeTrim } from './strokeTrim';
import { resolveLayerStrokePaint, vectorPaintToCss, type LayerProps, type VectorGeometry } from './types';

export function TrimmedVectorStroke({ geometry, props, transition, morph, animeDriven, paintId }: {
  geometry: VectorGeometry;
  props: LayerProps;
  transition?: string;
  morph?: Transition;
  animeDriven?: boolean;
  paintId?: string;
}) {
  const trim = resolveStrokeTrim(props);
  const stroke = vectorPaintToCss(resolveLayerStrokePaint(props));
  return compileStrokeContours(geometry, Boolean(morph || animeDriven)).map((contour, index) => {
    const common = {
      className: 'shape-trim-stroke',
      id: paintId ? paintId + '-stroke-' + index : undefined,
      pathLength: 1,
      fill: 'none',
      strokeLinecap: props.strokeLinecap ?? 'round',
      strokeLinejoin: props.strokeLinejoin ?? 'round',
      style: {
        stroke: paintId ? undefined : stroke,
        strokeWidth: props.strokeWidth,
        strokeDasharray: trim.dasharray,
        strokeDashoffset: trim.dashoffset,
        strokeOpacity: trim.opacity,
        transition: transition ?? 'none',
      },
    };
    if (morph) {
      const { style, ...attributes } = common;
      const { transition: _transition, ...paint } = style;
      return <m.path key={contour.id} {...attributes} initial={false}
        animate={{ d: contour.d, ...paint }} transition={morph} />;
    }
    return <path key={contour.id} {...common} d={animeDriven ? undefined : contour.d} />;
  });
}
