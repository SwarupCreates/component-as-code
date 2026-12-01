import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LazyMotion, MotionConfig, domMax, m } from 'motion/react';
import { layoutSpring, useLayoutMotion } from './motion';
import { Brand, HamburgerIcon, Icon } from './ui';
import { usePersonalization } from './theme';
import { PersonalizeLauncher } from './components/PersonalizeLauncher';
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
  const personalization = usePersonalization();
  const animateLayout = useLayoutMotion();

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
    <m.header className="topbar" layout={animateLayout} layoutDependency={isPlayground} onKeyDown={e => { if (e.key === 'Escape' && menuOpen) { setMenuOpen(false); menuButton.current?.focus(); } }}>
      <m.div className="nav-shell" layout={animateLayout} layoutDependency={isPlayground}>
        <m.div layout={animateLayout && 'position'} layoutDependency={isPlayground} className="nav-brand"><Brand /></m.div>
        <m.div className="nav-right" layout={animateLayout && 'position'} layoutDependency={isPlayground}>
          <nav id="navigation" aria-label="Main" className={menuOpen ? 'open' : ''}>
            {Object.entries(pages).map(([key, { title, icon }]) => <a key={key} className={'nav-link nav-' + key}
              href={'#' + key} aria-current={route === key ? 'page' : undefined} onClick={() => setMenuOpen(false)}>
              <Icon name={icon} />{title}</a>)}
          </nav>
          <button ref={menuButton} className="mobile-menu icon-button" aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-controls="navigation" onClick={() => setMenuOpen(!menuOpen)}><HamburgerIcon open={menuOpen} /></button>
        </m.div>
      </m.div>
    </m.header>
    <Page />
    {!isPlayground && <footer><span>Component as Code</span><a href="#contribute">Contribute <Icon name="arrow_outward" /></a></footer>}
    <PersonalizeLauncher personalization={personalization} />
  </div>;
}

createRoot(document.getElementById('root')!).render(
  <LazyMotion features={domMax} strict>
    <MotionConfig reducedMotion="user" transition={layoutSpring}><App /></MotionConfig>
  </LazyMotion>,
);
