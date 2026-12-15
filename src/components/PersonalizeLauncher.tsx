import { MaterialLinearProgress } from '../components/MaterialProgress';
import { ReleaseSettings, type Model } from './ReleaseSettings';
import React, { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, m } from 'motion/react';
import { layoutSpring, useLayoutMotion } from '../motion';
import {
  BUILT_IN_PALETTES,
  BUILTIN_PALETTE_IDS,
  getPaletteSwatches,
  type BuiltinPaletteId,
} from '../personalization/palettes';
import {
  generateCustomThemeResult,
  type CustomThemeGenerationResult,
} from '../personalization/customTheme';
import type { CustomThemeDefinition } from '../personalization/schema';
import type { PersonalizationController } from '../theme';
import { Icon } from './Icon';
import type { IconName } from './iconRegistry';
import { ColorSpectrumPicker } from './ColorSpectrumPicker';
import { AnimatedSegmentedControl } from './AnimatedSegmentedControl';

type PanelView = 'browse' | 'custom-editor';
type SeedSlot = 'primary' | 'secondary' | 'tertiary';

const APPEARANCE_OPTIONS: ReadonlyArray<{
  id: 'light' | 'dark' | 'system';
  label: string;
  ariaLabel: string;
  glyph: IconName;
}> = [
  { id: 'light', label: 'Light', ariaLabel: 'Light theme', glyph: 'lightMode' },
  { id: 'dark', label: 'Dark', ariaLabel: 'Dark theme', glyph: 'darkMode' },
  { id: 'system', label: 'System', ariaLabel: 'System theme', glyph: 'contrast' },
];

function PaletteSwatch({
  swatches,
  active = false,
  size = 32,
}: {
  swatches: readonly [string, string, string, string];
  active?: boolean;
  size?: number;
}) {
  const [primary, secondary, tertiary, primaryContainer] = swatches;
  return (
    <span className={'palette-swatch' + (active ? ' is-active' : '')} aria-hidden="true">
      <svg width={size} height={size} viewBox="0 0 36 36">
        <path d="M 18 18 L 0 18 A 18 18 0 0 1 18 0 Z" fill={primary} />
        <path d="M 18 18 L 18 0 A 18 18 0 0 1 36 18 Z" fill={primaryContainer} />
        <path d="M 18 18 L 0 18 A 18 18 0 0 0 18 36 Z" fill={secondary} />
        <path d="M 18 18 L 36 18 A 18 18 0 0 1 18 36 Z" fill={tertiary} />
      </svg>
      {active && (
        <span className="palette-swatch-check">
          <Icon name="check" size={11} />
        </span>
      )}
    </span>
  );
}

