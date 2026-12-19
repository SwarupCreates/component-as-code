import { InspectorSection } from '../components/InspectorSection';
import { MaterialSelect } from '../components/MaterialSelect';
import { useState, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/iconRegistry';
import { getLayoutReferences, getLayoutTargets, type LayoutAction, type LayoutReference } from './layoutActions';
import type { LayerBase } from './types';

const alignment = [
  ['left', 'alignLeft', 'Align left'],
  ['centerX', 'alignCenterX', 'Align horizontal center'],
  ['right', 'alignRight', 'Align right'],
  ['top', 'alignTop', 'Align top'],
  ['centerY', 'alignCenterY', 'Align vertical center'],
  ['bottom', 'alignBottom', 'Align bottom'],
] as const;
const distribution = [
  ['distributeX', 'distributeX', 'Distribute horizontal gaps'],
  ['distributeY', 'distributeY', 'Distribute vertical gaps'],
] as const;
const orientation = [
  ['flipX', 'flip', 'Flip horizontal'],
  ['flipY', 'flip', 'Flip vertical'],
  ['rotateCW', 'rotateCW', 'Rotate clockwise 90°'],
  ['rotateCCW', 'rotateCCW', 'Rotate counterclockwise 90°'],
] as const;
const referenceLabels: Record<LayoutReference, string> = { selection: 'Selection bounds', parent: 'Parent group', root: 'Root artwork' };

export function LayoutControls({ layers, selection, onAction, position, rotation, center }: {
  position: ReactNode;
  rotation: ReactNode;
  center?: ReactNode;
  layers: LayerBase[];
  selection: string[];
  onAction: (action: LayoutAction, reference: LayoutReference, label: string) => boolean;
}) {
  const references = getLayoutReferences(layers, selection);
  const [chosen, setChosen] = useState<LayoutReference | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const reference = chosen && references.includes(chosen) ? chosen : references[0];
  const count = getLayoutTargets(layers, selection).length;
  if (!reference) return <>{position}{rotation}</>;
  const buttons = (actions: ReadonlyArray<readonly [LayoutAction, IconName, string]>) =>
    actions.map(([action, icon, label]) => <button type="button" key={action} className="layer-mini-btn"
      aria-label={label} title={label} onClick={() => setUnavailable(!onAction(action, reference, label))}>
      <Icon name={icon} size={18} className={action === 'flipY' ? 'layout-flip-vertical' : undefined} />
    </button>);
  return <section className="prop-group position-controls" aria-label="Position and alignment">
    <InspectorSection title="Position"  actions={center}>
    <div className="position-alignment">
      <MaterialSelect
        label="Alignment reference"
        value={reference}
        onChange={next => { setChosen(next as LayoutReference); setUnavailable(false); }}
        options={references.map(value => ({ value: value, label: (referenceLabels[value]) }))}
      />
      <div className="alignment-actions">
        <div className="layout-actions" role="group" aria-label="Horizontal alignment">{buttons(alignment.slice(0, 3))}</div>
        <div className="layout-actions" role="group" aria-label="Vertical alignment">{buttons(alignment.slice(3))}</div>
        {count >= 3 && <div className="layout-actions" role="group" aria-label="Distribute artwork">{buttons(distribution)}</div>}
      </div>
    </div>
    {position}
    <div className="position-orientation">
      {rotation}
      <div className="layout-actions" role="group" aria-label="Flip and rotate artwork">{buttons(orientation)}</div>
    </div>
    {unavailable && <p className="coord-hint" role="status">This selection has no eligible bounds for that action.</p>}
    </InspectorSection>
  </section>;
}
