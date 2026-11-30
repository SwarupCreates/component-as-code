import React, { useEffect, useRef, useState } from 'react';
import { ActionLink, Icon } from './ui';
import { studies, StudyArt, type Study } from './studies';

const categories = ['All components', 'Toggles', 'Cards', 'Buttons', 'Loaders'];

function StudyDialog({ study, close }: { study: Study; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog className="study-dialog" ref={ref} aria-labelledby="study-title" onCancel={close}
    onClick={e => { if (e.target === ref.current) close(); }}>
    <div className="dialog-inner">
      <div className="dialog-top"><span>{study.kind} <span aria-hidden="true">/</span> {study.states} states</span>
        <button className="icon-button" onClick={close} autoFocus aria-label="Close study"><Icon name="close" /></button></div>
      <StudyArt study={study} interactive />
      <h2 id="study-title">{study.name}</h2><p>{study.description}</p>
      <div className="dialog-foot"><span><Icon name="play_arrow" /> Click the preview to try it</span>{study.id === 'tilt' && <ActionLink href="#playground">Open playground</ActionLink>}</div>
    </div>
  </dialog>;
}

const poses = ['Stack', 'Fan', 'Spread'] as const;
function MotionSample() {
  const [pose, setPose] = useState<(typeof poses)[number]>('Fan');
  return <div className="motion-sample">
    <div className={'paper-stack pose-' + pose.toLowerCase()} aria-hidden="true">
      <div className="paper back"><span /></div>
      <div className="paper middle"><span /></div>
      <div className="paper front"><div className="paper-flower" /><div className="paper-caption"><b>Form study</b><Icon name="interests" /></div></div>
    </div>
    <div className="pose-control" role="group" aria-label="Card arrangement">
      {poses.map(p => <button key={p} aria-pressed={pose === p} onClick={() => setPose(p)}>{p}</button>)}
    </div>
  </div>;
}

export default function Library() {
  const [category, setCategory] = useState(categories[0]);
  const [query, setQuery] = useState('');
  const [study, setStudy] = useState<Study | null>(null);
  const gallery = useRef<HTMLElement>(null);
  const visible = studies.filter(item => (category === categories[0] || category === item.category) &&
    (item.name + ' ' + item.category + ' ' + item.kind).toLowerCase().includes(query.trim().toLowerCase()));
  return <main id="main" tabIndex={-1} className="page library-page">
    <section className="hero">
      <div className="hero-copy">
        <h1>Components<br /> in motion<span>.</span></h1>
        <p>Explore interactive components, try their states, and shape your own in the playground.</p>
        <div className="hero-actions"><ActionLink href="#playground">Open playground</ActionLink>
          <button className="text-button" onClick={() => gallery.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>
            Browse library <Icon name="arrow_downward" /></button></div>
      </div>
      <MotionSample />
    </section>
    <section className="gallery" ref={gallery} aria-labelledby="gallery-heading">
      <div className="gallery-head"><h2 id="gallery-heading">Component library</h2>
        <label className="search-box"><Icon name="search" /><input type="search" aria-label="Search components" placeholder="Search components" value={query} onChange={e => setQuery(e.target.value)} /></label></div>
      <div className="filter-row"><div className="chips" role="group" aria-label="Component category">
        {categories.map(c => <button key={c} className={'chip' + (c === category ? ' current' : '')} onClick={() => setCategory(c)} aria-pressed={c === category}>
          {c === categories[0] && <Icon name="grid_view" />}{c}</button>)}
      </div><span className="result-count" aria-live="polite">{visible.length} {visible.length === 1 ? 'component' : 'components'}</span></div>
      {visible.length ? <div className="card-grid">{visible.map(item => <button className="study-card" key={item.id} onClick={() => setStudy(item)} aria-label={'Open ' + item.name}>
        <StudyArt study={item} /><span className="card-foot"><span><strong>{item.name}</strong><small>{item.kind} <i /> {item.states} states</small></span>
          <span className="card-arrow"><Icon name="arrow_outward" /></span></span>
      </button>)}</div> : <div className="empty"><Icon name="search" /><h3>No matching components</h3><button className="chip" onClick={() => { setCategory(categories[0]); setQuery(''); }}>Clear filters</button></div>}
    </section>
    {study && <StudyDialog study={study} close={() => setStudy(null)} />}
  </main>;
}
