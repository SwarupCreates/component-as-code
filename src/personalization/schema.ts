import { normalizeHex } from '../playground/types';
import {
  BUILT_IN_PALETTES,
  LEGACY_THEME_STORAGE_KEY,
  PALETTE_CSS_VAR_MAP,
  PERSONALIZE_STORAGE_KEY,
  resolveSeasonForDate,
  type BuiltinPaletteId,
  type PaletteTokenMap,
  type PaletteTokenPair,
  type SeasonName,
} from './palettes';

export type AppearanceMode = 'system' | 'light' | 'dark';
export type ResolvedAppearance = 'light' | 'dark';
export type PaletteMode = 'auto' | 'builtin' | 'custom';

export type CustomThemeDefinition = {
  id: string;
  name: string;
  primarySeed: string;
  secondarySeed?: string;
  tertiarySeed?: string;
  tokens: PaletteTokenPair;
  updatedAt: number;
};

export type PersonalizePreferencesV1 = {
  version: 1;
  appearance: AppearanceMode;
  paletteMode: PaletteMode;
  selectedBuiltinId: BuiltinPaletteId;
  selectedCustomId?: string;
  customThemes: CustomThemeDefinition[];
};

export type ResolvedPersonalization = {
  appearance: ResolvedAppearance;
  appearanceMode: AppearanceMode;
  paletteMode: PaletteMode;
  isAutoSeason: boolean;
  season: SeasonName;
  seasonPaletteId: BuiltinPaletteId;
  activeBuiltinId: BuiltinPaletteId | null;
  activeCustomTheme: CustomThemeDefinition | null;
  paletteId: string;
  paletteLabel: string;
  tokens: PaletteTokenMap;
  tokenPair: PaletteTokenPair;
};

export const DEFAULT_PERSONALIZE_PREFERENCES: PersonalizePreferencesV1 = {
  version: 1,
  appearance: 'system',
  paletteMode: 'auto',
  selectedBuiltinId: 'autumn',
  customThemes: [],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBuiltinPaletteId(value: unknown): value is BuiltinPaletteId {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(BUILT_IN_PALETTES, value)
  );
}

function isAppearanceMode(value: unknown): value is AppearanceMode {
  return value === 'system' || value === 'light' || value === 'dark';
}

function isValidHex6(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function sanitizeTokenMap(value: unknown): PaletteTokenMap | null {
  if (!isRecord(value)) return null;
  const out: Partial<PaletteTokenMap> = {};
  for (const [key] of PALETTE_CSS_VAR_MAP) {
    const raw = value[key];
    if (typeof raw !== 'string' || raw.trim().length === 0) {
      return null;
    }
    out[key] = raw.trim();
  }
  return out as PaletteTokenMap;
}

export function sanitizeCustomThemeDefinition(value: unknown): CustomThemeDefinition | null {
  if (!isRecord(value)) return null;
  const id = typeof value.id === 'string' ? value.id.trim() : '';
  if (!id || id.length > 64) return null;

  const rawPrimary = isValidHex6(value.primarySeed) ? normalizeHex(value.primarySeed, '') : '';
  if (!rawPrimary) return null;

  const tokensRaw = value.tokens;
  if (!isRecord(tokensRaw)) return null;
  const light = sanitizeTokenMap(tokensRaw.light);
  const dark = sanitizeTokenMap(tokensRaw.dark);
  if (!light || !dark) return null;

  const rawName = typeof value.name === 'string' ? value.name.trim() : '';
  const name = (rawName || 'Custom Theme').slice(0, 40);

  const secondarySeed = isValidHex6(value.secondarySeed)
    ? normalizeHex(value.secondarySeed, '')
    : undefined;
  const tertiarySeed = isValidHex6(value.tertiarySeed)
    ? normalizeHex(value.tertiarySeed, '')
    : undefined;

  const updatedAt =
    typeof value.updatedAt === 'number' && Number.isFinite(value.updatedAt) && value.updatedAt > 0
      ? value.updatedAt
      : 0;

  return {
    id,
    name,
    primarySeed: rawPrimary,
    ...(secondarySeed ? { secondarySeed } : {}),
    ...(tertiarySeed ? { tertiarySeed } : {}),
    tokens: { light, dark },
    updatedAt,
  };
}

export function parsePersonalizePreferences(
  raw: string | null | undefined,
  legacyRaw?: string | null,
): PersonalizePreferencesV1 {
  const migratedAppearance: AppearanceMode = isAppearanceMode(legacyRaw)
    ? legacyRaw
    : DEFAULT_PERSONALIZE_PREFERENCES.appearance;

  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return {
      ...DEFAULT_PERSONALIZE_PREFERENCES,
      appearance: migratedAppearance,
      customThemes: [],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ...DEFAULT_PERSONALIZE_PREFERENCES,
      appearance: migratedAppearance,
      customThemes: [],
    };
  }

  if (!isRecord(parsed) || parsed.version !== 1) {
    return {
      ...DEFAULT_PERSONALIZE_PREFERENCES,
      appearance: migratedAppearance,
      customThemes: [],
    };
  }

  const appearance = isAppearanceMode(parsed.appearance)
    ? parsed.appearance
    : migratedAppearance;

  const selectedBuiltinId = isBuiltinPaletteId(parsed.selectedBuiltinId)
    ? parsed.selectedBuiltinId
    : DEFAULT_PERSONALIZE_PREFERENCES.selectedBuiltinId;

  const customThemes: CustomThemeDefinition[] = [];
  const seenIds = new Set<string>();
  if (Array.isArray(parsed.customThemes)) {
    for (const item of parsed.customThemes) {
      const sanitized = sanitizeCustomThemeDefinition(item);
      if (sanitized && !seenIds.has(sanitized.id)) {
        seenIds.add(sanitized.id);
        customThemes.push(sanitized);
      }
      if (customThemes.length >= 24) break;
    }
  }

  const rawSelectedCustomId =
    typeof parsed.selectedCustomId === 'string' ? parsed.selectedCustomId.trim() : undefined;
  const hasSelectedCustom = Boolean(
    rawSelectedCustomId && customThemes.some(theme => theme.id === rawSelectedCustomId),
  );

  let paletteMode: PaletteMode = 'auto';
  if (parsed.paletteMode === 'builtin') {
    paletteMode = 'builtin';
  } else if (parsed.paletteMode === 'custom' && hasSelectedCustom) {
    paletteMode = 'custom';
  }

  return {
    version: 1,
    appearance,
    paletteMode,
    selectedBuiltinId,
    ...(hasSelectedCustom && rawSelectedCustomId ? { selectedCustomId: rawSelectedCustomId } : {}),
    customThemes,
  };
}

