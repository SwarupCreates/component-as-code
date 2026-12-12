import type { SupportedTechStackId } from '../components/TechStackLogo';
import type { ComponentProject, MotionEngine } from './types';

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

export function resolveMotionEngine(value: unknown): MotionEngine {
  return SUPPORTED_MOTION_ENGINES.find(engine => engine.id === value)?.id ?? 'framer-motion';
}

export type CapabilitySupport = 'verified' | 'unverified' | 'fallback' | 'unsupported';
type EngineFeature = 'spring' | 'bezier' | 'states' | 'layerTiming' | 'stagger' | 'vectorMorph' |
  'strokeReveal' | 'typography' | 'variableAxes' | 'richTextStates' | 'textAnimation' | 'interactions';
type EngineSupport = { preview: CapabilitySupport; export: CapabilitySupport };

export function engineCapabilities(engine: MotionEngine): Record<EngineFeature, EngineSupport> {
  const verified = { preview: 'verified', export: 'verified' } as const;
  const typographyMotion = { preview: engine === 'framer-motion' ? 'verified' : 'unverified', export: 'unsupported' } as const;
  const fallback = { preview: 'fallback', export: 'fallback' } as const;
  return {
    spring: engine === 'css' ? fallback : verified, bezier: verified, states: verified, layerTiming: verified, stagger: verified,
    vectorMorph: engine === 'css' ? fallback : verified, strokeReveal: verified, typography: verified,
    variableAxes: typographyMotion, richTextStates: typographyMotion, textAnimation: verified, interactions: verified,
  };
}

export const DRIVER_DEPENDENCIES: Record<MotionEngine, Readonly<Record<string, string>>> = {
  'framer-motion': { motion: '^12.43.0' },
  animejs: { animejs: '^4.5.0' },
  css: {},
};

export function engineDiagnostics(project: ComponentProject, engine: MotionEngine, surface: 'preview' | 'export') {
  const capabilities = engineCapabilities(engine);
  const messages: string[] = [];
  if (capabilities.vectorMorph[surface] === 'fallback' && project.states.some(state =>
    Object.values(state.layers).some(layer => layer?.pathGeometry))) {
    messages.push('CSS switches path geometry between states. Framer Motion and Anime.js morph compatible paths.');
  }
  if (project.states.some(state => !state.isBase && Object.values(state.layers).some(layer =>
    layer && (layer.textTypography || layer.textFont !== undefined || layer.textAxes || layer.textRuns?.length)))) {
    if (capabilities.richTextStates[surface] === 'unsupported') {
      messages.push('State typography is available in Playground Preview. This export uses the shared text styles.');
    } else if (capabilities.richTextStates[surface] === 'unverified') {
      messages.push('Animated state typography has focused verification in Framer Motion Preview.');
    }
  }
  return messages;
}
