import React, { useEffect, useId, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, LayoutGroup, LazyMotion, MotionConfig, domMax, m } from 'motion/react';
import { layoutSpring, selectionSpring, useLayoutMotion } from './motion';
import { Brand, HamburgerIcon, Icon } from './ui';
import { usePersonalization } from './theme';
import { PersonalizeLauncher } from './components/PersonalizeLauncher';
import { DeploymentUpdate } from './components/DeploymentUpdate';
import { localLibraryRegistry } from './library/registry';
import type { LibraryComponentEntry } from './library/types';
import { createComponentId, openProjectFromTemplate } from './playground/storage';
import type { ComponentProject } from './playground/types';
import Library from './Library';
import Playground, { type PlaygroundHandoff } from './Playground';
import { Coffee, Contribute } from './Community';
import './styles.css';
import './editor.css';

const pages = {
  library: { title: 'Component Library', icon: 'grid_view' },
  playground: { title: 'Playground', icon: 'design_services' },
  contribute: { title: 'Contribute', icon: 'code' },
  coffee: { title: 'Buy me a coffee', icon: 'coffee' },
} as const;
type Route = keyof typeof pages;
function currentRoute(): Route {
  const key = window.location.hash.slice(1);
  return Object.hasOwn(pages, key) ? (key as Route) : 'library';
}
function App() {
  const [route, setRoute] = useState(currentRoute);
  const [menuOpen, setMenuOpen] = useState(false);
  const [personalizeOpen, setPersonalizeOpen] = useState(false);
  const [pendingHandoff, setPendingHandoff] = useState<PlaygroundHandoff | null>(null);
  const [fallbackDraft, setFallbackDraft] = useState<{
    id: string;
    project: ComponentProject;
    hasProgress: boolean;
  } | null>(null);
  const [confirmTemplateEntry, setConfirmTemplateEntry] = useState<LibraryComponentEntry | null>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const topbarRef = useRef<HTMLElement>(null);
  const preparePlaygroundReload = useRef<(() => string | undefined) | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const personalization = usePersonalization();
  const animateLayout = useLayoutMotion();
  useEffect(() => {
    const root = document.documentElement;
    const pointer = () => root.setAttribute('data-pointer-focus', '');
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Tab' || (event.target instanceof HTMLElement &&
        ((event.key === 'Enter' || event.key === ' ') && !!event.target.closest('button, a') ||
          event.target.matches('[role="combobox"]') && event.key.startsWith('Arrow')))) {
        root.removeAttribute('data-pointer-focus');
      }
    };
    document.addEventListener('pointerdown', pointer, true);
    document.addEventListener('keydown', keyboard, true);
    return () => {
      document.removeEventListener('pointerdown', pointer, true);
      document.removeEventListener('keydown', keyboard, true);
      root.removeAttribute('data-pointer-focus');
    };
  }, []);
  const navLayoutGroupId = useId();
  const [desktopNav, setDesktopNav] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 820 : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 821px)');
    const sync = () => {
      setDesktopNav(mq.matches);
      if (mq.matches) setMenuOpen(false);
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!menuOpen || desktopNav) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target || topbarRef.current?.contains(target)) return;
      setMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [menuOpen, desktopNav]);

  useEffect(() => {
    const dialog = confirmDialogRef.current;
    if (!dialog) return;
    if (confirmTemplateEntry && !dialog.open) {
      dialog.showModal();
    } else if (!confirmTemplateEntry && dialog.open) {
      dialog.close();
    }
  }, [confirmTemplateEntry]);

  useEffect(() => {
    const change = () => {
      setRoute(currentRoute());
      setMenuOpen(false);
      setPersonalizeOpen(false);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => document.querySelector('main')?.focus({ preventScroll: true }));
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    document.title = pages[route].title + ' · Component as Code';
  }, [route]);

  function openEntryInPlayground(entry: LibraryComponentEntry, forceReplaceFallback = false) {
    const templateProject = localLibraryRegistry.createEditableProject(entry);
    const result = openProjectFromTemplate(templateProject);
    if (!forceReplaceFallback && result.status === 'error' && fallbackDraft?.hasProgress) {
      setConfirmTemplateEntry(entry);
      return;
    }
    const nextId = result.status === 'error' ? createComponentId() : result.activeId;
    setConfirmTemplateEntry(null);
    setFallbackDraft(null);
    setPendingHandoff({
      id: nextId,
      project: result.project,
      status: result.status,
      previousTitle: result.previousTitle,
      previousPreserved: result.previousHasProgress && result.status === 'saved',
    });
    if (window.location.hash !== '#playground') {
      window.location.hash = '#playground';
    } else {
      setRoute('playground');
    }
  }

  const isPlayground = route === 'playground';
  return (
    <div className={'app-shell' + (isPlayground ? ' is-playground' : '')}>
      <a
        className="skip"
        href="#main"
        onClick={e => {
          e.preventDefault();
          document.querySelector('main')?.focus();
        }}
      >
        Skip to content
      </a>
      <m.header
        ref={topbarRef}
        className={'topbar' + (menuOpen && !desktopNav ? ' is-menu-open' : '')}
        layout={animateLayout}
        layoutDependency={isPlayground}
        onKeyDown={e => {
          if (e.key === 'Escape' && menuOpen) {
            setMenuOpen(false);
            menuButton.current?.focus();
          }
        }}
      >
        <m.div className="nav-shell" layout={animateLayout} layoutDependency={isPlayground}>
          <m.div layout={animateLayout && 'position'} layoutDependency={isPlayground} className="nav-brand">
            <Brand />
          </m.div>
          <m.div className="nav-right" layout={animateLayout && 'position'} layoutDependency={isPlayground}>
            {desktopNav && (
              <LayoutGroup id={navLayoutGroupId}>
                <nav id="navigation" aria-label="Main">
                  {Object.entries(pages).map(([key, { title, icon }]) => {
                    const isActive = route === key;
                    return (
                      <a
                        key={key}
                        className={'nav-link nav-' + key}
                        href={'#' + key}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => setMenuOpen(false)}
                      >
                        {isActive && (
                          <m.span
                            className="nav-active-pill"
                            layoutId="nav-active-pill"
                            aria-hidden="true"
                            initial={false}
                            transition={animateLayout ? selectionSpring : { duration: 0 }}
                          />
                        )}
                        <span className="nav-link-content">
                          <Icon name={icon} />
                          <span>{title}</span>
                        </span>
                      </a>
                    );
                  })}
                </nav>
              </LayoutGroup>
            )}
            <button
              ref={menuButton}
              className="mobile-menu icon-button"
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
              aria-controls={desktopNav ? 'navigation' : 'mobile-navigation'}
              onClick={() => setMenuOpen(prev => !prev)}
            >
              <HamburgerIcon open={menuOpen} />
            </button>
          </m.div>
        </m.div>
        {!desktopNav && (
          <AnimatePresence initial={false}>
            {menuOpen && (
              <m.div
                key="mobile-nav-drawer"
                id="mobile-navigation"
                className="mobile-nav-drawer"
                initial={animateLayout ? { height: 0, opacity: 0 } : false}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={animateLayout ? layoutSpring : { duration: 0 }}
                style={{ overflow: 'hidden' }}
              >
                <nav id="navigation" aria-label="Main" className="open mobile-nav">
                  {Object.entries(pages).map(([key, { title, icon }]) => {
                    const isActive = route === key;
                    return (
                      <a
                        key={key}
                        className={'nav-link nav-' + key}
                        href={'#' + key}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => setMenuOpen(false)}
                      >
                        <span className="nav-link-content">
                          <Icon name={icon} />
                          <span>{title}</span>
                        </span>
                      </a>
                    );
                  })}
                  <button
                    type="button"
                    className={'nav-link nav-personalize' + (personalizeOpen ? ' is-active' : '')}
                    aria-expanded={personalizeOpen}
                    onClick={() => {
                      setMenuOpen(false);
                      setPersonalizeOpen(true);
                    }}
                  >
                    <span className="nav-link-content">
                      <Icon name="palette" size={18} />
                      <span>Personalize</span>
                    </span>
                  </button>
                </nav>
              </m.div>
            )}
          </AnimatePresence>
        )}
      </m.header>

      {route === 'library' && <Library onInspectComponent={entry => openEntryInPlayground(entry)} />}
      {route === 'playground' && (
        <Playground
          initialHandoff={pendingHandoff}
          onConsumeHandoff={() => setPendingHandoff(null)}
          onFallbackDraftChange={setFallbackDraft}
          prepareReloadRef={preparePlaygroundReload}
        />
      )}
      {route === 'contribute' && <Contribute />}
      {route === 'coffee' && <Coffee />}

      {!isPlayground && (
        <footer>
          <span>Component as Code</span>
          <a href="#contribute">
            Contribute <Icon name="arrow_outward" />
          </a>
        </footer>
      )}

      <dialog
        ref={confirmDialogRef}
        className="icons-modal confirm-template-dialog"
        aria-labelledby="confirm-template-title"
        onCancel={e => {
          e.preventDefault();
          setConfirmTemplateEntry(null);
        }}
        onClick={e => {
          if (e.target === confirmDialogRef.current) setConfirmTemplateEntry(null);
        }}
      >
        {confirmTemplateEntry && (
          <div className="confirm-template-inner">
            <h2 id="confirm-template-title">Replace un-persisted edits?</h2>
            <p>
              Browser storage is unavailable, so your edits to{' '}
              <strong>{fallbackDraft?.project.fileName || 'Untitled'}</strong> could not be saved.
              Opening <strong>{confirmTemplateEntry.name}</strong> will discard them.
            </p>
            <div className="confirm-template-actions">
              <button
                type="button"
                className="workbar-tool-btn"
                onClick={() => setConfirmTemplateEntry(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="export-primary-btn"
                onClick={() => openEntryInPlayground(confirmTemplateEntry, true)}
              >
                Open template
              </button>
            </div>
          </div>
        )}
      </dialog>

      <PersonalizeLauncher
        personalization={personalization}
        open={personalizeOpen}
        onOpenChange={setPersonalizeOpen}
        mobileSheet={!desktopNav}
        returnFocusRef={menuButton}
      />
      <DeploymentUpdate prepareReload={() => {
        if (isPlayground) return preparePlaygroundReload.current
          ? preparePlaygroundReload.current()
          : 'Wait for Playground to finish opening, then try again.';
        if (fallbackDraft?.hasProgress) return 'Return to Playground and save your unsaved edits first.';
      }} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <LazyMotion features={domMax} strict>
    <MotionConfig reducedMotion="user" transition={layoutSpring}><App /></MotionConfig>
  </LazyMotion>,
);
