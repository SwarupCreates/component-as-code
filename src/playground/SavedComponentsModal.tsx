import React, { useEffect, useRef } from 'react';
import { ComponentComposition } from './CanvasStage';
import { Icon } from '../components/Icon';
import type { SavedComponentEntry } from './storage';

function formatSavedTime(ts: number): string {
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.round(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString();
}

export function SavedComponentsModal({
  open,
  activeId,
  entries,
  onSelectEntry,
  onNewComponent,
  onDuplicateEntry,
  onDeleteEntry,
  onClose,
}: {
  open: boolean;
  activeId: string;
  entries: SavedComponentEntry[];
  onSelectEntry: (entry: SavedComponentEntry) => void;
  onNewComponent: () => void;
  onDuplicateEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="icons-modal saved-modal"
      aria-labelledby="saved-modal-title"
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      onClick={e => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="icons-modal-inner">
        <div className="icons-modal-head">
          <div>
            <h2 id="saved-modal-title">Saved Components</h2>
            <p className="icons-modal-subtitle">
              Progress and exported components saved locally in your browser.
            </p>
          </div>
          <div className="saved-head-actions">
            <button
              type="button"
              className="export-primary-btn"
              onClick={() => {
                onNewComponent();
                onClose();
              }}
            >
              <Icon name="add" size={16} />
              <span>New blank board</span>
            </button>
            <button
              type="button"
              className="icon-button"
              aria-label="Close saved components"
              title="Close saved components"
              onClick={onClose}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        </div>

        <div className="saved-grid">
          {entries.length === 0 ? (
            <p className="icons-status">
              No saved components yet. Start drawing shapes, icons, states, or export a component to save it automatically here.
            </p>
          ) : (
            entries.map(entry => {
              const isCurrent = entry.id === activeId;
              const { project } = entry;
              return (
                <div key={entry.id} className={'saved-card' + (isCurrent ? ' is-active' : '')}>
                  <button
                    type="button"
                    className="saved-card-open"
                    aria-label={`Open ${project.fileName}`}
                    onClick={() => {
                      onSelectEntry(entry);
                      onClose();
                    }}
                  >
                    <span className="saved-thumb" aria-hidden="true">
                      <span className="saved-thumb-scale">
                        <ComponentComposition
                          layers={project.layers}
                          states={project.states}
                          stateIndex={0}
                        />
                      </span>
                    </span>
                    <span className="saved-meta">
                      <strong>{project.fileName}</strong>
                      <span className="saved-sub">
                        {project.layers.length} {project.layers.length === 1 ? 'layer' : 'layers'} · {project.states.length} {project.states.length === 1 ? 'state' : 'states'} · {formatSavedTime(entry.updatedAt)}
                      </span>
                      <span className="saved-badges">
                        {isCurrent && <span className="layer-badge is-primary">Active</span>}
                        {entry.exportedAt && (
                          <span className="layer-badge">
                            Exported {(entry.lastExportFormat ?? 'tsx').toUpperCase()}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>

                  <div className="saved-card-actions">
                    <button
                      type="button"
                      className="layer-mini-btn"
                      title={`Duplicate ${project.fileName}`}
                      aria-label={`Duplicate ${project.fileName}`}
                      onClick={() => onDuplicateEntry(entry.id)}
                    >
                      <Icon name="copy" size={14} />
                    </button>
                    <button
                      type="button"
                      className="layer-mini-btn danger"
                      title={`Delete ${project.fileName}`}
                      aria-label={`Delete ${project.fileName}`}
                      onClick={() => onDeleteEntry(entry.id)}
                    >
                      <Icon name="delete" size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </dialog>
  );
}
