import { getGroupChildren, getRootLayers } from './hierarchy';
import { estimateSpringDurationMs, isSpringEasing, resolveSpringConfig } from './motionMath';
import type { LayerBase, TimingOverride, TransitionConfig } from './types';

export type ResolvedTiming = { config: TransitionConfig; delayMs: number };
export type ResolvedLayerTiming = { motion: ResolvedTiming; opacity: ResolvedTiming };

export function resolveTimingOverride(base: TransitionConfig, override?: TimingOverride): TransitionConfig {
  // A different easing starts with its own parameters. Duration and delay remain independently inheritable.
  const changesEasing = override?.easing !== undefined && override.easing !== base.easing;
  const config: TransitionConfig = {
    animation: base.animation,
    direction: base.direction,
    easing: override?.easing ?? base.easing,
    bezier: override?.bezier ?? (changesEasing ? undefined : base.bezier),
    spring: override?.spring ?? (changesEasing ? undefined : base.spring),
    durationMs: milliseconds(override?.durationMs ?? base.durationMs),
  };
  if (override?.durationMs === undefined && (changesEasing || override?.spring) && isSpringEasing(config.easing)) {
    config.durationMs = estimateSpringDurationMs(resolveSpringConfig(config));
  }
  return config;
}

function milliseconds(value?: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function resolveLayerTimings(
  layers: LayerBase[],
  config: TransitionConfig,
  direction: 1 | -1,
  transitionDelay = 0,
): Map<string, ResolvedLayerTiming> {
  const result = new Map<string, ResolvedLayerTiming>();
  if (!config.layerTiming || config.animation !== 'smart-animate') return result;
  const overrides = config.layerTiming;
  const visited = new Set<string>();

  function visit(layer: LayerBase, inheritedStagger: number) {
    if (visited.has(layer.id)) return;
    visited.add(layer.id);
    const override = Object.hasOwn(overrides, layer.id) ? overrides[layer.id] : undefined;
    if (override || inheritedStagger > 0) {
      const motion = resolveTimingOverride(config, override);
      const delay = milliseconds(override?.delayMs);
      result.set(layer.id, {
        motion: { config: motion, delayMs: transitionDelay + inheritedStagger + delay },
        opacity: {
          config: resolveTimingOverride(motion, override?.opacity),
          delayMs: transitionDelay + inheritedStagger + milliseconds(override?.opacity?.delayMs ?? delay),
        },
      });
    }

    if (layer.kind !== 'group') return;
    const children = getGroupChildren(layers, layer.id).filter(child => child.visible);
    const stagger = override?.stagger;
    const reverse = (stagger?.order === 'reverse') !== (direction === -1);
    children.forEach((child, index) => {
      const slot = reverse ? children.length - index - 1 : index;
      visit(child, inheritedStagger + slot * milliseconds(stagger?.intervalMs));
    });
  }

  for (const root of getRootLayers(layers)) if (root.visible) visit(root, 0);
  return result;
}
