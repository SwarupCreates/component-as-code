import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  ssr: { noExternal: ['@material/material-color-utilities'] },
});

try {
  const palettesMod = await server.ssrLoadModule('/src/personalization/palettes.ts');
  const schemaMod = await server.ssrLoadModule('/src/personalization/schema.ts');
  const customMod = await server.ssrLoadModule('/src/personalization/customTheme.ts');
  const mathMod = await server.ssrLoadModule('/src/personalization/colorMath.ts');
  const codegenMod = await server.ssrLoadModule('/src/playground/codegen.ts');
  const defaultsMod = await server.ssrLoadModule('/src/playground/defaults.ts');

  const {
    BUILT_IN_PALETTES,
    BUILTIN_PALETTE_IDS,
    PALETTE_CSS_VAR_MAP,
    resolveSeasonForDate,
  } = palettesMod;
  const {
    DEFAULT_PERSONALIZE_PREFERENCES,
    parsePersonalizePreferences,
    readPersonalizePreferences,
    writePersonalizePreferences,
    resolvePersonalizationState,
  } = schemaMod;
  const { generateCustomThemeResult } = customMod;
  const { contrastRatioHex, hexToHsv, hsvToHex, parseHexInput } = mathMod;
  const { generateComponentCode } = codegenMod;
  const { createTiltCardFixture } = defaultsMod;

  // 1. Seasonal mapping for all 12 Northern Hemisphere months
  const expectedByMonth = [
    ['Winter', 'winter'],   // Jan
    ['Winter', 'winter'],   // Feb
    ['Spring', 'spring'],   // Mar
    ['Spring', 'spring'],   // Apr
    ['Spring', 'spring'],   // May
    ['Summer', 'summer'],   // Jun
    ['Summer', 'summer'],   // Jul
    ['Summer', 'summer'],   // Aug
    ['Autumn', 'autumn'],   // Sep
    ['Autumn', 'autumn'],   // Oct
    ['Autumn', 'autumn'],   // Nov
    ['Winter', 'winter'],   // Dec
  ];
  for (let m = 0; m < 12; m += 1) {
    const resolved = resolveSeasonForDate(new Date(2026, m, 15, 12, 0, 0));
    assert.equal(resolved.season, expectedByMonth[m][0], `Month ${m} season`);
    assert.equal(resolved.paletteId, expectedByMonth[m][1], `Month ${m} palette`);
  }

  // 2. First-visit defaults & legacy migration
  const fresh = parsePersonalizePreferences(null, null);
  assert.deepEqual(fresh, DEFAULT_PERSONALIZE_PREFERENCES);
  assert.equal(fresh.appearance, 'system');
  assert.equal(fresh.paletteMode, 'auto');

  const migratedDark = parsePersonalizePreferences(null, 'dark');
  assert.equal(migratedDark.appearance, 'dark');
  assert.equal(migratedDark.paletteMode, 'auto');

  const ignoredBadLegacy = parsePersonalizePreferences(null, 'ultraviolet');
  assert.equal(ignoredBadLegacy.appearance, 'system');

  // 3. Corrupt JSON / tampered storage / blocked Storage resilience
  const corrupt = parsePersonalizePreferences('{not valid json', 'light');
  assert.equal(corrupt.appearance, 'light');
  assert.equal(corrupt.paletteMode, 'auto');

  const wrongVersion = parsePersonalizePreferences(JSON.stringify({ version: 99, appearance: 'dark' }));
  assert.equal(wrongVersion.paletteMode, 'auto');

  const brokenCustomRef = parsePersonalizePreferences(
    JSON.stringify({
      version: 1,
      appearance: 'dark',
      paletteMode: 'custom',
      selectedBuiltinId: 'winter',
      selectedCustomId: 'missing-id',
      customThemes: [{ id: 'bad', name: 'Bad', primarySeed: 'not-hex', tokens: {} }],
    }),
  );
  assert.equal(brokenCustomRef.paletteMode, 'auto');
  assert.equal(brokenCustomRef.customThemes.length, 0);

  const throwingStorage = {
    getItem() {
      throw new DOMException('Blocked', 'SecurityError');
    },
    setItem() {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    },
  };
  assert.deepEqual(readPersonalizePreferences(throwingStorage), DEFAULT_PERSONALIZE_PREFERENCES);
  assert.equal(writePersonalizePreferences(DEFAULT_PERSONALIZE_PREFERENCES, throwingStorage), false);

  // 4. Auto mode does NOT mutate selectedBuiltinId; date boundaries switch season immediately
  const autoPrefs = {
    ...DEFAULT_PERSONALIZE_PREFERENCES,
    appearance: 'system',
    paletteMode: 'auto',
    selectedBuiltinId: 'midnight',
  };
  const winterResolved = resolvePersonalizationState(autoPrefs, new Date(2026, 11, 1), false);
  const springResolved = resolvePersonalizationState(autoPrefs, new Date(2026, 2, 1), true);
  assert.equal(winterResolved.paletteId, 'winter');
  assert.equal(winterResolved.appearance, 'light');
  assert.equal(springResolved.paletteId, 'spring');
  assert.equal(springResolved.appearance, 'dark');
  assert.equal(autoPrefs.selectedBuiltinId, 'midnight');

  // Manual override suppresses auto season until auto re-enabled
  const manualPrefs = { ...autoPrefs, paletteMode: 'builtin', selectedBuiltinId: 'blossom' };
  const manualResolved = resolvePersonalizationState(manualPrefs, new Date(2026, 11, 1), false);
  assert.equal(manualResolved.paletteId, 'blossom');
  assert.equal(manualResolved.isAutoSeason, false);

  // 5. All 6 built-in palettes verified for full token keys & WCAG contrast (>= 4.5:1)
  const contrastPairs = [
    ['primary', 'onPrimary'],
    ['primaryContainer', 'onPrimaryContainer'],
    ['secondary', 'onSecondary'],
    ['secondaryContainer', 'onSecondaryContainer'],
    ['tertiary', 'onTertiary'],
    ['tertiaryContainer', 'onTertiaryContainer'],
    ['error', 'onError'],
    ['errorContainer', 'onErrorContainer'],
    ['surface', 'onSurface'],
    ['surfaceContainerHigh', 'onSurfaceVariant'],
    ['inverseSurface', 'inverseOnSurface'],
  ];

  for (const id of BUILTIN_PALETTE_IDS) {
    const def = BUILT_IN_PALETTES[id];
    for (const mode of ['light', 'dark']) {
      const tokens = def.tokens[mode];
      for (const [key] of PALETTE_CSS_VAR_MAP) {
        assert.ok(typeof tokens[key] === 'string' && tokens[key].length > 0, `${id}.${mode}.${key}`);
      }
      for (const [a, b] of contrastPairs) {
        const ratio = contrastRatioHex(tokens[a], tokens[b]);
        assert.ok(ratio >= 4.5, `${id}.${mode} ${a}/${b} contrast too low: ${ratio}`);
      }
    }
  }

  // 6. Lazy custom Material You generation & edge seeds contrast
  const seedCases = [
    ['#2563eb', undefined, undefined],
    ['#e11d48', '#0f766e', '#ca8a04'],
    ['#fef08a', undefined, undefined],
    ['#090d16', '#7c3aed', undefined],
    ['#ffffff', undefined, undefined],
  ];
  for (const [primary, secondary, tertiary] of seedCases) {
    const res = await generateCustomThemeResult(primary, secondary, tertiary);
    assert.ok(res.minContrast.light >= 4.5, `Custom ${primary} light minContrast ${res.minContrast.light}`);
    assert.ok(res.minContrast.dark >= 4.5, `Custom ${primary} dark minContrast ${res.minContrast.dark}`);
    for (const mode of ['light', 'dark']) {
      for (const [key] of PALETTE_CSS_VAR_MAP) {
        assert.ok(typeof res.tokens[mode][key] === 'string' && res.tokens[mode][key].length > 0);
      }
    }
  }

  // 7. Color math roundtrip & hex parser validation
  for (const hex of ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#963d22', '#32628d']) {
    const hsv = hexToHsv(hex);
    assert.equal(hsvToHex(hsv.h, hsv.s, hsv.v), hex, `HSV roundtrip failed for ${hex}`);
  }
  assert.equal(parseHexInput('3b82f6'), '#3b82f6');
  assert.equal(parseHexInput('#F0A'), '#ff00aa');
  assert.equal(parseHexInput('not-hex'), null);

  // 8. Export isolation: user authored code must remain byte-for-byte independent of app palette
  const project = createTiltCardFixture();
  const out = generateComponentCode({ ...project, motionEngine: 'framer-motion' }, 'tsx');
  assert.ok(out.code.length > 100);
  assert.ok(!out.code.includes('--md-sys-color-'));
  assert.ok(!out.code.includes('cac.personalize'));

  console.log('Passed: Batch 5 Personalize schema, seasons, WCAG contrast, custom seeds, math & export isolation.');
} finally {
  await server.close();
}
