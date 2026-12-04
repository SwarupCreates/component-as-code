import type { ShapeType } from './types';

export type EditorToolId = 'select' | 'pan' | 'shape' | 'icons' | 'svg' | 'pen' | 'text';

export type ToolDefinition = {
  id: EditorToolId;
  label: string;
  shortcut?: string;
  enabled: boolean;
  batch: number;
  kind: 'mode' | 'flyout' | 'action';
};

export const EDITOR_TOOL_REGISTRY: ToolDefinition[] = [
  { id: 'select', label: 'Select', shortcut: 'V', enabled: true, batch: 2, kind: 'mode' },
  { id: 'pan', label: 'Hand / Pan', shortcut: 'H', enabled: true, batch: 2, kind: 'mode' },
  { id: 'pen', label: 'Pen Tool', shortcut: 'P', enabled: true, batch: 3, kind: 'mode' },
  { id: 'text', label: 'Text Tool', shortcut: 'T', enabled: true, batch: 7, kind: 'mode' },
  { id: 'shape', label: 'Shape tools', enabled: true, batch: 2, kind: 'flyout' },
  { id: 'icons', label: 'Icons', enabled: true, batch: 2, kind: 'action' },
  { id: 'svg', label: 'Import SVG', enabled: true, batch: 2, kind: 'action' },
];

export type QuickShapeToolOption = {
  shapeType: ShapeType;
  label: string;
  shortcut?: string;
};

export const QUICK_SHAPE_OPTIONS: QuickShapeToolOption[] = [
  { shapeType: 'rectangle', label: 'Rectangle', shortcut: 'R' },
  { shapeType: 'ellipse', label: 'Ellipse', shortcut: 'O' },
  { shapeType: 'line-horizontal', label: 'Line', shortcut: 'L' },
  { shapeType: 'rounded-rectangle', label: 'Rounded rect' },
  { shapeType: 'triangle', label: 'Triangle' },
  { shapeType: 'star-5', label: 'Star' },
];

export type EditorCommandId =
  | 'tool.select'
  | 'tool.pan'
  | 'tool.pen'
  | 'tool.text'
  | 'tool.shape.rectangle'
  | 'tool.shape.ellipse'
  | 'tool.shape.line'
  | 'edit.undo'
  | 'edit.redo'
  | 'edit.duplicate'
  | 'edit.copy'
  | 'edit.paste'
  | 'edit.cut'
  | 'edit.group'
  | 'edit.ungroup'
  | 'edit.selectAll'
  | 'edit.delete'
  | 'edit.escape'
  | 'edit.finishPath'
  | 'edit.cancelPath'
  | 'view.fitArtwork'
  | 'view.zoomToSelection'
  | 'view.zoomIn'
  | 'view.zoomOut'
  | 'view.zoomReset'
  | 'nudge.left'
  | 'nudge.right'
  | 'nudge.up'
  | 'nudge.down';

export type ShortcutContext = {
  preview: boolean;
  modalOpen: boolean;
  target: EventTarget | null;
  penActive?: boolean;
};

export function isSliderWidgetTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement && target.type.toLowerCase() === 'range') return true;
  return Boolean(target.closest('[role="slider"], [role="spinbutton"], [role="combobox"]'));
}

export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) {
    const t = (target.type || 'text').toLowerCase();
    return t !== 'range' && t !== 'checkbox' && t !== 'radio' && t !== 'button' && t !== 'submit' && t !== 'color';
  }
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  if (target.closest('[contenteditable="true"]')) return true;
  return false;
}

export function isOpenDropdownInDom(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.querySelector('dialog[open], [role="dialog"], [aria-modal="true"]')) return true;
  if (document.querySelector('[role="listbox"]')) return true;
  return false;
}

export function matchEditorCommand(
  e: KeyboardEvent | React.KeyboardEvent,
  ctx: ShortcutContext,
): { command: EditorCommandId; shift?: boolean } | null {
  if (ctx.preview || ctx.modalOpen || isOpenDropdownInDom()) return null;
  if (isEditableEventTarget(ctx.target)) return null;
  if (
    isSliderWidgetTarget(ctx.target) &&
    (e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'Home' ||
      e.key === 'End')
  ) {
    return null;
  }

  const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
  const lower = e.key.toLowerCase();

  if (!mod && !e.altKey && ctx.penActive && e.key === 'Enter') {
    return { command: 'edit.finishPath' };
  }
  if (!mod && !e.altKey && ctx.penActive && e.key === 'Backspace') {
    return { command: 'edit.cancelPath' };
  }

  if (mod && lower === 'z') {
    return { command: e.shiftKey ? 'edit.redo' : 'edit.undo' };
  }
  if (mod && !e.shiftKey && lower === 'y') {
    return { command: 'edit.redo' };
  }
  if (mod && !e.shiftKey && lower === 'd') return { command: 'edit.duplicate' };
  if (mod && !e.shiftKey && lower === 'c') return { command: 'edit.copy' };
  if (mod && !e.shiftKey && lower === 'v') return { command: 'edit.paste' };
  if (mod && !e.shiftKey && lower === 'x') return { command: 'edit.cut' };
  if (mod && lower === 'g') {
    return { command: e.shiftKey ? 'edit.ungroup' : 'edit.group' };
  }
  if (mod && !e.shiftKey && lower === 'a') return { command: 'edit.selectAll' };

  if (mod && (e.key === '=' || e.key === '+')) return { command: 'view.zoomIn' };
  if (mod && (e.key === '-' || e.key === '_')) return { command: 'view.zoomOut' };
  if (mod && e.key === '0') return { command: 'view.zoomReset' };

  if (!mod && e.shiftKey && !e.altKey && (e.code === 'Digit1' || e.key === '!' || e.key === '1')) {
    return { command: 'view.fitArtwork' };
  }
  if (!mod && e.shiftKey && !e.altKey && (e.code === 'Digit2' || e.key === '@' || e.key === '2')) {
    return { command: 'view.zoomToSelection' };
  }

  if (!mod && !e.shiftKey && !e.altKey) {
    if (lower === 'v') return { command: 'tool.select' };
    if (lower === 'h') return { command: 'tool.pan' };
    if (lower === 'p') return { command: 'tool.pen' };
  if (lower === 't') return { command: 'tool.text' };
    if (lower === 'r') return { command: 'tool.shape.rectangle' };
    if (lower === 'o') return { command: 'tool.shape.ellipse' };
    if (lower === 'l') return { command: 'tool.shape.line' };
  }

  if (!mod && !e.altKey && (e.key === 'Delete' || e.key === 'Backspace')) {
    return { command: 'edit.delete' };
  }
  if (!mod && !e.altKey && e.key === 'Escape') {
    return { command: 'edit.escape' };
  }

  if (!mod && !e.altKey) {
    if (e.key === 'ArrowLeft') return { command: 'nudge.left', shift: e.shiftKey };
    if (e.key === 'ArrowRight') return { command: 'nudge.right', shift: e.shiftKey };
    if (e.key === 'ArrowUp') return { command: 'nudge.up', shift: e.shiftKey };
    if (e.key === 'ArrowDown') return { command: 'nudge.down', shift: e.shiftKey };
  }

  return null;
}

export type { React };
import type React from 'react';
