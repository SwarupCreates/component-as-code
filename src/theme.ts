import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyPaletteTokensToElement,
  type BuiltinPaletteId,
  type PaletteTokenPair,
} from './personalization/palettes';
import {
  LEGACY_THEME_STORAGE_KEY,
  PERSONALIZE_STORAGE_KEY,
} from './personalization/palettes';
import {
  DEFAULT_PERSONALIZE_PREFERENCES,
  readPersonalizePreferences,
  resolvePersonalizationState,
  writePersonalizePreferences,
  type AppearanceMode,
  type CustomThemeDefinition,
  type PersonalizePreferencesV1,
  type ResolvedAppearance,
  type ResolvedPersonalization,
} from './personalization/schema';

export type ThemePreference = AppearanceMode;
export type ResolvedTheme = ResolvedAppearance;
export const THEME_STORAGE_KEY = LEGACY_THEME_STORAGE_KEY;

export function getSystemTheme(): ResolvedAppearance {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export type SaveCustomThemeInput = {
  id?: string;
  name: string;
  primarySeed: string;
  secondarySeed?: string;
  tertiarySeed?: string;
  tokens: PaletteTokenPair;
};

export type PersonalizationController = {
  preferences: PersonalizePreferencesV1;
  resolved: ResolvedPersonalization;
  isPreviewingDraft: boolean;
  setAppearance: (appearance: AppearanceMode) => void;
  enableAutoSeason: () => void;
  selectBuiltinPalette: (id: BuiltinPaletteId) => void;
  selectCustomTheme: (id: string) => void;
  saveCustomTheme: (input: SaveCustomThemeInput, activate?: boolean) => CustomThemeDefinition;
  deleteCustomTheme: (id: string) => void;
  resetPersonalization: () => void;
  setDraftPreview: (tokens: PaletteTokenPair | null, isDragging?: boolean) => void;
  refreshSeasonNow: () => void;
};

export function usePersonalization(): PersonalizationController {
  const [preferences, setPreferences] = useState<PersonalizePreferencesV1>(() =>
    readPersonalizePreferences(),
  );
  const [systemDark, setSystemDark] = useState<boolean>(() => getSystemTheme() === 'dark');
  const [seasonDate, setSeasonDate] = useState<Date>(() => new Date());
  const [draftPreview, setDraftPreviewState] = useState<{
    tokens: PaletteTokenPair;
    isDragging: boolean;
  } | null>(null);

  const hasAppliedOnceRef = useRef(false);
  const prevCommittedSignatureRef = useRef<string>('');
  const transitionTimerRef = useRef<number | null>(null);

  const resolved = useMemo(
    () => resolvePersonalizationState(preferences, seasonDate, systemDark),
    [preferences, seasonDate, systemDark],
  );

  const commitPreferences = useCallback(
    (updater: (prev: PersonalizePreferencesV1) => PersonalizePreferencesV1) => {
      setPreferences(prev => {
        const next = updater(prev);
        writePersonalizePreferences(next);
        return next;
      });
    },
    [],
  );

  // Migrate legacy cac-theme-preference on mount if present without v1 key
  useEffect(() => {
    try {
      const storage = window.localStorage;
      const hasV1 = storage.getItem(PERSONALIZE_STORAGE_KEY);
      const legacy = storage.getItem(LEGACY_THEME_STORAGE_KEY);
      if (!hasV1 && (legacy === 'light' || legacy === 'dark' || legacy === 'system')) {
        writePersonalizePreferences(preferences, storage);
      }
    } catch {
      /* Storage may be unavailable or restricted. */
    }
    // Run once on mount for one-time legacy key migration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen to OS light/dark preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const syncSystem = () => setSystemDark(media.matches);
    syncSystem();
    media.addEventListener('change', syncSystem);
    return () => media.removeEventListener('change', syncSystem);
  }, []);

  const refreshSeasonNow = useCallback(() => {
    setSeasonDate(new Date());
  }, []);

  // Reevaluate seasonal state on focus, visibility change, and local midnight rollover
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    let midnightTimer: number | null = null;

    const scheduleMidnight = () => {
      if (midnightTimer !== null) {
        window.clearTimeout(midnightTimer);
      }
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
      );
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
      midnightTimer = window.setTimeout(() => {
        setSeasonDate(new Date());
        scheduleMidnight();
      }, delayMs);
    };

    const onFocus = () => setSeasonDate(new Date());
    const onVisibility = () => {
      if (!document.hidden) setSeasonDate(new Date());
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    scheduleMidnight();

    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
      if (midnightTimer !== null) {
        window.clearTimeout(midnightTimer);
      }
    };
  }, []);

  // Apply committed tokens or transient draft tokens to :root
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const committedSignature = `${resolved.appearance}:${resolved.paletteId}:${resolved.paletteMode}`;

    if (draftPreview) {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
        transitionTimerRef.current = null;
      }
      root.classList.remove('is-theme-transitioning');
      root.classList.toggle('is-theme-dragging', draftPreview.isDragging);
      applyPaletteTokensToElement(
        root,
        resolved.appearance,
        draftPreview.tokens[resolved.appearance],
        'custom-draft',
        resolved.appearanceMode,
      );
      prevCommittedSignatureRef.current = committedSignature;
      return;
    }

    root.classList.remove('is-theme-dragging');

    const shouldTransition =
      hasAppliedOnceRef.current &&
      prevCommittedSignatureRef.current !== committedSignature &&
      !prefersReducedMotion();

    if (shouldTransition) {
      root.classList.add('is-theme-transitioning');
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      transitionTimerRef.current = window.setTimeout(() => {
        root.classList.remove('is-theme-transitioning');
        transitionTimerRef.current = null;
      }, 280);
    }

    applyPaletteTokensToElement(
      root,
      resolved.appearance,
      resolved.tokens,
      resolved.paletteId,
      resolved.appearanceMode,
    );

    hasAppliedOnceRef.current = true;
    prevCommittedSignatureRef.current = committedSignature;
  }, [resolved, draftPreview]);

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
    };
  }, []);

  const setAppearance = useCallback(
    (appearance: AppearanceMode) => {
      commitPreferences(prev => ({ ...prev, appearance }));
    },
    [commitPreferences],
  );

  const enableAutoSeason = useCallback(() => {
    setDraftPreviewState(null);
    setSeasonDate(new Date());
    commitPreferences(prev => ({
      ...prev,
      paletteMode: 'auto',
      selectedCustomId: undefined,
    }));
  }, [commitPreferences]);

  const selectBuiltinPalette = useCallback(
    (id: BuiltinPaletteId) => {
      setDraftPreviewState(null);
      commitPreferences(prev => ({
        ...prev,
        paletteMode: 'builtin',
        selectedBuiltinId: id,
        selectedCustomId: undefined,
      }));
    },
    [commitPreferences],
  );

  const selectCustomTheme = useCallback(
    (id: string) => {
      setDraftPreviewState(null);
      commitPreferences(prev => {
        if (!prev.customThemes.some(theme => theme.id === id)) return prev;
        return {
          ...prev,
          paletteMode: 'custom',
          selectedCustomId: id,
        };
      });
    },
    [commitPreferences],
  );

  const saveCustomTheme = useCallback(
    (input: SaveCustomThemeInput, activate = true): CustomThemeDefinition => {
      setDraftPreviewState(null);
      const id =
        input.id?.trim() ||
        `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const name = (input.name.trim() || 'Custom Theme').slice(0, 40);
      const nextTheme: CustomThemeDefinition = {
        id,
        name,
        primarySeed: input.primarySeed,
        ...(input.secondarySeed ? { secondarySeed: input.secondarySeed } : {}),
        ...(input.tertiarySeed ? { tertiarySeed: input.tertiarySeed } : {}),
        tokens: input.tokens,
        updatedAt: Date.now(),
      };

      commitPreferences(prev => {
        const exists = prev.customThemes.some(item => item.id === id);
        const customThemes = exists
          ? prev.customThemes.map(item => (item.id === id ? nextTheme : item))
          : [...prev.customThemes, nextTheme].slice(-24);
        return {
          ...prev,
          customThemes,
          ...(activate ? { paletteMode: 'custom' as const, selectedCustomId: id } : {}),
        };
      });

      return nextTheme;
    },
    [commitPreferences],
  );

  const deleteCustomTheme = useCallback(
    (id: string) => {
      setDraftPreviewState(null);
      commitPreferences(prev => {
        const customThemes = prev.customThemes.filter(item => item.id !== id);
        const deletingActive = prev.paletteMode === 'custom' && prev.selectedCustomId === id;
        return {
          ...prev,
          customThemes,
          ...(deletingActive
            ? {
                paletteMode: 'auto' as const,
                selectedCustomId: undefined,
              }
            : {}),
        };
      });
    },
    [commitPreferences],
  );

  const resetPersonalization = useCallback(() => {
    setDraftPreviewState(null);
    setSeasonDate(new Date());
    commitPreferences(prev => ({
      ...DEFAULT_PERSONALIZE_PREFERENCES,
      customThemes: prev.customThemes,
    }));
  }, [commitPreferences]);

  const setDraftPreview = useCallback(
    (tokens: PaletteTokenPair | null, isDragging = false) => {
      if (!tokens) {
        setDraftPreviewState(null);
        return;
      }
      setDraftPreviewState({ tokens, isDragging });
    },
    [],
  );

  return {
    preferences,
    resolved,
    isPreviewingDraft: Boolean(draftPreview),
    setAppearance,
    enableAutoSeason,
    selectBuiltinPalette,
    selectCustomTheme,
    saveCustomTheme,
    deleteCustomTheme,
    resetPersonalization,
    setDraftPreview,
    refreshSeasonNow,
  };
}
