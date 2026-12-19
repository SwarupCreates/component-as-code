import { LayerEffects } from './LayerEffects';
import { backdropClip, hasBackdropSlot, hasEffects, sourceOverflow } from './effectModel';
import type { ReactNode } from 'react';
import { artworkReflection, hasArtworkReflection } from './composition';
import type { ComponentState, LayerBase, LayerProps } from './types';

export function reflectArtwork(states: ComponentState[], layers: LayerBase[], layer: LayerBase, props: LayerProps, children: ReactNode, timing?: string | null) {
  const id = layer.id;
  if (hasEffects(states, id)) children = <LayerEffects
    clip={hasBackdropSlot(states,id) ? backdropClip(layer,props) : undefined}
    overflow={sourceOverflow(states,layers,layer)} effects={props.effects ?? []} timing={timing}>
    {children}
  </LayerEffects>;
  if (!hasArtworkReflection(states, id)) return children;
  return <div style={{ position: 'absolute', inset: 0, transform: artworkReflection(props), transition: 'none' }}
    data-artwork-reflection>{children}</div>;
}