export function PersonalizeLauncher({
  releases, showNotes,
  personalization,
  open: controlledOpen,
  onOpenChange,
  mobileSheet = false,
  returnFocusRef,
}: {
  releases: Model;
  showNotes: boolean;
  personalization: PersonalizationController;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  mobileSheet?: boolean;
  returnFocusRef?: React.RefObject<HTMLElement | null>;
}) {
  const {
    preferences,
    resolved,
    setAppearance,
    enableAutoSeason,
    selectBuiltinPalette,
    selectCustomTheme,
    saveCustomTheme,
    deleteCustomTheme,
    resetPersonalization,
    setDraftPreview,
  } = personalization;

  const animateMotion = useLayoutMotion();
  const panelId = useId();
  const fabRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);

  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = typeof controlledOpen === 'boolean';
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = (next: boolean) => {
    if (!isControlled) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const [section,setSection]=useState<'theme'|'settings'>('theme');
  useEffect(()=>{ if(!open || showNotes)setSection(open?'settings':'theme'); },[open,showNotes]);
  const [view, setView] = useState<PanelView>('browse');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [draftName, setDraftName] = useState('Custom Theme');
  const [draftPrimary, setDraftPrimary] = useState('#32628d');
  const [draftSecondary, setDraftSecondary] = useState<string | undefined>(undefined);
  const [draftTertiary, setDraftTertiary] = useState<string | undefined>(undefined);
  const [activeSeedSlot, setActiveSeedSlot] = useState<SeedSlot>('primary');
  const [draftResult, setDraftResult] = useState<CustomThemeGenerationResult | null>(null);
  const [isLoadingGenerator, setIsLoadingGenerator] = useState(false);

  const genSeqRef = useRef(0);
  const isDraggingRef = useRef(false);
  const prevOpenRef = useRef(false);

  const closePanel = (restoreFocus = false) => {
    setDraftPreview(null);
    setView('browse');
    setEditingId(undefined);
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        if (mobileSheet) {
          returnFocusRef?.current?.focus();
        } else {
          fabRef.current?.focus();
        }
      });
    }
  };

  useEffect(() => {
    if (open && mobileSheet && !prevOpenRef.current) {
      requestAnimationFrame(() => panelRef.current?.focus({ preventScroll: true }));
    }
    prevOpenRef.current = open;
  }, [open, mobileSheet]);

  // Close on Escape or outside pointer click while discarding unapplied drafts
  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (document.documentElement.dataset.cacEyedropperActive === 'true') {
        return;
      }
      const target = e.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || fabRef.current?.contains(target)) {
        return;
      }
      setDraftPreview(null);
      setView('browse');
      setEditingId(undefined);
      if (!isControlled) setInternalOpen(false);
      onOpenChange?.(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.documentElement.dataset.cacEyedropperActive === 'true') {
          return;
        }
        e.preventDefault();
        setDraftPreview(null);
        setView('browse');
        setEditingId(undefined);
        if (!isControlled) setInternalOpen(false);
        onOpenChange?.(false);
        requestAnimationFrame(() => {
          if (mobileSheet) {
            returnFocusRef?.current?.focus();
          } else {
            fabRef.current?.focus();
          }
        });
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, setDraftPreview, isControlled, onOpenChange, mobileSheet, returnFocusRef]);

  // Lazy-generate full MD3 custom tokens & apply transient draft preview whenever in custom editor
  useEffect(() => {
    if (!open || view !== 'custom-editor') return;

    const seq = ++genSeqRef.current;
    setIsLoadingGenerator(true);

    generateCustomThemeResult(draftPrimary, draftSecondary, draftTertiary)
      .then(result => {
        if (seq !== genSeqRef.current) return;
        setDraftResult(result);
        setDraftPreview(result.tokens, isDraggingRef.current);
      })
      .finally(() => {
        if (seq === genSeqRef.current) {
          setIsLoadingGenerator(false);
        }
      });
  }, [open, view, draftPrimary, draftSecondary, draftTertiary, setDraftPreview]);

  const startCreateCustom = () => {
    setEditingId(undefined);
    setDraftName(`Custom ${(preferences.customThemes.length + 1).toString()}`);
    setDraftPrimary(resolved.tokens.primary);
    setDraftSecondary(undefined);
    setDraftTertiary(undefined);
    setActiveSeedSlot('primary');
    setDraftResult(null);
    setView('custom-editor');
  };

  const startEditCustom = (theme: CustomThemeDefinition) => {
    setEditingId(theme.id);
    setDraftName(theme.name);
    setDraftPrimary(theme.primarySeed);
    setDraftSecondary(theme.secondarySeed);
    setDraftTertiary(theme.tertiarySeed);
    setActiveSeedSlot('primary');
    setDraftResult(null);
    setView('custom-editor');
  };

  const handleCancelCustom = () => {
    isDraggingRef.current = false;
    setDraftPreview(null);
    setView('browse');
    setEditingId(undefined);
  };

  const handleApplyCustom = async () => {
    isDraggingRef.current = false;
    const result =
      draftResult ??
      (await generateCustomThemeResult(draftPrimary, draftSecondary, draftTertiary));
    saveCustomTheme(
      {
        id: editingId,
        name: draftName,
        primarySeed: draftPrimary,
        secondarySeed: draftSecondary,
        tertiarySeed: draftTertiary,
        tokens: result.tokens,
      },
      true,
    );
    setView('browse');
    setEditingId(undefined);
  };

  const activeSeasonDef = BUILT_IN_PALETTES[resolved.seasonPaletteId];
  const isAtDefaultReset =
    preferences.appearance === 'system' && preferences.paletteMode === 'auto';

  const derivedSecondaryHex =
    draftSecondary ?? draftResult?.derivedSeeds.secondary ?? resolved.tokens.secondary;
  const derivedTertiaryHex =
    draftTertiary ?? draftResult?.derivedSeeds.tertiary ?? resolved.tokens.tertiary;

  const pickerValue =
    activeSeedSlot === 'primary'
      ? draftPrimary
      : activeSeedSlot === 'secondary'
        ? derivedSecondaryHex
        : derivedTertiaryHex;

  const pickerLabel =
    activeSeedSlot === 'primary'
      ? 'Primary seed'
      : activeSeedSlot === 'secondary'
        ? 'Secondary seed'
        : 'Tertiary seed';

  const handleSeedChange = (nextHex: string, meta: { isDragging: boolean }) => {
    isDraggingRef.current = meta.isDragging;
    if (activeSeedSlot === 'primary') {
      setDraftPrimary(nextHex);
    } else if (activeSeedSlot === 'secondary') {
      setDraftSecondary(nextHex);
    } else {
      setDraftTertiary(nextHex);
    }
  };

  const previewTokens = draftResult
    ? draftResult.tokens[resolved.appearance]
    : resolved.tokens;
  const previewContrast = draftResult
    ? resolved.appearance === 'dark'
      ? draftResult.minContrast.dark
      : draftResult.minContrast.light
    : null;

  return (
    <div className={'personalize-root' + (mobileSheet ? ' is-mobile-sheet' : '')}>
      {!mobileSheet && (
        <button
          ref={fabRef}
          type="button"
          className={'personalize-fab' + (open ? ' is-open' : '')}
          aria-label="Personalize theme"
          aria-description={releases.data.verified ? 'Update available' : undefined}
          title={`Personalize theme (${resolved.paletteLabel})`}
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => {
            if (open) {
              closePanel(false);
            } else {
              setOpen(true);
            }
          }}
        >
          <Icon name="palette" />
          {releases.data.verified && <span className="update-dot" aria-hidden="true"/>}
        </button>
      )}

      <AnimatePresence>
        {open && mobileSheet && (
          <m.div
            key="personalize-scrim"
            className="personalize-sheet-scrim"
            aria-hidden="true"
            initial={animateMotion ? { opacity: 0 } : false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={animateMotion ? { duration: 0.18 } : { duration: 0.01 }}
            onClick={() => closePanel(true)}
          />
        )}
        {open && (
          <m.section
            key={mobileSheet ? 'personalize-sheet' : 'personalize-popover'}
            ref={panelRef}
            id={panelId}
            tabIndex={-1}
            className={'personalize-panel' + (mobileSheet ? ' is-sheet' : '')}
            role="dialog"
            aria-modal={mobileSheet || undefined}
            aria-label="Personalize Component as Code"
            initial={
              animateMotion
                ? mobileSheet
                  ? { y: '100%', opacity: 0.65 }
                  : { opacity: 0, scale: 0.9, y: 12 }
                : { opacity: 0 }
            }
            animate={
              animateMotion
                ? mobileSheet
                  ? { y: 0, opacity: 1 }
                  : { opacity: 1, scale: 1, y: 0 }
                : { opacity: 1 }
            }
            exit={
              animateMotion
                ? mobileSheet
                  ? { y: '100%', opacity: 0 }
                  : { opacity: 0, scale: 0.92, y: 8 }
                : { opacity: 0 }
            }
            transition={animateMotion ? layoutSpring : { duration: 0.01 }}
            style={{ transformOrigin: mobileSheet ? 'bottom center' : 'bottom left' }}
          >
            {mobileSheet && <div className="personalize-sheet-handle" aria-hidden="true" />}
            <AnimatePresence mode="wait" initial={false}>
              {view === 'browse' ? (
                <m.div
                  key="browse"
                  className="personalize-view"
                  initial={animateMotion ? { opacity: 0, x: -12 } : { opacity: 0 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={animateMotion ? { opacity: 0, x: -12 } : { opacity: 0 }}
                  transition={animateMotion ? layoutSpring : { duration: 0.01 }}
                >
                  <header className="personalize-head">
                    <AnimatedSegmentedControl<'theme'|'settings'> ariaLabel="Preferences" role="tablist"
                      arrowNavigation tone="primary-container" className="release-tabs"
                      value={section} onChange={setSection}
                      options={[{value:'theme',label:'Theme'},{value:'settings',ariaLabel:'Settings',label:<span className="settings-label">Settings
                        {releases.data.verified && <span className="update-dot" aria-hidden="true"/>}</span>}]} />
                    <button
                      type="button"
                      className="icon-button personalize-close"
                      aria-label="Close personalization panel"
                      title="Close personalization panel"
                      onClick={() => closePanel(true)}
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </header>

                  {section==='settings' ? <ReleaseSettings model={releases} openNotes={showNotes}/> : <>
                  <div className="personalize-body" role="tabpanel" aria-label="Theme">
                    <div className="personalize-block">
                      <span className="personalize-label">Appearance</span>
                      <AnimatedSegmentedControl<'light' | 'dark' | 'system'>
                        ariaLabel="Appearance mode"
                        tone="primary-container"
                        className="appearance-segmented"
                        value={preferences.appearance}
                        onChange={setAppearance}
                        options={APPEARANCE_OPTIONS.map(opt => ({
                          value: opt.id,
                          className: 'appearance-btn',
                          ariaLabel: opt.ariaLabel,
                          label: (
                            <>
                              <Icon name={opt.glyph} size={16} />
                              <span>{opt.label}</span>
                            </>
                          ),
                        }))}
                      />
                    </div>

                    <div className="personalize-block">
                      <span className="personalize-label">Seasonal &amp; Curated Themes</span>
                      <button
                        type="button"
                        className={'auto-season-card' + (resolved.isAutoSeason ? ' is-selected' : '')}
                        aria-pressed={resolved.isAutoSeason}
                        onClick={enableAutoSeason}
                      >
                        <PaletteSwatch
                          swatches={getPaletteSwatches(activeSeasonDef.tokens[resolved.appearance])}
                          active={resolved.isAutoSeason}
                          size={30}
                        />
                        <span className="auto-season-copy">
                          <strong>Auto (Season)</strong>
                          <small>Active season: {resolved.season}</small>
                        </span>
                        <span className="auto-season-badge">{resolved.season}</span>
                      </button>

                      <div className="palette-grid" role="group" aria-label="Built-in themes">
                        {BUILTIN_PALETTE_IDS.map((id: BuiltinPaletteId) => {
                          const def = BUILT_IN_PALETTES[id];
                          const isSelected =
                            resolved.paletteMode === 'builtin' &&
                            resolved.activeBuiltinId === def.id;
                          return (
                            <button
                              key={def.id}
                              type="button"
                              className={'palette-card' + (isSelected ? ' is-selected' : '')}
                              aria-pressed={isSelected}
                              title={def.description}
                              onClick={() => selectBuiltinPalette(def.id)}
                            >
                              <PaletteSwatch
                                swatches={getPaletteSwatches(def.tokens[resolved.appearance])}
                                active={isSelected}
                                size={32}
                              />
                              <span className="palette-name">{def.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="personalize-block">
                      <div className="personalize-row-head">
                        <span className="personalize-label">Custom Themes</span>
                        <button
                          type="button"
                          className="custom-new-btn"
                          aria-label="Create custom theme"
                          onClick={startCreateCustom}
                        >
                          <Icon name="add" size={15} />
                          <span>New</span>
                        </button>
                      </div>

                      {preferences.customThemes.length === 0 ? (
                        <p className="personalize-empty">
                          Build a Material You palette from any seed color.
                        </p>
                      ) : (
                        <ul className="custom-theme-list">
                          {preferences.customThemes.map(theme => {
                            const isSelected =
                              resolved.paletteMode === 'custom' &&
                              resolved.activeCustomTheme?.id === theme.id;
                            return (
                              <li
                                key={theme.id}
                                className={'custom-theme-row' + (isSelected ? ' is-selected' : '')}
                              >
                                <button
                                  type="button"
                                  className="custom-theme-pick"
                                  aria-pressed={isSelected}
                                  onClick={() => selectCustomTheme(theme.id)}
                                >
                                  <PaletteSwatch
                                    swatches={getPaletteSwatches(
                                      theme.tokens[resolved.appearance],
                                    )}
                                    active={isSelected}
                                    size={26}
                                  />
                                  <span>{theme.name}</span>
                                </button>
                                <div className="custom-theme-actions">
                                  <button
                                    type="button"
                                    className="icon-button tiny"
                                    aria-label={`Edit ${theme.name}`}
                                    title={`Edit ${theme.name}`}
                                    onClick={() => startEditCustom(theme)}
                                  >
                                    <Icon name="edit" size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-button tiny danger"
                                    aria-label={`Delete ${theme.name}`}
                                    title={`Delete ${theme.name}`}
                                    onClick={() => deleteCustomTheme(theme.id)}
                                  >
                                    <Icon name="delete" size={15} />
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="personalize-foot">
                    <button
                      type="button"
                      className="reset-personalize-btn"
                      disabled={isAtDefaultReset}
                      onClick={resetPersonalization}
                    >
                      <Icon name="reset" size={16} />
                      <span>Reset Personalization</span>
                    </button>
                  </div>
                  </>}
                </m.div>
              ) : (
                <m.div
                  key="custom-editor"
                  className="personalize-view"
                  initial={animateMotion ? { opacity: 0, x: 14 } : { opacity: 0 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={animateMotion ? { opacity: 0, x: 14 } : { opacity: 0 }}
                  transition={animateMotion ? layoutSpring : { duration: 0.01 }}
                >
                  <header className="personalize-head">
                    <button
                      type="button"
                      className="icon-button personalize-back"
                      aria-label="Back to themes"
                      title="Back to themes"
                      onClick={handleCancelCustom}
                    >
                      <Icon name="arrowBack" size={16} />
                    </button>
                    <div className="personalize-head-title">
                      <h2>{editingId ? 'Edit Custom Theme' : 'Create Custom Theme'}</h2>
                      <p className="personalize-sub">Live Material You preview</p>
                    </div>
                    <button
                      type="button"
                      className="icon-button personalize-close"
                      aria-label="Close personalization panel"
                      title="Close personalization panel"
                      onClick={() => closePanel(true)}
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </header>

                  <div className="personalize-body">
                    <label className="custom-name-field">
                      <span className="personalize-label">Theme name</span>
                      <input
                        type="text"
                        value={draftName}
                        maxLength={40}
                        placeholder="My Palette"
                        onChange={e => setDraftName(e.target.value)}
                      />
                    </label>

                    <div className="seed-tabs" role="tablist" aria-label="Color seeds">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeSeedSlot === 'primary'}
                        className={'seed-tab' + (activeSeedSlot === 'primary' ? ' is-active' : '')}
                        onClick={() => setActiveSeedSlot('primary')}
                      >
                        <span
                          className="seed-tab-dot"
                          style={{ backgroundColor: draftPrimary }}
                        />
                        <span>Primary</span>
                        <small>{draftPrimary}</small>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeSeedSlot === 'secondary'}
                        className={'seed-tab' + (activeSeedSlot === 'secondary' ? ' is-active' : '')}
                        onClick={() => setActiveSeedSlot('secondary')}
                      >
                        <span
                          className="seed-tab-dot"
                          style={{ backgroundColor: derivedSecondaryHex }}
                        />
                        <span>Secondary</span>
                        <small>{draftSecondary ? 'Custom' : 'Auto'}</small>
                      </button>

                      <button
                        type="button"
                        role="tab"
                        aria-selected={activeSeedSlot === 'tertiary'}
                        className={'seed-tab' + (activeSeedSlot === 'tertiary' ? ' is-active' : '')}
                        onClick={() => setActiveSeedSlot('tertiary')}
                      >
                        <span
                          className="seed-tab-dot"
                          style={{ backgroundColor: derivedTertiaryHex }}
                        />
                        <span>Tertiary</span>
                        <small>{draftTertiary ? 'Custom' : 'Auto'}</small>
                      </button>
                    </div>

                    <ColorSpectrumPicker
                      label={pickerLabel}
                      value={pickerValue}
                      isAuto={
                        (activeSeedSlot === 'secondary' && !draftSecondary) ||
                        (activeSeedSlot === 'tertiary' && !draftTertiary)
                      }
                      onResetToAuto={
                        activeSeedSlot === 'secondary'
                          ? () => setDraftSecondary(undefined)
                          : activeSeedSlot === 'tertiary'
                            ? () => setDraftTertiary(undefined)
                            : undefined
                      }
                      onChange={handleSeedChange}
                    />

                    <div className="custom-preview-strip" aria-label="Generated palette preview">
                      <div className="custom-preview-swatches">
                        <span
                          title="Primary"
                          style={{
                            backgroundColor: previewTokens.primary,
                            color: previewTokens.onPrimary,
                          }}
                        >
                          P
                        </span>
                        <span
                          title="Secondary"
                          style={{
                            backgroundColor: previewTokens.secondary,
                            color: previewTokens.onSecondary,
                          }}
                        >
                          S
                        </span>
                        <span
                          title="Tertiary"
                          style={{
                            backgroundColor: previewTokens.tertiary,
                            color: previewTokens.onTertiary,
                          }}
                        >
                          T
                        </span>
                        <span
                          title="Surface container"
                          style={{
                            backgroundColor: previewTokens.surfaceContainerHigh,
                            color: previewTokens.onSurface,
                          }}
                        >
                          Aa
                        </span>
                      </div>
                      <span className="custom-preview-meta">
                        {isLoadingGenerator
                          ? <MaterialLinearProgress label="Generating tones" size={100} />
                          : previewContrast !== null
                            ? `Min contrast ${previewContrast}:1`
                            : 'Material You tonal palette'}
                      </span>
                    </div>
                  </div>

                  <div className="personalize-foot personalize-foot-split">
                    <button
                      type="button"
                      className="custom-cancel-btn"
                      onClick={handleCancelCustom}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="custom-apply-btn"
                      onClick={handleApplyCustom}
                    >
                      Apply
                    </button>
                  </div>
                </m.div>
              )}
            </AnimatePresence>
          </m.section>
        )}
      </AnimatePresence>
    </div>
  );
}
