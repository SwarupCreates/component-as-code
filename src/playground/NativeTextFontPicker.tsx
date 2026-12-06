import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '../components/Icon';
import { MaterialSelect } from '../components/MaterialSelect';
import { type FontCatalog, type FontCatalogEntry, loadFontCatalog, resolveCatalogFamily } from './fontCatalog';
import { safeFontName } from './fontMetadata';
import { BUNDLED_GOOGLE_SANS_FLEX, CURATED_FONT_CATALOG, NATIVE_FONT_SCRIPTS, closestFontVariant, loadFontSpecimen, nativeTextFontCss } from './googleFonts';
import type { NativeTextFont } from './types';

const recentKey = 'cac.recent-font-families.v1';
const pageSize = 24;
function readRecent(): string[] {
  try {
    const names: unknown = JSON.parse(localStorage.getItem(recentKey) ?? '[]');
    return Array.isArray(names) ? names.filter(safeFontName).slice(0, 8) : [];
  } catch { return []; }
}

function FamilyOption({ family, selected, choosing, onSelect }: {
  family: FontCatalogEntry;
  selected: boolean;
  choosing: boolean;
  onSelect: () => void;
}) {
  const row = useRef<HTMLButtonElement>(null);
  const [specimen, setSpecimen] = useState<'idle' | 'loading' | 'loaded' | 'unavailable' | 'offline'>('idle');
  const [specimenFace, setSpecimenFace] = useState<string>();
  const font = { family: family.name, ...closestFontVariant(family, 'normal', 400) };
  useEffect(() => {
    const target = row.current;
    if (!target) return;
    let active = true;
    setSpecimen('idle');
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setSpecimen('loading');
      void loadFontSpecimen(font).then(loaded => {
        if (!active) return;
        setSpecimenFace(loaded);
        setSpecimen(loaded ? 'loaded' : navigator.onLine ? 'unavailable' : 'offline');
      });
    }, { root: target.closest('.typography-font-list') });
    observer.observe(target);
    return () => { active = false; observer.disconnect(); };
  }, [font.family, font.style, font.weight]);
  const fallback = specimen === 'offline' || specimen === 'unavailable';
  const previewStatus = specimen === 'offline' ? 'Offline font fallback' : 'Font preview unavailable';
  return <button ref={row} type="button" className="typography-font-option" data-font-specimen={specimen}
    aria-pressed={selected} aria-label={family.name} aria-busy={choosing || undefined}
    aria-description={fallback ? previewStatus : undefined} onClick={onSelect}>
    <span className="typography-font-name" title={family.name} style={specimen === 'loaded' && specimenFace ? { fontFamily: JSON.stringify(specimenFace), fontStyle: font.style,
      fontWeight: font.weight, fontSynthesis: 'none' } : nativeTextFontCss(undefined)}>{family.name}</span>
    {fallback && <span className="font-specimen-status" title={previewStatus} aria-hidden="true">
      <Icon name="error" size={14} />
    </span>}
    {selected && <Icon name="check" size={16} />}
  </button>;
}

