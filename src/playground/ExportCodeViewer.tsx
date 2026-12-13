import { MaterialCircularProgress } from '../components/MaterialProgress';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Prism from 'prismjs';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-jsx';
import 'prismjs/components/prism-tsx';
import { Icon } from '../components/Icon';

Prism.manual = true;

type Slice = { start: number; end: number; className: string };

function syntaxSlices(source: string, language: 'tsx' | 'jsx'): Slice[] {
  const slices: Slice[] = [];
  let offset = 0;
  function visit(stream: Prism.TokenStream, classes = '') {
    if (typeof stream === 'string') {
      if (!stream.length) return;
      slices.push({ start: offset, end: offset + stream.length, className: classes });
      offset += stream.length;
    } else if (Array.isArray(stream)) {
      stream.forEach(token => visit(token, classes));
    } else {
      const aliases = typeof stream.alias === 'string' ? stream.alias : stream.alias?.join(' ');
      const kind = stream.type === 'keyword' && (stream.content === 'import' || stream.content === 'from') ? 'import' : stream.type;
      visit(stream.content, ['code-token', kind, aliases].filter(Boolean).join(' '));
    }
  }
  visit(Prism.tokenize(source, Prism.languages[language]));
  return slices;
}

function findMatches(source: string, query: string) {
  if (!query) return [];
  const literal = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return Array.from(source.matchAll(new RegExp(literal, 'gi')), match => ({
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function renderSource(source: string, slices: Slice[], matches: ReturnType<typeof findMatches>) {
  let matchIndex = 0;
  return slices.map(({ start, end, className }) => {
    const children = [];
    let offset = start;
    while (offset < end) {
      const match = matches[matchIndex];
      if (!match || match.start >= end) {
        children.push(source.slice(offset, end));
        break;
      }
      if (match.end <= offset) {
        matchIndex++;
        continue;
      }
      if (offset < match.start) children.push(source.slice(offset, match.start));
      const last = Math.min(end, match.end);
      children.push(<mark key={offset} data-code-match={matchIndex}>{source.slice(Math.max(offset, match.start), last)}</mark>);
      offset = last;
    }
    return className || children.length > 1 || typeof children[0] !== 'string'
      ? <span className={className || undefined} key={start}>{children}</span>
      : children[0];
  });
}

export function ExportCodeViewer({ source, format, metadata, loading, contained, completing }: {
  source: string; format: 'tsx' | 'jsx'; metadata: ReactNode; loading?: string; contained?: boolean; completing?: boolean;
}) {
  const search = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const code = useRef<HTMLElement>(null);
  const statusId = useId();
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState<{ matches: ReturnType<typeof findMatches>; index: number }>();
  const syntax = useMemo(() => syntaxSlices(source, format), [source, format]);
  const matches = useMemo(() => findMatches(source, query), [source, query]);
  const markup = useMemo(() => renderSource(source, syntax, matches), [source, syntax, matches]);
  const numbers = useMemo(() => Array.from({ length: source.split('\n').length }, (_, index) => index + 1), [source]);
  const active = matches.length ? cursor?.matches === matches ? cursor.index : 0 : -1;

  function advance(direction: number) {
    if (!loading && matches.length) setCursor({ matches, index: (active + direction + matches.length) % matches.length });
  }

  useLayoutEffect(() => {
    if (loading || active < 0 || !code.current) return;
    const targets = code.current.querySelectorAll<HTMLElement>(`[data-code-match="${active}"]`);
    targets.forEach(target => target.classList.add('is-active'));
    const target = targets[0];
    const scroll = viewport.current;
    if (target && scroll) {
      const bounds = scroll.getBoundingClientRect();
      const match = target.getBoundingClientRect();
      if (match.top < bounds.top || match.bottom > bounds.bottom) {
        scroll.scrollTop += match.top - bounds.top - scroll.clientHeight / 3;
      }
      const gutter = scroll.querySelector('.code-view-gutter')?.getBoundingClientRect().width ?? 0;
      if (match.left < bounds.left + gutter || match.right > bounds.right) {
        scroll.scrollLeft += match.left - bounds.left - gutter - 12;
      }
    }
    return () => targets.forEach(target => target.classList.remove('is-active'));
  }, [active, markup, loading]);

  useEffect(() => {
    const dialog = search.current?.closest('dialog');
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        event.stopPropagation();
        search.current?.focus();
        search.current?.select();
      } else if (event.key === 'Escape' && (query || document.activeElement === search.current) &&
          !(event.target instanceof Element && event.target.closest('[role="combobox"][aria-expanded="true"]'))) {
        event.preventDefault();
        event.stopPropagation();
        if (query) setQuery('');
        else viewport.current?.focus();
      }
    }
    dialog?.addEventListener('keydown', shortcut, true);
    return () => dialog?.removeEventListener('keydown', shortcut, true);
  }, [query]);

  const status = !loading && query ? matches.length ? `${active + 1} / ${matches.length}` : 'No matches' : '';
  return <div className="export-code-viewer">
    <div className="code-view-tools">
      {metadata}
      <div className="code-view-search">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input ref={search} type="search" aria-label="Find in code" aria-describedby={statusId} placeholder="Find in code"
            value={query} onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (event.key !== 'Enter') return;
              event.preventDefault();
              advance(event.shiftKey ? -1 : 1);
            }} />
          <button type="button" className="icon-button" aria-label="Clear code search" title="Clear search"
            disabled={!query} onClick={() => { setQuery(''); search.current?.focus(); }}><Icon name="close" size={14} /></button>
        </div>
        <div className="code-view-find-actions">
          <span id={statusId} role="status">{status}</span>
          <button type="button" className="icon-button" aria-label="Previous match" title="Previous match"
            disabled={Boolean(loading) || !matches.length} onClick={() => advance(-1)}><Icon name="arrowUp" size={15} /></button>
          <button type="button" className="icon-button" aria-label="Next match" title="Next match"
            disabled={Boolean(loading) || !matches.length} onClick={() => advance(1)}><Icon name="arrowDown" size={15} /></button>
        </div>
      </div>
    </div>
    <div className="export-source-frame">
      <div className="export-code-box" ref={viewport} tabIndex={0} role="region" aria-label="Generated source"
        aria-busy={Boolean(loading)} inert={Boolean(loading)}
        style={{ '--code-line-digits': String(numbers.length).length } as CSSProperties}>
        <div className="code-view-gutter" aria-hidden="true">{numbers.map(number => <div key={number}>{number}</div>)}</div>
        <pre><code ref={code}>{markup}</code></pre>
      </div>
      {loading && <div className={'export-generation-status'+(contained?' contained':'')}>
        <span className="sr-only">{loading}</span>
        <MaterialCircularProgress wavy completing={completing} label={loading} />
      </div>}
    </div>
  </div>;
}
