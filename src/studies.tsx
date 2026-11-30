import React, { useState } from 'react';
import { Icon } from './ui';

type StudyId = 'daybreak' | 'stack' | 'magnet' | 'orbit' | 'saved' | 'tilt';
export type Study = { id: StudyId; name: string; category: string; kind: string; states: number; description: string };
export const studies: Study[] = [
  { id: 'daybreak', name: 'Daybreak switch', category: 'Toggles', kind: 'Toggle', states: 2, description: 'A landscape in miniature. Switch from a bright morning sky to a moonlit night.' },
  { id: 'stack', name: 'Card shuffle', category: 'Cards', kind: 'Card stack', states: 2, description: 'Three color swatches rest in a stack, then fan apart around a shared pivot.' },
  { id: 'magnet', name: 'Lift button', category: 'Buttons', kind: 'Button', states: 2, description: 'A raised button settles into its base on press, then springs back.' },
  { id: 'orbit', name: 'Orbit loader', category: 'Loaders', kind: 'Loader', states: 2, description: 'Two satellites follow a shared orbit. Play or pause the loop to study the movement.' },
  { id: 'saved', name: 'Pocket bookmark', category: 'Toggles', kind: 'Toggle', states: 2, description: 'A bookmark lifts from its card and fills with color when saved.' },
  { id: 'tilt', name: 'Tilt card', category: 'Cards', kind: 'Card', states: 3, description: 'A card and its icon tilt together on hover. Select it to settle the card and turn it green.' },
];

function Artwork({ id }: { id: StudyId }) {
  switch (id) {
    case 'daybreak':
      return <div className="sky-switch"><i className="stars" /><i className="hill far" /><i className="hill near" /><i className="cloud" /><i className="sun" /></div>;
    case 'stack':
      return <div className="swatch-fan">{['LILAC', 'CITRUS', 'INK'].map((name, i) =>
        <div className={'swatch swatch-' + i} key={name}><span className="swatch-print">{i === 2 ? 'Aa' : ''}</span><small>{name}</small></div>)}</div>;
    case 'magnet':
      return <span className="lift-button">Press me <Icon name="arrow_outward" /></span>;
    case 'orbit':
      return <div className="orbit-art"><i className="orbit-track"><b /><b /></i><i className="orbit-core" /></div>;
    case 'saved':
      return <span className="bookmark-tile"><Icon name="bookmark" /></span>;
    case 'tilt':
      return <span className="tilt-tile"><Icon name="interests" /></span>;
  }
}

export function StudyArt({ study, interactive = false }: { study: Study; interactive?: boolean }) {
  const [active, setActive] = useState(false);
  const className = 'art art-' + study.id + (active ? ' is-active' : '');
  return interactive
    ? <button className={className + ' interactive-art'} aria-label={'Try ' + study.name} aria-pressed={active}
        onClick={() => setActive(!active)}><Artwork id={study.id} /></button>
    : <div className={className} aria-hidden="true"><Artwork id={study.id} /></div>;
}
