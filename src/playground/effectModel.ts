import { buildLayerVectorGeometry } from './shapes';
import { resolveLayerFillPaint, type LayerProps, resolveLayerProps, type ComponentState, type LayerBase } from './types';

export const effectNames = {
  'drop-shadow': 'Drop shadow', 'inner-shadow': 'Inner shadow',
  'layer-blur': 'Layer blur', 'background-blur': 'Background blur',
};

// A slot keeps inactive parameters so switching back restores authored values.
export type LayerEffect = {
  type: keyof typeof effectNames;
  id: string;
  visible: boolean;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
};
export function backdropClip(layer: LayerBase, props: LayerProps) {
  if (layer.kind !== 'shape' || resolveLayerFillPaint(props).kind === 'none') return '';
  const geometry = buildLayerVectorGeometry(layer,props);
  if (geometry.isOpen) return '';
  return {d:geometry.d, evenOdd:geometry.fillRule==='evenodd', width:props.width, height:props.height,
    flipX:!!props.flipX, flipY:!!props.flipY};
}

// Bound a backdrop to its local sibling scene, including transformed child effects.
export function backdropExtent(states: ComponentState[], layers: LayerBase[], siblings: LayerBase[]) {
  let extent = 1;
  for (const layer of siblings) {
    const overflow = sourceOverflow(states,layers,layer);
    states.forEach((_,i)=>{
      const p = resolveLayerProps(states,i,layer.id);
      const extra = (p.effects??[]).reduce((n,e)=>e.type==='layer-blur' ? n+2*e.blur :
        e.type==='drop-shadow' ? Math.max(n,Math.max(Math.abs(e.x),Math.abs(e.y))+Math.abs(e.spread)+2*e.blur) : n,0);
      const margin = overflow+extra;
      extent = Math.max(extent,Math.max(Math.abs(p.x),Math.abs(p.y)) +
        Math.abs(p.scale)*Math.hypot(p.width/2+margin,p.height/2+margin));
    });
  }
  return Math.ceil(extent)+4;
}

export function hasBackdropSlot(states: ComponentState[], id: string) {
  return states.some(s=>s.layers[id]?.effects?.some(e=>e.type==='background-blur'));
}

export function needsBackdrop(states: ComponentState[]) {
  return states.some(s=>Object.values(s.layers).some(p=>p?.effects?.some(e=>e.type==='background-blur')));
}

export const backdropHelp = 'Background blur samples earlier siblings in the same group. Use a closed native shape with a fill. Large filter surfaces depend on browser limits.';

export function validEffects(value: unknown): value is LayerEffect[] {
  if (!Array.isArray(value)) return false;
  const ids = new Set<string>();
  return value.every(effect => {
    if (!effect || typeof effect.type !== 'string' || !Object.prototype.hasOwnProperty.call(effectNames,effect.type) || typeof effect.id !== 'string' ||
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
    let extra = parent.strokeWidth * (parent.strokeAlignment === 'outer' && parent.strokeLinejoin === 'miter' ? 4 : 1);
    for (const id of item.childrenIds ?? []) {
      const child = index.get(id);
      if (!child?.visible || child.parentId !== item.id) continue;
      const p = resolveLayerProps(states,state,id);
      const shadow = (p.effects ?? []).reduce((pad,e) => e.type === 'layer-blur' ? pad + e.blur*2 :
        e.type === 'drop-shadow' ? Math.max(pad, Math.max(Math.abs(e.x),Math.abs(e.y)) + Math.abs(e.spread) + e.blur*2) : pad,0);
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
