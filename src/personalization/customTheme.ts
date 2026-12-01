import { normalizeHex } from '../playground/types';
import { contrastRatioHex, hexToRgb } from './colorMath';
import type { PaletteTokenMap, PaletteTokenPair } from './palettes';

type MaterialColorUtilitiesModule = typeof import('@material/material-color-utilities');

export type CustomThemeGenerationResult = {
  tokens: PaletteTokenPair;
  derivedSeeds: {
    primary: string;
    secondary: string;
    tertiary: string;
  };
  minContrast: {
    light: number;
    dark: number;
  };
};

let colorUtilsPromise: Promise<MaterialColorUtilitiesModule> | null = null;

export function loadColorUtilities(): Promise<MaterialColorUtilitiesModule> {
  colorUtilsPromise ??= import('@material/material-color-utilities').catch(error => {
    colorUtilsPromise = null;
    throw error;
  });
  return colorUtilsPromise;
}

function minTokenPairContrast(tokens: PaletteTokenMap): number {
  const pairs: ReadonlyArray<readonly [string, string]> = [
    [tokens.primary, tokens.onPrimary],
    [tokens.primaryContainer, tokens.onPrimaryContainer],
    [tokens.secondary, tokens.onSecondary],
    [tokens.secondaryContainer, tokens.onSecondaryContainer],
    [tokens.tertiary, tokens.onTertiary],
    [tokens.tertiaryContainer, tokens.onTertiaryContainer],
    [tokens.error, tokens.onError],
    [tokens.errorContainer, tokens.onErrorContainer],
    [tokens.surface, tokens.onSurface],
    [tokens.surfaceContainerHigh, tokens.onSurfaceVariant],
    [tokens.inverseSurface, tokens.inverseOnSurface],
  ];
  return Math.min(...pairs.map(([a, b]) => contrastRatioHex(a, b)));
}

export async function generateCustomThemeResult(
  primarySeed: string,
  secondarySeed?: string,
  tertiarySeed?: string,
): Promise<CustomThemeGenerationResult> {
  const utils = await loadColorUtilities();
  const {
    argbFromHex,
    hexFromArgb,
    Hct,
    TonalPalette,
    DynamicScheme,
    SchemeTonalSpot,
    MaterialDynamicColors,
    Variant,
  } = utils;

  const safePrimary = normalizeHex(primarySeed, '#963d22');
  const primaryHct = Hct.fromInt(argbFromHex(safePrimary));
  const baseLight = new SchemeTonalSpot(primaryHct, false, 0);

  const safeSecondary = secondarySeed ? normalizeHex(secondarySeed, '') : '';
  const safeTertiary = tertiarySeed ? normalizeHex(tertiarySeed, '') : '';

  const secondaryPalette = safeSecondary
    ? TonalPalette.fromHct(Hct.fromInt(argbFromHex(safeSecondary)))
    : baseLight.secondaryPalette;

  const tertiaryPalette = safeTertiary
    ? TonalPalette.fromHct(Hct.fromInt(argbFromHex(safeTertiary)))
    : baseLight.tertiaryPalette;

  const mdc = new MaterialDynamicColors();

  const buildModeTokens = (isDark: boolean): PaletteTokenMap => {
    const scheme = new DynamicScheme({
      sourceColorHct: primaryHct,
      variant: Variant.TONAL_SPOT,
      contrastLevel: 0,
      isDark,
      primaryPalette: baseLight.primaryPalette,
      secondaryPalette,
      tertiaryPalette,
      neutralPalette: baseLight.neutralPalette,
      neutralVariantPalette: baseLight.neutralVariantPalette,
      errorPalette: baseLight.errorPalette,
    });

    const pick = (role: ReturnType<typeof mdc.primary>) =>
      hexFromArgb(role.getArgb(scheme));

    const surface = pick(mdc.surface());
    const surfaceRgb = hexToRgb(surface);
    const surfaceContainerLowest = pick(mdc.surfaceContainerLowest());
    const lowestRgb = hexToRgb(surfaceContainerLowest);
    const tertiaryContainer = pick(mdc.tertiaryContainer());
    const secondaryContainer = pick(mdc.secondaryContainer());
    const surfaceContainerHigh = pick(mdc.surfaceContainerHigh());

    return {
      primary: pick(mdc.primary()),
      onPrimary: pick(mdc.onPrimary()),
      primaryContainer: pick(mdc.primaryContainer()),
      onPrimaryContainer: pick(mdc.onPrimaryContainer()),
      secondary: pick(mdc.secondary()),
      onSecondary: pick(mdc.onSecondary()),
      secondaryContainer,
      onSecondaryContainer: pick(mdc.onSecondaryContainer()),
      tertiary: pick(mdc.tertiary()),
      onTertiary: pick(mdc.onTertiary()),
      tertiaryContainer,
      onTertiaryContainer: pick(mdc.onTertiaryContainer()),
      error: pick(mdc.error()),
      onError: pick(mdc.onError()),
      errorContainer: pick(mdc.errorContainer()),
      onErrorContainer: pick(mdc.onErrorContainer()),
      surface,
      onSurface: pick(mdc.onSurface()),
      onSurfaceVariant: pick(mdc.onSurfaceVariant()),
      surfaceContainerLowest,
      surfaceContainerLow: pick(mdc.surfaceContainerLow()),
      surfaceContainer: pick(mdc.surfaceContainer()),
      surfaceContainerHigh,
      surfaceContainerHighest: pick(mdc.surfaceContainerHighest()),
      outline: pick(mdc.outline()),
      outlineVariant: pick(mdc.outlineVariant()),
      inverseSurface: pick(mdc.inverseSurface()),
      inverseOnSurface: pick(mdc.inverseOnSurface()),
      inversePrimary: pick(mdc.inversePrimary()),
      accent: hexFromArgb(scheme.primaryPalette.tone(isDark ? 72 : 56)),
      heroBg: isDark ? pick(mdc.surfaceContainer()) : secondaryContainer,
      heroDot: hexFromArgb(scheme.neutralVariantPalette.tone(isDark ? 36 : 72)),
      heroCopy: pick(mdc.onSurfaceVariant()),
      topbarBg: `rgba(${surfaceRgb.r}, ${surfaceRgb.g}, ${surfaceRgb.b}, 0.84)`,
      primaryHover: hexFromArgb(scheme.neutralPalette.tone(isDark ? 84 : 22)),
      hudBg: `rgba(${lowestRgb.r}, ${lowestRgb.g}, ${lowestRgb.b}, 0.9)`,
      hoverOverlay: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(34, 35, 30, 0.06)',
      badgeActiveBg: isDark ? 'rgba(0, 0, 0, 0.28)' : 'rgba(255, 255, 255, 0.55)',
      communityContribBg: tertiaryContainer,
      communitySupportBg: isDark ? pick(mdc.primaryContainer()) : surfaceContainerHigh,
      dialogShadow: isDark ? '0 1.2rem 4rem #00000080' : '0 1rem 4rem #17160f35',
    };
  };

  const light = buildModeTokens(false);
  const dark = buildModeTokens(true);

  return {
    tokens: { light, dark },
    derivedSeeds: {
      primary: safePrimary,
      secondary: safeSecondary || hexFromArgb(baseLight.secondaryPalette.tone(40)),
      tertiary: safeTertiary || hexFromArgb(baseLight.tertiaryPalette.tone(40)),
    },
    minContrast: {
      light: minTokenPairContrast(light),
      dark: minTokenPairContrast(dark),
    },
  };
}
