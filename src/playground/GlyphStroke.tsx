import { useId, type ReactNode } from 'react';
import { resolveLayerStrokePaint, type LayerProps } from './types';

export function glyphPen(props: LayerProps) {
  const paint = resolveLayerStrokePaint(props);
  return { mode: props.strokeAlignment ?? 'center', thickness: props.strokeWidth,
    ink: paint.kind === 'solid' ? paint.color : props.stroke, alpha: paint.kind === 'none' ? 0 : paint.opacity };
}

// BEGIN EXPORT
// Paint the native glyph outline in white. Intersect with the glyph for inner
// or knock out its interior for outer, then tint the resulting luminance mask.
export function GlyphStroke({ children, mode, thickness, ink, alpha, timing }/*ts*/: {
  children: ReactNode; mode: string; thickness: number; ink: string; alpha: number; timing?: string | null;
}/*end*/) {
  const id = useId() + '-glyph';
  if (!thickness && !timing) return <>{children}</>;
  const pad = Math.ceil(thickness * 2) + 8;
  const inside = mode === 'inner';
  return <>{children}
    <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
      <defs><filter id={id} colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1 0 0 0 0" result="band" />
        <feFlood floodColor={ink} style={{ transition: timing ? 'flood-color ' + timing : undefined }} />
        <feComposite in2="band" operator="in" />
      </filter></defs>
    </svg>
    <div aria-hidden="true" style={{ position: 'absolute', pointerEvents: 'none', userSelect: 'none',
      inset: -pad, background: 'black', filter: 'url(#' + id + ')', opacity: alpha,
      transition: timing ? 'opacity ' + timing : undefined }}>
      <div style={{ position: 'absolute', inset: pad, WebkitTextFillColor: 'transparent',
        WebkitTextStroke: thickness * (mode === 'center' ? 1 : 2) + 'px white',
        transition: timing ? '-webkit-text-stroke-width ' + timing : undefined }}>{children}</div>
      {mode !== 'center' && <div style={{ position: 'absolute', inset: pad,
        WebkitTextFillColor: inside ? 'white' : 'black',
        background: inside ? 'black' : undefined, mixBlendMode: inside ? 'multiply' : undefined }}>{children}</div>}
    </div>
  </>;
}
// END EXPORT
