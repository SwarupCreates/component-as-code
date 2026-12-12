import { createTiltCardFixture } from '../playground/defaults';
import { SUPPORTED_MOTION_ENGINES } from '../playground/engines';
import type { ComponentProject, MotionEngine } from '../playground/types';
import { CLOUD_STACK_LIMITATIONS, createCloudStackProject } from './templates/cloudStackTemplate';
import {
  PULL_CORD_LANTERN_LIMITATIONS,
  createPullCordLanternProject,
} from './templates/lanternTemplate';
import type {
  LibraryCategory,
  LibraryComponentEntry,
  LibraryOrigin,
  LibraryRegistryProvider,
} from './types';

export const LIBRARY_CATEGORIES: readonly LibraryCategory[] = [
  'All components',
  'Cards',
  'Toggles',
  'Buttons',
  'Loaders',
];

export const ENGINE_LABELS: Record<MotionEngine, string> = Object.fromEntries(
  SUPPORTED_MOTION_ENGINES.map(engine => [engine.id, engine.label]),
) as Record<MotionEngine, string>;

const tiltCardEntry: LibraryComponentEntry = {
  id: 'tilt-card',
  name: 'Tilt Card',
  description:
    'Interactive multi-state card with shared root rotation and independent child fill overrides. Hover to tilt, click to toggle green selection.',
  category: 'Cards',
  kind: 'Card',
  version: '1.0.0',
  origin: 'playground',
  framework: 'react',
  defaultEngine: 'framer-motion',
  supportedEngines: ['framer-motion', 'animejs', 'css'],
  tags: ['card', 'hover', 'selected', 'spring', 'rotation', 'playground'],
  states: ['Default', 'Hover', 'Selected'],
  author: 'Component as Code',
  license: 'MIT',
  editability: {
    level: 'full',
    summary: 'Full editable Playground project across Framer Motion, Anime.js, and CSS.',
  },
  preview: {
    backdrop: '#eeede7',
    interactiveHint: 'Hover to tilt · Click to toggle Selected state',
  },
  createProject(engine = 'framer-motion'): ComponentProject {
    const base = createTiltCardFixture();
    return {
      ...base,
      fileName: 'TiltCard',
      motionEngine: engine,
    };
  },
};

const cloudStackEntry: LibraryComponentEntry = {
  id: 'cloud-stack',
  name: 'Cloud Stack',
  description:
    'Three-card cloud provider selector (Google Cloud, AWS, Azure) that fans apart with crisp spring physics and brand vector fills.',
  category: 'Cards',
  kind: 'Card stack',
  version: '1.0.0',
  origin: 'handcrafted',
  framework: 'react',
  defaultEngine: 'framer-motion',
  supportedEngines: ['framer-motion', 'animejs', 'css'],
  tags: ['cards', 'stack', 'cloud', 'gcp', 'aws', 'azure', 'spring', 'svg', 'gradients'],
  states: ['Collapsed', 'Expanded'],
  author: 'Component as Code',
  license: 'MIT',
  editability: {
    level: 'partial',
    summary:
      'Opens an editable Playground project with nested provider groups, original SVG artwork, individual card delays and an outline-to-color crossfade.',
    showSummaryInLibrary: false,
    limitations: CLOUD_STACK_LIMITATIONS,
  },
  preview: {
    backdrop: '#131317',
    interactiveHint: 'Hover, focus, or click to fan cards (Escape collapses)',
    // Union of the collapsed and expanded SVG artwork at its authored viewBox scale.
    handcraftedBounds: { x: 1, y: 0, width: 234, height: 124 },
  },
  createProject(engine = 'framer-motion'): ComponentProject {
    return createCloudStackProject(engine);
  },
  handcrafted: {
    exportName: 'CloudStack',
    exportStyle: 'default',
    loadComponent: () => import('./fixtures/CloudStack'),
    loadSource: async () => (await import('./fixtures/CloudStack.tsx?raw')).default,
  },
};

const pullCordLanternEntry: LibraryComponentEntry = {
  id: 'pull-cord-lantern',
  name: 'Pull-Cord Lantern',
  description:
    'Pull to toggle the light and dark appearance with a spring-return cord, preserved SVG glow, and optional click sound. Hover does not toggle.',
  category: 'Toggles',
  kind: 'Theme switch',
  version: '1.0.0',
  origin: 'handcrafted',
  framework: 'react',
  defaultEngine: 'framer-motion',
  supportedEngines: ['framer-motion', 'animejs', 'css'],
  tags: ['lantern', 'toggle', 'theme', 'light', 'dark', 'spring', 'svg', 'gradient', 'glow', 'audio'],
  states: ['Off', 'Lit', 'Pulling (Off)', 'Pulling (Lit)'],
  author: 'Component as Code',
  license: 'MIT',
  editability: {
    level: 'partial',
    summary:
      'Editable SVG vectors and spring-powered Prototype states; blur filters stay preserved, while audio and host callbacks are reference-only.',
    limitations: PULL_CORD_LANTERN_LIMITATIONS,
  },
  preview: {
    backdrop: '#f4f3ef',
    interactiveHint: 'Pull to toggle · Hover alone does not change the theme',
  },
  createProject(engine = 'framer-motion'): ComponentProject {
    return createPullCordLanternProject(engine);
  },
  handcrafted: {
    exportName: 'LanternToggle',
    exportStyle: 'named',
    loadComponent: () => import('./fixtures/LanternLibraryPreview'),
    loadSource: async () => (await import('./fixtures/LanternToggle.tsx?raw')).default,
  },
};

export const LOCAL_LIBRARY_COMPONENTS: readonly LibraryComponentEntry[] = [
  cloudStackEntry,
  tiltCardEntry,
  pullCordLanternEntry,
];

export function filterLibraryComponents(
  entries: readonly LibraryComponentEntry[],
  filters: {
    category?: LibraryCategory;
    query?: string;
    origin?: LibraryOrigin | 'all';
  },
): LibraryComponentEntry[] {
  const category = filters.category ?? 'All components';
  const origin = filters.origin ?? 'all';
  const term = (filters.query ?? '').trim().toLowerCase();

  return entries.filter(item => {
    if (category !== 'All components' && item.category !== category) return false;
    if (origin !== 'all' && item.origin !== origin) return false;
    if (!term) return true;
    const haystack = [
      item.name,
      item.description,
      item.category,
      item.kind,
      item.origin,
      item.framework,
      ...item.tags,
      ...item.supportedEngines.map(e => ENGINE_LABELS[e] ?? e),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(term);
  });
}

export function createEditableProjectFromEntry(
  entry: LibraryComponentEntry,
  engine?: MotionEngine,
): ComponentProject {
  return structuredClone(entry.createProject(engine ?? entry.defaultEngine));
}

export function createLocalLibraryRegistry(
  entries: readonly LibraryComponentEntry[] = LOCAL_LIBRARY_COMPONENTS,
): LibraryRegistryProvider {
  const snapshot = [...entries];
  return {
    sourceLabel: 'Local curated registry',
    async listComponents() {
      return [...snapshot];
    },
    async getComponentById(id: string) {
      return snapshot.find(item => item.id === id);
    },
    createEditableProject(entry, engine) {
      return createEditableProjectFromEntry(entry, engine);
    },
  };
}

export const localLibraryRegistry = createLocalLibraryRegistry(LOCAL_LIBRARY_COMPONENTS);
