import { useLayoutEffect, useRef, useState } from 'react';
import { MaterialLoadingIndicator } from '../components/MaterialProgress';
import { TechStackLogo } from '../components/TechStackLogo';
import { Icon } from '../components/Icon';
import { engineDiagnostics, getMotionEngineMeta, resolveMotionEngine, SUPPORTED_MOTION_ENGINES } from './engines';
import type { ComponentProject, MotionEngine } from './types';

export function ProjectEngineDialog({ project, busy, error, onConfirm, onClose }: {
  project?: ComponentProject;
  busy: boolean;
  error?: string;
  onConfirm: (engine: MotionEngine) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const current = useRef(resolveMotionEngine(project?.motionEngine)).current;
  const [selected, setSelected] = useState(current);
  const changed = selected !== current;
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  const diagnostics = project && changed ? [
    ...engineDiagnostics(project, selected, 'preview'),
    ...engineDiagnostics(project, selected, 'export'),
  ] : [];
  return <dialog ref={dialog} className="icons-modal project-engine-dialog" aria-labelledby="project-engine-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div className="icons-modal-inner">
      <div className="icons-modal-head">
        <h2 id="project-engine-title">{project ? 'Change animation engine' : 'New component'}</h2>
        <button type="button" className="icon-button" aria-label="Close project engine dialog" onClick={onClose}>
          <Icon name="close" size={18} />
        </button>
      </div>
      {project && <p className="coord-hint">Current engine is {getMotionEngineMeta(current).label}.</p>}
      <div className="project-engine-options" role="group" aria-label="Animation engine">
        {SUPPORTED_MOTION_ENGINES.map(engine => <button key={engine.id} type="button"
          aria-pressed={selected === engine.id} aria-label={engine.label}
          className={'engine-selector-option' + (selected === engine.id ? ' is-selected' : '')}
          disabled={busy} onClick={() => setSelected(engine.id)}>
          <TechStackLogo id={engine.techLogoId} size={26} />
          <span className="engine-selector-option-copy">
            <span className="engine-selector-option-title">{engine.label}</span>
            <span className="engine-selector-option-desc">{engine.description}</span>
          </span>
          {selected === engine.id && <Icon name="check" size={16} />}
        </button>)}
      </div>
      {project && changed && <div className="coord-hint" role="status">
        <p>Layers, interactions and timing stay editable. Preview uses the new engine, and code is regenerated the next time you export.</p>
        {selected === 'css' && <p>CSS uses sampled spring curves.</p>}
        {[...new Set(diagnostics)].map(message => <p key={message}>{message}</p>)}
      </div>}
      {error && <p role="alert">{error}</p>}
      <div className="export-foot">
        <button type="button" className="workbar-tool-btn" onClick={onClose}>{busy ? 'Close' : 'Cancel'}</button>
        <button type="button" className="export-primary-btn" aria-label={project ? 'Apply engine' : 'Create component'} aria-busy={busy} aria-disabled={busy} disabled={Boolean(project && !changed && !busy)}
          onClick={() => { if (!busy) onConfirm(selected); }}>
          {busy && <MaterialLoadingIndicator contained size={24} label={project ? 'Changing engine' : 'Creating project'} />}
          <span style={{visibility: busy ? 'hidden' : 'visible'}}>{project ? 'Apply engine' : 'Create component'}</span></button>
      </div>
    </div>
  </dialog>;
}
