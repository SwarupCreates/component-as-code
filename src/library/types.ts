import type { ComponentType } from 'react';
import type { ComponentProject, MotionEngine } from '../playground/types';
import type { ArtworkBounds } from './AdaptivePreviewArt';

export type LibraryOrigin = 'handcrafted' | 'playground';
export type LibraryCategory = 'All components' | 'Cards' | 'Toggles' | 'Buttons' | 'Loaders';
export type LibraryEditabilityLevel = 'full' | 'partial';

export type LibraryEditability = {
  level: LibraryEditabilityLevel;
  summary: string;
  showSummaryInLibrary?: boolean;
  limitations?: readonly string[];
};

export type LibraryPreviewConfig = {
  /** Neutral or authored stage backdrop, isolated from CAC Personalize chrome. */
  backdrop?: string;
  interactiveHint?: string;
  handcraftedBounds?: ArtworkBounds;
};

export type LibraryComponentEntry = {
  id: string;
  name: string;
  description: string;
  category: Exclude<LibraryCategory, 'All components'>;
  kind: string;
  version: string;
  origin: LibraryOrigin;
  framework: 'react';
  defaultEngine: MotionEngine;
  supportedEngines: MotionEngine[];
  tags: string[];
  states: string[];
  author: string;
  license: string;
  editability: LibraryEditability;
  preview?: LibraryPreviewConfig;
  /** Produces an isolated editable CAC project template for opening in Playground. */
  createProject: (engine?: MotionEngine) => ComponentProject;
  /** Optional handcrafted reference TSX preview component & source metadata. */
  handcrafted?: {
    exportName: string;
    exportStyle: 'named' | 'default';
    loadComponent: () => Promise<{ default: ComponentType }>;
    loadSource: () => Promise<string>;
  };
};

/**
 * Future-extensible registry provider interface so the static local catalog can migrate cleanly
 * to a remote GitHub/API-backed manifest without rewriting the Library UI.
 */
export interface LibraryRegistryProvider {
  readonly sourceLabel: string;
  listComponents: () => Promise<LibraryComponentEntry[]>;
  getComponentById: (id: string) => Promise<LibraryComponentEntry | undefined>;
  createEditableProject: (entry: LibraryComponentEntry, engine?: MotionEngine) => ComponentProject;
}
