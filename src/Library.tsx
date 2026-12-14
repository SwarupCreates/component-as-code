import { useLibraryEntrance } from './interfaceEntrance';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatedSegmentedControl } from './components/AnimatedSegmentedControl';
import { LibraryPreview } from './library/LibraryPreview';
import {
  filterLibraryComponents,
  LIBRARY_CATEGORIES,
  localLibraryRegistry,
} from './library/registry';
import type {
  LibraryCategory,
  LibraryComponentEntry,
  LibraryRegistryProvider,
} from './library/types';
import { ActionLink, Icon } from './ui';

const poses = ['Stack', 'Fan', 'Spread'] as const;

function MotionSample() {
  const [pose, setPose] = useState<(typeof poses)[number]>('Fan');
  return (
    <div className="motion-sample">
      <div className={'paper-stack pose-' + pose.toLowerCase()} aria-hidden="true">
        <div className="paper back">
          <span />
        </div>
        <div className="paper middle">
          <span />
        </div>
        <div className="paper front">
          <div className="paper-flower" />
          <div className="paper-caption">
            <b>Form study</b>
            <Icon name="interests" />
          </div>
        </div>
      </div>
      <AnimatedSegmentedControl<(typeof poses)[number]>
        ariaLabel="Card arrangement"
        className="pose-control"
        value={pose}
        onChange={setPose}
        options={poses.map(p => ({ value: p, label: p }))}
      />
    </div>
  );
}

export default function Library({
  banner,
  starting = false,
  registry = localLibraryRegistry,
  onInspectComponent,
}: {
  banner?: React.ReactNode;
  starting?: boolean;
  registry?: LibraryRegistryProvider;
  onInspectComponent?: (entry: LibraryComponentEntry) => void;
}) {
  const [entries, setEntries] = useState<LibraryComponentEntry[]>([]);
  const entrance = useLibraryEntrance(!starting, entries.length > 0);
  const [category, setCategory] = useState<LibraryCategory>(LIBRARY_CATEGORIES[0]);
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLElement>(null);

  useEffect(() => {
    let active = true;
    registry.listComponents().then(list => {
      if (active) setEntries(list);
    });
    return () => {
      active = false;
    };
  }, [registry]);

  const visible = useMemo(
    () =>
      filterLibraryComponents(entries, {
        category,
        query,
      }),
    [entries, category, query],
  );

  function handleInspect(item: LibraryComponentEntry) {
    if (onInspectComponent) {
      onInspectComponent(item);
      return;
    }
    window.location.hash = '#playground';
  }

  return (
    <main ref={entrance} id="main" tabIndex={-1} className="page library-page">
      {banner}
      <section className="hero">
        <div className="hero-copy">
          <h1>
            Components
            <br /> in motion<span>.</span>
          </h1>
          <p>
            Explore interactive component templates, test their motion live, and open any design
            directly in the playground to inspect, customize, and export code.
          </p>
          <div className="hero-actions">
            <ActionLink href="#playground">Open playground</ActionLink>
            <button
              className="text-button"
              onClick={() =>
                gallery.current?.scrollIntoView({
                  behavior: matchMedia('(prefers-reduced-motion: reduce)').matches
                    ? 'instant'
                    : 'smooth',
                })
              }
            >
              Browse library <Icon name="arrow_downward" />
            </button>
          </div>
        </div>
        <MotionSample />
      </section>

      <section className="gallery" ref={gallery} aria-labelledby="gallery-heading">
        <div className="gallery-head">
          <h2 id="gallery-heading">Component library</h2>
        </div>

        <div className="filter-row">
          <div className="filter-groups">
            <AnimatedSegmentedControl<LibraryCategory>
              ariaLabel="Component category"
              className="chips-segmented"
              wrapSafe
              value={category}
              onChange={setCategory}
              options={LIBRARY_CATEGORIES.map(c => ({
                value: c,
                className: 'chip' + (c === category ? ' current' : ''),
                label: (
                  <>
                    {c === LIBRARY_CATEGORIES[0] && <Icon name="grid_view" />}
                    <span>{c}</span>
                  </>
                ),
              }))}
            />

          </div>
          <div className="search-box">
            <Icon name="search" />
            <input
              ref={search}
              type="search"
              aria-label="Search components"
              placeholder="Search name, tag, engine…"
              value={query}
              onChange={event => setQuery(event.target.value)}
              onKeyDown={event => {
                if (event.key !== 'Escape' || !query) return;
                event.preventDefault();
                setQuery('');
              }}
            />
            {query && <button type="button" className="icon-button" aria-label="Clear component search"
              title="Clear search" onClick={() => { setQuery(''); search.current?.focus(); }}>
              <Icon name="close" />
            </button>}
          </div>
        </div>

        {visible.length ? (
          <div className="card-grid lib-grid">
            {visible.map(item => (
              <article key={item.id} className="lib-card" aria-label={item.name}>
                <LibraryPreview entry={item} />

                <div className="lib-card-body">
                  <p className="lib-card-meta">{item.category} · v{item.version}</p>

                  <h3>{item.name}</h3>
                  <p className="lib-card-desc">{item.description}</p>
                  {item.editability.level === 'partial' && item.editability.showSummaryInLibrary !== false && (
                    <p className="lib-card-cap">{item.editability.summary}</p>
                  )}

                  <div className="lib-card-footer">
                    <div className="lib-card-actions">
                      <button
                        type="button"
                        className="lib-inspect-btn is-primary"
                        onClick={() => handleInspect(item)}
                      >
                        <span>Inspect &amp; code</span>
                        <Icon name="arrow_outward" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty">
            <Icon name="search" />
            <div role="status"><h3>
              {!entries.length ? 'No components in the library yet'
                : !query.trim() && category !== LIBRARY_CATEGORIES[0]
                ? `No ${category.toLowerCase()} in the library yet`
                : 'No matching components'}
            </h3></div>
            <p className="empty-sub">
              Explore all components or author custom interactive components in the Playground.
            </p>
            <div className="empty-actions">
              <button
                type="button"
                className="chip"
                onClick={() => {
                  setCategory(LIBRARY_CATEGORIES[0]);
                  setQuery('');
                }}
              >
                Clear filters
              </button>
              <ActionLink href="#playground" secondary>
                Open playground
              </ActionLink>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
