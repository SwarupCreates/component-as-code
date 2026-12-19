import { resolveLayerProps, type ComponentState, type LayerBase } from './types';

export type DropShadow = {
  type: 'drop-shadow';
  id: string;
  visible: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
};
export type LayerEffect = DropShadow;

export function validEffects(value: unknown): value is LayerEffect[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  return value.every(effect => {
    if (!effect || effect.type !== 'drop-shadow' || typeof effect.id !== 'string' ||
        !effect.id || ids.has(effect.id) || typeof effect.visible !== 'boolean' ||
        typeof effect.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(effect.color)) return false;
    ids.add(effect.id);
    const bounded = (n: number, limit: number) => Number.isFinite(n) && Math.abs(n) <= limit;
    return bounded(effect.x, 512) && bounded(effect.y, 512) && bounded(effect.blur, 128) &&
      effect.blur >= 0 && bounded(effect.spread, 64) && bounded(effect.opacity, 1) && effect.opacity >= 0;
  });
}

export function hasEffects(states: ComponentState[], id: string) {
  return states.some(s => s.layers[id]?.effects?.length);
}

// WebKit clips SourceGraphic to the filter region even when descendants overflow.
// Reserve the largest child extent across variants, in the parent's local units.
export function sourceOverflow(states: ComponentState[], layers: LayerBase[], layer: LayerBase) {
  const index = new Map(layers.map(item => [item.id,item]));
  const visiting = new Set<string>();
  function measure(item: LayerBase, state: number): number {
    if (visiting.has(item.id)) return 0;
    visiting.add(item.id);
    const parent = resolveLayerProps(states,state,item.id);
    let extra = parent.strokeWidth;
    for (const id of item.childrenIds ?? []) {
      const child = index.get(id);
      if (!child?.visible || child.parentId !== item.id) continue;
      const p = resolveLayerProps(states,state,id);
      const shadow = Math.max(0,...(p.effects ?? []).map(e =>
        Math.max(Math.abs(e.x),Math.abs(e.y)) + Math.abs(e.spread) + e.blur*2));
      const margin = measure(child,state) + shadow;
      const width = p.width/2 + margin;
      const height = p.height/2 + margin;
      const angle = p.rotation * Math.PI/180;
      const cos = Math.abs(Math.cos(angle)*p.scale);
      const sin = Math.abs(Math.sin(angle)*p.scale);
      extra = Math.max(extra,
        Math.abs(p.x) + cos*width + sin*height - parent.width/2,
        Math.abs(p.y) + sin*width + cos*height - parent.height/2);
    }
    visiting.delete(item.id);
    return extra;
  }
  return Math.ceil(Math.max(0,...states.map((_,i) => measure(layer,i))));
}
