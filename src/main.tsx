import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Brand, Icon, ThemeSwitcher } from './ui';
import { useThemePreference } from './theme';
import Library from './Library';
import Playground from './Playground';
import { Coffee, Contribute } from './Community';
import './styles.css';
import './art.css';
import './editor.css';

const pages = {
  library: { title: 'Component Library', icon: 'grid_view', page: Library },
  playground: { title: 'Playground', icon: 'design_services', page: Playground },
  contribute: { title: 'Contribute', icon: 'code', page: Contribute },
  coffee: { title: 'Buy me a coffee', icon: 'coffee', page: Coffee },
};
type Route = keyof typeof pages;
function currentRoute(): Route {
  const key = window.location.hash.slice(1);
  return Object.hasOwn(pages, key) ? key as Route : 'library';
}
function App() {
  const [route, setRoute] = useState(currentRoute);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const { preference, resolved, setPreference } = useThemePreference();

  useEffect(() => {
    const change = () => {
      setRoute(currentRoute()); setMenuOpen(false);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => document.querySelector('main')?.focus({ preventScroll: true }));
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => { document.title = pages[route].title + ' · Component as Code'; }, [route]);
  const Page = pages[route].page;
  const isPlayground = route === 'playground';
  return <div className={'app-shell' + (isPlayground ? ' is-playground' : '')}>
    <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.querySelector('main')?.focus(); }}>Skip to content</a>
    <header className="topbar" onKeyDown={e => { if (e.key === 'Escape' && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); } }}>
      <div className="nav-shell">
        <Brand />
        <div className="nav-right">
          <nav id="navigation" aria-label="Main" className={menuOpen ? 'open' : ''}>
            {Object.entries(pages).map(([key, { title, icon }]) => <a key={key} className={'nav-link nav-' + key}
              href={'#' + key} aria-current={route === key ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
              <Icon name={icon} />{title}</a>)}
          </nav>
          <ThemeSwitcher preference={preference} resolved={resolved} onChange={setPreference} />
          <button ref={menuButton} className="mobile-menu icon-button" aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-controls="navigation" onClick={() => setMenuOpen(!menuOpen)}><Icon name={menuOpen ? 'close' : 'menu'} /></button>
        </div>
      </div>
    </header>
    <Page />
    {!isPlayground && <footer><span>Component as Code</span><a href="#contribute">Contribute <Icon name="arrow_outward" /></a></footer>}
  </div>;
}

createRoot(document.getElementById('root')!).render(<App />);
