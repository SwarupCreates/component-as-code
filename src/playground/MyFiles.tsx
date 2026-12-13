import { useId, type Ref } from 'react';
import { LayoutGroup, m } from 'motion/react';
import { MaterialLoadingIndicator } from '../components/MaterialProgress';
import { Icon } from '../components/Icon';
import { layoutSpring, selectionSpring, useLayoutMotion } from '../motion';
import type { SavedComponentEntry } from './storage';

type MyFilesProps = {
  open: boolean;
  activeId: string;
  openingId?: string;
  entries: SavedComponentEntry[];
  sectionRef: Ref<HTMLElement>;
  onToggle: () => void;
  onOpen: (id: string) => void;
  onNew: () => void;
  onChangeEngine: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onRetrySave?: () => void;
};

export function MyFiles({ open, openingId, activeId, entries, sectionRef, onToggle, onOpen, onNew, onChangeEngine, onDuplicate, onDelete, onRetrySave }: MyFilesProps) {
  const id = useId();
  const animateLayout = useLayoutMotion();
  return (
    <section ref={sectionRef} className="my-files" aria-label="My Files">
      <h3>
        <button type="button" className="my-files-toggle"
          aria-expanded={open} aria-controls={id} onClick={onToggle}>
          <Icon name="folder" size={16} />
          My Files
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={15} />
        </button>
      </h3>
      <m.div id={id} className="my-files-body" initial={false}
        animate={{ height: open ? 'auto' : 0 }}
        transition={animateLayout ? layoutSpring : { duration: 0 }}
        inert={!open} aria-hidden={!open}>
        <div className="my-files-scroll">
          {onRetrySave && <button type="button" className="layer-row" onClick={onRetrySave}>
            <Icon name="reset" size={14} />
            Retry local save
          </button>}
          <button type="button" className="layer-row my-files-new" onClick={onNew}>
            <Icon name="add" size={14} />
            New blank board
          </button>
          <button type="button" className="layer-row" onClick={onChangeEngine}>
            Change animation engine
          </button>
          {entries.length === 0 && <p className="layer-empty-hint">Your saved projects will appear here.</p>}
          <LayoutGroup id={id}>
            {entries.map(entry => {
              const name = entry.project.fileName;
              const current = entry.id === activeId;
              return (
                <div key={entry.id} className="my-file-row" data-project-id={entry.id}>
                  {current && <m.span className="my-file-active" aria-hidden="true"
                    layoutId={animateLayout ? 'active-file' : undefined}
                    transition={selectionSpring} />}
                  <button type="button" className="layer-row my-file-open" title={name}
                    aria-label={`Open ${name}`} aria-current={current ? 'true' : undefined}
                    onClick={() => onOpen(entry.id)}>
                    {openingId === entry.id ? <MaterialLoadingIndicator size={18} label={'Opening '+name} /> : <Icon name="file" size={15} />}
                    <span className="layer-name">{name}</span>
                    {entry.exportedAt && <span className="layer-badge" aria-label="Exported"
                      title={`Exported ${(entry.lastExportFormat ?? 'tsx').toUpperCase()}`}>
                      {(entry.lastExportFormat ?? 'tsx').toUpperCase()}
                    </span>}
                  </button>
                  <button type="button" className="layer-mini-btn" title={`Duplicate ${name}`}
                    aria-label={`Duplicate ${name}`} onClick={() => onDuplicate(entry.id)}>
                    <Icon name="copy" size={14} />
                  </button>
                  <button type="button" className="layer-mini-btn danger" title={`Delete ${name}`}
                    aria-label={`Delete ${name}`} onClick={() => onDelete(entry.id)}>
                    <Icon name="delete" size={14} />
                  </button>
                </div>
              );
            })}
          </LayoutGroup>
        </div>
      </m.div>
    </section>
  );
}
