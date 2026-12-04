import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, m } from 'motion/react';
import { selectionSpring, useLayoutMotion } from '../motion';
import {
  EDITOR_TOOL_REGISTRY,
  QUICK_SHAPE_OPTIONS,
  type EditorToolId,
} from './commands';
import { Icon } from '../components/Icon';
import { buildShapePreviewSvg, getShapeDefinition } from './shapes';
import type { ShapeType } from './types';

const TOOL_ICON_SIZE = 20;
const PRIMARY_TOOL_ICON_SIZE = 24;

type EditorToolbarProps = {
  activeTool: EditorToolId;
  activeShapeTool: ShapeType;
  canUndo: boolean;
  canRedo: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  onSelectTool: (tool: EditorToolId) => void;
  onSelectQuickShape: (shapeType: ShapeType) => void;
  onOpenAllShapes: () => void;
  onOpenIcons: () => void;
  onOpenSvg: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onGroup: () => void;
  onUngroup: () => void;
};

export function EditorToolbar({
  activeTool,
  activeShapeTool,
  canUndo,
  canRedo,
  canGroup,
  canUngroup,
  onSelectTool,
  onSelectQuickShape,
  onOpenAllShapes,
  onOpenIcons,
  onOpenSvg,
  onUndo,
  onRedo,
  onGroup,
  onUngroup,
}: EditorToolbarProps) {
  const [shapeMenuOpen, setShapeMenuOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const groupId = useId();
  const allowMotion = useLayoutMotion();
  const enabledTools = EDITOR_TOOL_REGISTRY.filter(t => t.enabled);

  useEffect(() => {
    setShapeMenuOpen(false);
  }, [activeTool, activeShapeTool]);

  useEffect(() => {
    if (!shapeMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!toolbarRef.current?.contains(e.target as Node)) {
        setShapeMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShapeMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [shapeMenuOpen]);

  const shapeToolMeta = enabledTools.find(t => t.id === 'shape');
  const activeShapePreview = buildShapePreviewSvg(getShapeDefinition(activeShapeTool));

  return (
    <div ref={toolbarRef} className="editor-floating-toolbar-anchor">
      <AnimatePresence initial={false}>
        {shapeMenuOpen && (
          <m.div
            role="menu"
            aria-label="Shape tools menu"
            className="editor-shape-flyout"
            initial={allowMotion ? { opacity: 0, y: 8, scale: 0.96 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={allowMotion ? { opacity: 0, y: 6, scale: 0.96 } : { opacity: 0 }}
            transition={allowMotion ? selectionSpring : { duration: 0 }}
          >
            {QUICK_SHAPE_OPTIONS.map(opt => {
              const preview = buildShapePreviewSvg(getShapeDefinition(opt.shapeType));
              const isCurrent = activeTool === 'shape' && activeShapeTool === opt.shapeType;
              return (
                <button
                  key={opt.shapeType}
                  type="button"
                  role="menuitem"
                  className={'editor-flyout-item' + (isCurrent ? ' is-active' : '')}
                  onClick={() => {
                    setShapeMenuOpen(false);
                    onSelectQuickShape(opt.shapeType);
                  }}
                >
                  <svg viewBox={preview.viewBox} width={15} height={15} aria-hidden="true">
                    <path
                      d={preview.d}
                      fill={preview.isOpen ? 'none' : 'currentColor'}
                      fillOpacity={preview.isOpen ? undefined : 0.16}
                      stroke="currentColor"
                      strokeWidth={preview.isOpen ? 3.5 : 2.6}
                      fillRule={preview.fillRule}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span className="editor-flyout-label">{opt.label}</span>
                  {opt.shortcut && <kbd className="editor-flyout-kbd">{opt.shortcut}</kbd>}
                </button>
              );
            })}
            <div className="editor-flyout-divider" />
            <button
              type="button"
              role="menuitem"
              className="editor-flyout-item is-browse"
              onClick={() => {
                setShapeMenuOpen(false);
                onOpenAllShapes();
              }}
            >
              <Icon name="square" size={14} />
              <span className="editor-flyout-label">All 27 shapes…</span>
            </button>
          </m.div>
        )}
      </AnimatePresence>

      <LayoutGroup id={`toolbar-${groupId}`}>
        <div
          className="editor-floating-toolbar"
          role="toolbar"
          aria-label="Editor tools"
        >
          {enabledTools.map(tool => {
            if (tool.id === 'select' || tool.id === 'pan' || tool.id === 'pen' || tool.id === 'text') {
              const isActive = activeTool === tool.id;
              const titleText = tool.shortcut ? `${tool.label} (${tool.shortcut})` : tool.label;
              return (
                <button
                  key={tool.id}
                  type="button"
                  className={'editor-tool-btn' + (isActive ? ' is-active' : '')}
                  aria-label={tool.id === 'select' ? 'Select tool (V)' : tool.id === 'pan' ? 'Pan tool (H)' : titleText}
                  aria-pressed={isActive}
                  title={titleText}
                  data-tool-id={tool.id}
                  onClick={() => {
                    setShapeMenuOpen(false);
                    onSelectTool(tool.id);
                  }}
                >
                  {isActive && (
                    <m.span
                      layoutId="toolbar-active-pill"
                      className="editor-tool-active-pill"
                      aria-hidden="true"
                      transition={allowMotion ? selectionSpring : { duration: 0 }}
                    />
                  )}
                  <span className="editor-tool-content">
                    {tool.id === 'text' ? <span className="native-text-tool-symbol" aria-hidden="true">T</span>
                      : <Icon name={tool.id === 'select' ? 'pointer' : tool.id === 'pan' ? 'hand' : 'pen'} size={PRIMARY_TOOL_ICON_SIZE} />}
                  </span>
                </button>
              );
            }

            if (tool.id === 'shape') {
              const isActive = activeTool === 'shape';
              return (
                <div key="shape" className="editor-tool-split">
                  <button
                    type="button"
                    className={'editor-tool-btn' + (isActive ? ' is-active' : '')}
                    aria-label="Add shape"
                    aria-pressed={isActive}
                    aria-expanded={shapeMenuOpen}
                    title={shapeToolMeta ? `${shapeToolMeta.label} (R / O / L)` : 'Shape tools'}
                    data-tool-id="shape"
                    onClick={() => setShapeMenuOpen(open => !open)}
                  >
                    {isActive && (
                      <m.span
                        layoutId="toolbar-active-pill"
                        className="editor-tool-active-pill"
                        aria-hidden="true"
                        transition={allowMotion ? selectionSpring : { duration: 0 }}
                      />
                    )}
                    <span className="editor-tool-content">
                      {isActive ? (
                        <svg viewBox={activeShapePreview.viewBox} width={TOOL_ICON_SIZE} height={TOOL_ICON_SIZE} aria-hidden="true">
                          <path
                            d={activeShapePreview.d}
                            fill={activeShapePreview.isOpen ? 'none' : 'currentColor'}
                            fillOpacity={activeShapePreview.isOpen ? undefined : 0.2}
                            stroke="currentColor"
                            strokeWidth={activeShapePreview.isOpen ? 3.5 : 2.6}
                            fillRule={activeShapePreview.fillRule}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : (
                        <Icon name="square" size={TOOL_ICON_SIZE} />
                      )}
                      <span className="editor-tool-label">Shape</span>
                      <Icon
                        name="chevronDown"
                        size={13}
                        className={'editor-tool-chevron' + (shapeMenuOpen ? ' is-open' : '')}
                      />
                    </span>
                  </button>
                </div>
              );
            }

            if (tool.id === 'icons') {
              return (
                <button
                  key="icons"
                  type="button"
                  className="editor-tool-btn"
                  aria-label="Icons"
                  title="Browse Google Material Symbols"
                  data-tool-id="icons"
                  onClick={() => {
                    setShapeMenuOpen(false);
                    onOpenIcons();
                  }}
                >
                  <span className="editor-tool-content">
                    <Icon name="interests" size={TOOL_ICON_SIZE} />
                    <span className="editor-tool-label">Icons</span>
                  </span>
                </button>
              );
            }

            return (
              <button
                key="svg"
                type="button"
                className="editor-tool-btn"
                aria-label="Import SVG"
                title="Import SVG markup"
                data-tool-id="svg"
                onClick={() => {
                  setShapeMenuOpen(false);
                  onOpenSvg();
                }}
              >
                <span className="editor-tool-content">
                  <Icon name="upload" size={TOOL_ICON_SIZE} />
                  <span className="editor-tool-label">SVG</span>
                </span>
              </button>
            );
          })}

          <span className="editor-toolbar-sep" aria-hidden="true" />

          {(canGroup || canUngroup) && (
            <>
              {canGroup && (
                <button
                  type="button"
                  className="editor-tool-btn"
                  aria-label="Group selection (Ctrl+G)"
                  title="Group selection (Ctrl+G)"
                  onClick={onGroup}
                >
                  <span className="editor-tool-content">
                    <Icon name="group" size={PRIMARY_TOOL_ICON_SIZE} />
                  </span>
                </button>
              )}
              {canUngroup && (
                <button
                  type="button"
                  className="editor-tool-btn"
                  aria-label="Ungroup (Ctrl+Shift+G)"
                  title="Ungroup (Ctrl+Shift+G)"
                  onClick={onUngroup}
                >
                  <span className="editor-tool-content">
                    <Icon name="ungroup" size={PRIMARY_TOOL_ICON_SIZE} />
                  </span>
                </button>
              )}
              <span className="editor-toolbar-sep" aria-hidden="true" />
            </>
          )}

          <button
            type="button"
            className="editor-tool-btn"
            disabled={!canUndo}
            aria-label="Undo (Ctrl+Z)"
            title="Undo (Ctrl+Z)"
            onClick={onUndo}
          >
            <span className="editor-tool-content">
              <Icon name="undo" size={TOOL_ICON_SIZE} />
            </span>
          </button>
          <button
            type="button"
            className="editor-tool-btn"
            disabled={!canRedo}
            aria-label="Redo (Ctrl+Shift+Z)"
            title="Redo (Ctrl+Shift+Z)"
            onClick={onRedo}
          >
            <span className="editor-tool-content">
              <Icon name="redo" size={TOOL_ICON_SIZE} />
            </span>
          </button>
        </div>
      </LayoutGroup>
    </div>
  );
}
