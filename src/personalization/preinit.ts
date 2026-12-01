import { applyPaletteTokensToElement } from './palettes';
import { readPersonalizePreferences, resolvePersonalizationState } from './schema';

(function initCacPersonalization() {
  try {
    const prefs = readPersonalizePreferences();
    const systemDark = Boolean(
      typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches,
    );
    const resolved = resolvePersonalizationState(prefs, new Date(), systemDark);
    applyPaletteTokensToElement(
      document.documentElement,
      resolved.appearance,
      resolved.tokens,
      resolved.paletteId,
      resolved.appearanceMode,
    );
  } catch {
    // Preserve static light tokens when browser APIs are restricted.
  }
})();