export function readPersonalizePreferences(
  storage: Pick<Storage, 'getItem'> | null | undefined =
    typeof window !== 'undefined' ? safeGetStorage() : null,
): PersonalizePreferencesV1 {
  if (!storage) {
    return { ...DEFAULT_PERSONALIZE_PREFERENCES, customThemes: [] };
  }
  let raw: string | null = null;
  let legacyRaw: string | null = null;
  try {
    raw = storage.getItem(PERSONALIZE_STORAGE_KEY);
    if (!raw) {
      legacyRaw = storage.getItem(LEGACY_THEME_STORAGE_KEY);
    }
  } catch {
    return { ...DEFAULT_PERSONALIZE_PREFERENCES, customThemes: [] };
  }
  return parsePersonalizePreferences(raw, legacyRaw);
}

export function writePersonalizePreferences(
  prefs: PersonalizePreferencesV1,
  storage: Pick<Storage, 'setItem'> | null | undefined =
    typeof window !== 'undefined' ? safeGetStorage() : null,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PERSONALIZE_STORAGE_KEY, JSON.stringify(prefs));
    storage.setItem(LEGACY_THEME_STORAGE_KEY, prefs.appearance);
    return true;
  } catch {
    return false;
  }
}

function safeGetStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function resolvePersonalizationState(
  prefs: PersonalizePreferencesV1,
  date: Date = new Date(),
  systemDark: boolean = false,
): ResolvedPersonalization {
  const appearance: ResolvedAppearance =
    prefs.appearance === 'system' ? (systemDark ? 'dark' : 'light') : prefs.appearance;

  const { season, paletteId: seasonPaletteId } = resolveSeasonForDate(date);

  if (prefs.paletteMode === 'custom' && prefs.selectedCustomId) {
    const custom = prefs.customThemes.find(item => item.id === prefs.selectedCustomId) ?? null;
    if (custom) {
      return {
        appearance,
        appearanceMode: prefs.appearance,
        paletteMode: 'custom',
        isAutoSeason: false,
        season,
        seasonPaletteId,
        activeBuiltinId: null,
        activeCustomTheme: custom,
        paletteId: `custom:${custom.id}`,
        paletteLabel: custom.name,
        tokens: custom.tokens[appearance],
        tokenPair: custom.tokens,
      };
    }
  }

  if (prefs.paletteMode === 'builtin') {
    const def = BUILT_IN_PALETTES[prefs.selectedBuiltinId] ?? BUILT_IN_PALETTES.autumn;
    return {
      appearance,
      appearanceMode: prefs.appearance,
      paletteMode: 'builtin',
      isAutoSeason: false,
      season,
      seasonPaletteId,
      activeBuiltinId: def.id,
      activeCustomTheme: null,
      paletteId: def.id,
      paletteLabel: def.label,
      tokens: def.tokens[appearance],
      tokenPair: def.tokens,
    };
  }

  const seasonDef = BUILT_IN_PALETTES[seasonPaletteId];
  return {
    appearance,
    appearanceMode: prefs.appearance,
    paletteMode: 'auto',
    isAutoSeason: true,
    season,
    seasonPaletteId,
    activeBuiltinId: seasonDef.id,
    activeCustomTheme: null,
    paletteId: seasonDef.id,
    paletteLabel: `Auto (${seasonDef.label})`,
    tokens: seasonDef.tokens[appearance],
    tokenPair: seasonDef.tokens,
  };
}
