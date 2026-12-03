import type { ReactNode } from 'react';
import { artworkReflection, hasArtworkReflection } from './composition';
import type { ComponentState, LayerProps } from './types';

export function reflectArtwork(states: ComponentState[], id: string, props: LayerProps, children: ReactNode) {
  if (!hasArtworkReflection(states, id)) return children;
  return <div style={{ position: 'absolute', inset: 0, transform: artworkReflection(props), transition: 'none' }}
    data-artwork-reflection>{children}</div>;
}