export function NativeTextFontPicker({ current, onChange, onClose }: {
  current?: NativeTextFont;
  onChange: (value: NativeTextFont) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [script, setScript] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [source, setSource] = useState<'google' | 'local'>('google');
  const [catalog, setCatalog] = useState<FontCatalog>();
  const [catalogState, setCatalogState] = useState<'idle' | 'loading' | 'unavailable'>('idle');
  const [retry, setRetry] = useState(0);
  const [count, setCount] = useState(pageSize);
  const [recent] = useState(readRecent);
  const [choosing, setChoosing] = useState('');
  const [chooseError, setChooseError] = useState('');
  const requestId = useRef(0);
  const options = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const q = query.trim().toLowerCase();
  const browsing = Boolean(q || script !== 'all');
  const wantsDirectory = source === 'google' && (browsing || recent.some(name => !CURATED_FONT_CATALOG.some(f => f.name === name)));
  useEffect(() => {
    if (!wantsDirectory || catalog) return;
    let active = true;
    setCatalogState('loading');
    void loadFontCatalog().then(next => {
      if (active) { setCatalog(next); setCatalogState('idle'); }
    }, () => { if (active) setCatalogState('unavailable'); });
    return () => { active = false; };
  }, [wantsDirectory, catalog, retry]);
  useEffect(() => () => { requestId.current += 1; }, []);

  const available = useMemo(() => {
    const entries = new Map<string, FontCatalogEntry>(CURATED_FONT_CATALOG.map(family => [family.name, family]));
    if (current?.metadata) entries.set(current.family, { name: current.family, ...current.metadata });
    if (!entries.has(BUNDLED_GOOGLE_SANS_FLEX.name)) entries.set(BUNDLED_GOOGLE_SANS_FLEX.name, BUNDLED_GOOGLE_SANS_FLEX);
    for (const family of catalog?.families ?? []) {
      if (!family.mirror || !entries.has(family.name)) entries.set(family.name, family);
    }
    return entries;
  }, [catalog, current]);
  const scripts = useMemo(() => [...new Set([...NATIVE_FONT_SCRIPTS,
    ...[...available.values()].flatMap(item => item.scripts)])].sort(), [available]);
  const initial = [...new Set([...recent, ...(current ? [current.family] : []), ...CURATED_FONT_CATALOG.map(item => item.name)])].flatMap(name => {
    const family = available.get(name);
    return family ? [family] : [];
  });
  const matches = useMemo(() => !browsing ? [] : [...available.values()].flatMap(family => {
    if (script !== 'all' && !family.scripts.includes(script)) return [];
    const name = family.name.toLowerCase();
    const rank = name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2
      : family.scripts.some(term => term.toLowerCase().includes(q)) ? 3 : -1;
    return rank < 0 ? [] : [{ family, rank }];
  }).sort((a, b) => a.rank - b.rank || a.family.name.localeCompare(b.family.name, 'en')).map(match => match.family),
  [available, browsing, script, q]);
  const results = browsing ? matches : initial;

  function resetResults() {
    setCount(pageSize);
    if (options.current) options.current.scrollTop = 0;
    requestId.current += 1;
    setChoosing('');
    setChooseError('');
  }

  async function choose(family: FontCatalogEntry) {
    const id = ++requestId.current;
    setChoosing(family.name);
    setChooseError('');
    try {
      const resolved = await resolveCatalogFamily(family);
      if (requestId.current !== id) return;
      const { name, ...metadata } = resolved;
      const variant = closestFontVariant(resolved, current?.style ?? 'normal', current?.weight ?? 400);
      const next: NativeTextFont = { family: name, ...variant,
        ...(available.get(name) === CURATED_FONT_CATALOG.find(item => item.name === name) ? {} : { metadata }),
        ...(current?.family === name && current.axes ? { axes: current.axes } : {}) };
      try { localStorage.setItem(recentKey, JSON.stringify([name, ...readRecent().filter(item => item !== name)].slice(0, 8))); }
      catch { /* selection still works without persistent recents */ }
      onChange(next);
    } catch {
      if (requestId.current === id) {
        setChoosing('');
        setChooseError('Font details unavailable. Try again or choose another family.');
      }
    }
  }

  function navigate(event: KeyboardEvent) {
    const keys = ['ArrowUp', 'ArrowDown', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(options.current?.querySelectorAll<HTMLButtonElement>('.typography-font-option') ?? []);
    if (!buttons.length) return;
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0 && (event.key === 'Home' || event.key === 'End')) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'ArrowUp' && index === 0) { search.current?.focus(); return; }
    const next = event.key === 'Home' ? 0 : (event.key === 'End' || index < 0 && event.key === 'ArrowUp')
      ? buttons.length - 1 : Math.min(buttons.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1));
    buttons[next]?.focus();
  }

  return <>
    <div className="prop-group-head">
      <h3 className="typography-popup-title">Fonts</h3>
      <div className="typography-actions">
        {source === 'google' && <button type="button" className="layer-mini-btn" aria-label="Filter font scripts"
          title="Filter font scripts" aria-expanded={filterOpen} aria-pressed={script !== 'all'}
          onClick={() => setFilterOpen(open => !open)}><Icon name="design" size={16} /></button>}
        <button type="button" className="layer-mini-btn" aria-label="Close fonts" title="Close fonts"
          onClick={onClose}><Icon name="close" size={16} /></button>
      </div>
    </div>
    <MaterialSelect label="Font source" value={source}
      options={[{ value: 'google', label: 'Google Fonts' }, { value: 'local', label: 'Local fonts' }]}
      onChange={next => { resetResults(); setSource(next === 'local' ? 'local' : 'google'); }} />
    {source === 'local' ? <>
      <p className="coord-hint">Local font import is planned for the next font milestone.</p>
      <button type="button" className="tool-chip" disabled>Import custom font</button>
    </> : <>
      <div className="typography-search-row typography-search-field">
        <Icon name="search" size={16} />
        <input ref={search} data-initial-focus type="search"
          aria-label="Search Google Fonts" placeholder="Search fonts" value={query}
          onChange={event => { resetResults(); setQuery(event.currentTarget.value); }} onKeyDown={navigate} />
        {query && <button type="button" className="layer-mini-btn" aria-label="Clear font search" title="Clear search"
          onClick={() => { resetResults(); setQuery(''); search.current?.focus(); }}><Icon name="close" size={16} /></button>}
      </div>
      {filterOpen && <MaterialSelect label="Font script" value={script}
        options={[{ value: 'all', label: 'All scripts' }, ...scripts.map(value => ({ value, label: value }))]}
        onChange={next => { resetResults(); setScript(next); }} />}
      {wantsDirectory && catalogState === 'loading' && <p className="coord-hint" role="status">Loading the font catalog…</p>}
      {wantsDirectory && catalogState === 'unavailable' && <div className="typography-search-row">
        <p className="coord-hint" role="status">Catalog unavailable. Showing curated fonts.</p>
        <button type="button" className="tool-chip" onClick={() => setRetry(n => n + 1)}>Retry</button>
      </div>}
      {chooseError && <p className="coord-hint" role="status">{chooseError}</p>}
      <div ref={options} className="typography-font-list" role="group" aria-label="Available fonts" onKeyDown={navigate}>
        {results.slice(0, count).map(family => <FamilyOption key={family.name} family={family}
          selected={current?.family === family.name} choosing={choosing === family.name}
          onSelect={() => { void choose(family); }} />)}
        {results.length === 0 && catalogState !== 'loading' && <p className="coord-hint" role="status">No matching fonts</p>}
        {results.length > count && <button type="button" className="tool-chip typography-more-fonts"
          onClick={() => {
            setCount(currentCount => currentCount + pageSize);
            requestAnimationFrame(() => options.current?.querySelectorAll<HTMLButtonElement>('.typography-font-option')[count]?.focus());
          }}>Show more fonts</button>}
      </div>
    </>}
  </>;
}
