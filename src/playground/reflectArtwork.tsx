import { LayerEffects } from './LayerEffects';
import { backdropExtent, backdropClip, hasBackdropSlot, hasEffects, sourceOverflow } from './effectModel';
import type { ReactNode } from 'react';
import { artworkReflection, hasArtworkReflection } from './composition';
import type { ComponentState, LayerBase, LayerProps } from './types';

// A glass layer filters only the siblings already painted in its stacking context.
export function paintSiblings(states: ComponentState[], layers: LayerBase[], siblings: LayerBase[], render: (layer: LayerBase)=>ReactNode) {
  let art: ReactNode[] = [];
  for (const layer of siblings) {
    if (layer.kind==='shape' && hasBackdropSlot(states,layer.id)) {
      const pad=backdropExtent(states,layers,siblings);
      art=[<div key={'backdrop-'+layer.id} data-backdrop-source="" style={{position:'absolute',left:'50%',top:'50%',
        margin:-pad,width:2*pad,height:2*pad,pointerEvents:'none'}}>
        <div style={{position:'absolute',inset:pad,pointerEvents:'auto'}}>{art}</div>
      </div>];
    }
    art.push(render(layer));
  }
  return art;
}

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
