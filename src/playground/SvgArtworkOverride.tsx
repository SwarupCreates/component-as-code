import type { ComponentProps } from 'react';
import { ArtworkPaintLayers } from './NativePaintLayers';
import type { artworkPaintFrames } from './artworkPaint';
import { renderGraphicNodes } from './renderGraphicNodes';
import type { SvgNode } from './types';

export function SvgArtworkOverride({ nodes, prefix, plan, ...props }:
  Omit<ComponentProps<typeof ArtworkPaintLayers>, 'render' | 'transforms'> & {
    nodes: SvgNode[];
    prefix: string;
    plan: NonNullable<ReturnType<typeof artworkPaintFrames>>['plan'];
  }) {
  if (!plan.targets.size) return <>{renderGraphicNodes(nodes, prefix, { nodeFilter: 'visual-only' })}</>;
  return <ArtworkPaintLayers {...props} transforms={plan.transforms} render={(id, frame, timing) =>
    renderGraphicNodes(nodes, prefix, { nodeFilter: 'visual-only', artwork: { id, frame, timing, targets: plan.targets } })} />;
}
