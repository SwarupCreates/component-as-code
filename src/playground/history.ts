import { pruneSelection } from './selection';
import type { ComponentProject, Selection } from './types';

export type HistorySnapshot = {
  project: ComponentProject;
  selection: Selection;
  label: string;
};

export type HistoryStack = {
  past: HistorySnapshot[];
  future: HistorySnapshot[];
};

const MAX_HISTORY_ENTRIES = 100;

export function createEmptyHistory(): HistoryStack {
  return { past: [], future: [] };
}

export function cloneHistoryProject(project: ComponentProject): ComponentProject {
  return JSON.parse(JSON.stringify(project)) as ComponentProject;
}

export function pushHistoryEntry(
  stack: HistoryStack,
  beforeProject: ComponentProject,
  beforeSelection: Selection,
  label: string,
): HistoryStack {
  const entry: HistorySnapshot = {
    project: cloneHistoryProject(beforeProject),
    selection:
      beforeSelection.type === 'layers'
        ? { ...beforeSelection, ids: [...beforeSelection.ids] }
        : beforeSelection,
    label,
  };
  const past =
    stack.past.length >= MAX_HISTORY_ENTRIES
      ? [...stack.past.slice(stack.past.length - MAX_HISTORY_ENTRIES + 1), entry]
      : [...stack.past, entry];
  return { past, future: [] };
}

export function undoHistoryStep(
  stack: HistoryStack,
  currentProject: ComponentProject,
  currentSelection: Selection,
): {
  stack: HistoryStack;
  project: ComponentProject;
  selection: Selection;
  label: string;
} | null {
  if (stack.past.length === 0) return null;
  const previous = stack.past[stack.past.length - 1];
  const nextPast = stack.past.slice(0, -1);
  const currentEntry: HistorySnapshot = {
    project: cloneHistoryProject(currentProject),
    selection:
      currentSelection.type === 'layers'
        ? { ...currentSelection, ids: [...currentSelection.ids] }
        : currentSelection,
    label: previous.label,
  };
  const restoredProject = cloneHistoryProject(previous.project);
  return {
    stack: {
      past: nextPast,
      future: [currentEntry, ...stack.future].slice(0, MAX_HISTORY_ENTRIES),
    },
    project: restoredProject,
    selection: pruneSelection(previous.selection, restoredProject.layers),
    label: previous.label,
  };
}

export function redoHistoryStep(
  stack: HistoryStack,
  currentProject: ComponentProject,
  currentSelection: Selection,
): {
  stack: HistoryStack;
  project: ComponentProject;
  selection: Selection;
  label: string;
} | null {
  if (stack.future.length === 0) return null;
  const next = stack.future[0];
  const nextFuture = stack.future.slice(1);
  const currentEntry: HistorySnapshot = {
    project: cloneHistoryProject(currentProject),
    selection:
      currentSelection.type === 'layers'
        ? { ...currentSelection, ids: [...currentSelection.ids] }
        : currentSelection,
    label: next.label,
  };
  const restoredProject = cloneHistoryProject(next.project);
  return {
    stack: {
      past: [...stack.past, currentEntry].slice(-MAX_HISTORY_ENTRIES),
      future: nextFuture,
    },
    project: restoredProject,
    selection: pruneSelection(next.selection, restoredProject.layers),
    label: next.label,
  };
}
