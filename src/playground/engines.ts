import type { SupportedTechStackId } from '../components/TechStackLogo';
import type { MotionEngine } from './types';

export type FutureMotionEngineId = 'gsap' | 'lottie' | 'threejs';
export type AnyMotionEngineId = MotionEngine | FutureMotionEngineId;

export type MotionEngineCapabilities = {
  springs: boolean;
  cubicBezier: boolean;
  keyframesAndTimelines: boolean;
  pathMorphing: boolean;
  zeroRuntimeBundle: boolean;
};

export type MotionEngineDefinition = {
  id: AnyMotionEngineId;
  label: string;
  description: string;
  techLogoId: SupportedTechStackId | null;
  supported: boolean;
  capabilities: MotionEngineCapabilities;
};

export const ENGINE_REGISTRY: readonly MotionEngineDefinition[] = [
  {
    id: 'framer-motion',
    label: 'Framer Motion',
    description: 'Spring physics, variants & smooth state transitions',
    techLogoId: 'framer-motion',
    supported: true,
    capabilities: {
      springs: true,
      cubicBezier: true,
      keyframesAndTimelines: true,
      pathMorphing: true,
      zeroRuntimeBundle: false,
    },
  },
  {
    id: 'animejs',
    label: 'Anime.js',
    description: 'Imperative springs, cubic Bézier & DOM timelines',
    techLogoId: 'animejs',
    supported: true,
    capabilities: {
      springs: true,
      cubicBezier: true,
      keyframesAndTimelines: true,
      pathMorphing: true,
      zeroRuntimeBundle: false,
    },
  },
  {
    id: 'css',
    label: 'CSS',
    description: 'Zero-runtime transitions & sampled spring linear() curves',
    techLogoId: 'css',
    supported: true,
    capabilities: {
      springs: true,
      cubicBezier: true,
      keyframesAndTimelines: false,
      pathMorphing: false,
      zeroRuntimeBundle: true,
    },
  },
  {
    id: 'gsap',
    label: 'GSAP',
    description: 'Timeline choreography (planned future engine)',
    techLogoId: null,
    supported: false,
    capabilities: {
      springs: false,
      cubicBezier: true,
      keyframesAndTimelines: true,
      pathMorphing: true,
      zeroRuntimeBundle: false,
    },
  },
  {
    id: 'lottie',
    label: 'Lottie',
    description: 'Vector playback runtime (planned future engine)',
    techLogoId: null,
    supported: false,
    capabilities: {
      springs: false,
      cubicBezier: false,
      keyframesAndTimelines: true,
      pathMorphing: false,
      zeroRuntimeBundle: false,
    },
  },
  {
    id: 'threejs',
    label: 'Three.js',
    description: 'WebGL 3D scenes (planned future engine)',
    techLogoId: null,
    supported: false,
    capabilities: {
      springs: true,
      cubicBezier: true,
      keyframesAndTimelines: true,
      pathMorphing: false,
      zeroRuntimeBundle: false,
    },
  },
] as const;

export const SUPPORTED_MOTION_ENGINES: readonly (MotionEngineDefinition & {
  id: MotionEngine;
  techLogoId: SupportedTechStackId;
  supported: true;
})[] = ENGINE_REGISTRY.filter(
  (
    entry,
  ): entry is MotionEngineDefinition & {
    id: MotionEngine;
    techLogoId: SupportedTechStackId;
    supported: true;
  } => entry.supported && entry.techLogoId !== null,
);

export function getMotionEngineMeta(id: MotionEngine) {
  return (
    SUPPORTED_MOTION_ENGINES.find(engine => engine.id === id) ??
    SUPPORTED_MOTION_ENGINES[0]
  );
}
