import { createZipArchive, type ZipEntryInput } from './zip';
import { localFontCss, validLocalFontPayload, type LocalFontDependency } from './localFontExport';

export type StarterZipSource = {
  componentName: string;
  fileName: string;
  code: string;
  fontStylesheets?: readonly string[];
  localFonts?: readonly LocalFontDependency[];
  dependencies?: Readonly<Record<string, string>>;
};

export type StarterZipOptions = {
  exportStyle?: 'named' | 'default';
  extraDependencies?: Record<string, string>;
  licensedFontBytes?: ReadonlyMap<string, ArrayBuffer>;
};

import { mobile, saveMobile } from '../mobile';

export async function triggerBlobDownload(blob: Blob, filename: string) {
  if (mobile) return saveMobile(blob,filename);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function starterFontStylesheets(fontStylesheets: readonly string[] = []): string {
  const links: string[] = [];
  for (const raw of new Set(fontStylesheets)) {
    let url: URL;
    try { url = new URL(raw); } catch { continue; }
    if (url.protocol !== 'https:' || url.hostname !== 'fonts.googleapis.com' || url.port ||
      url.pathname !== '/css2' || url.username || url.password || url.hash ||
      [...url.searchParams.keys()].some(key => key !== 'family' && key !== 'display') ||
      !url.searchParams.has('family') || url.searchParams.get('display') !== 'swap') continue;
    const href = url.href.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    links.push('    <link rel="stylesheet" referrerpolicy="no-referrer" href="' + href + '" />\\n');
  }
  return links.join('');
}

export function createStarterZip(
  exported: StarterZipSource,
  format: 'tsx' | 'jsx',
  options?: StarterZipOptions,
): Uint8Array<ArrayBuffer> {
  const isTs = format === 'tsx';
  const compName = exported.componentName;
  const ext = format;
  const exportStyle = options?.exportStyle ?? 'named';
  const runtimeDependencies = exported.dependencies ?? {
    ...(/['"]motion\/react['"]/.test(exported.code) ? { motion: '^12.43.0' } : {}),
    ...(/['"]framer-motion['"]/.test(exported.code) ? { 'framer-motion': '^12.43.0' } : {}),
    ...(/['"]animejs['"]/.test(exported.code) ? { animejs: '^4.5.0' } : {}),
  };
  const pkgJson = JSON.stringify(
    {
      name: compName.toLowerCase(),
      private: true,
      version: '0.1.0',
      type: 'module',
      scripts: {
        dev: 'vite',
        build: isTs ? 'tsc --noEmit && vite build' : 'vite build',
        preview: 'vite preview',
      },
      dependencies: {
        react: '^19.0.0',
        'react-dom': '^19.0.0',
        ...runtimeDependencies,
        ...(options?.extraDependencies ?? {}),
      },
      devDependencies: isTs
        ? {
            '@types/react': '^19.0.0',
            '@types/react-dom': '^19.0.0',
            typescript: '^5.7.0',
            vite: '^6.0.0',
          }
        : {
            vite: '^6.0.0',
          },
    },
    null,
    2,
  );

  const importStmt =
    exportStyle === 'default'
      ? `import ExportedComponent from './components/${compName}';`
      : `import { ${compName} as ExportedComponent } from './components/${compName}';`;

  const mainCode = [
    "import { StrictMode } from 'react';",
    "import { createRoot } from 'react-dom/client';",
    importStmt,
    '',
    `createRoot(document.getElementById('root')${isTs ? '!' : ''}).render(`,
    '  <StrictMode>',
    "    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', background: '#eeede7' }}>",
    '      <ExportedComponent />',
    '    </main>',
    '  </StrictMode>,',
    ');',
    '',
  ].join('\n');

  const fontLinks = starterFontStylesheets(exported.fontStylesheets);
  const indexHtml =
    `<!doctype html>\n<html lang="en">\n  <head>\n` +
    `    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n` +
    fontLinks + (exported.localFonts?.length ? '    <link rel="stylesheet" href="./fonts/fonts.css" />\n' : '') +
    `    <title>${compName}</title>\n  </head>\n  <body>\n` +
    `    <div id="root"></div>\n    <script type="module" src="/src/main.${ext}"></script>\n  </body>\n</html>\n`;

  const readme =
    `# ${compName}\n\nGenerated with Component as Code.\n\n` +
    (fontLinks ? 'The starter loads its selected Google Fonts stylesheets online. Offline or blocked requests use system fallbacks. Font binaries are not included. If you self-host, retain the relevant family license: https://github.com/google/fonts.\n\n' : '') +
    (exported.localFonts?.length ? 'Local fonts use font dependencies listed in public/fonts/manifest.json. Supply each licensed file at the listed path if it was not included. The component uses a system fallback until the required font loads.\n\n' : '') +
    `\`\`\`sh\nnpm install\nnpm run dev\n\`\`\`\n`;

  const entries: ZipEntryInput[] = [
    { name: 'package.json', content: pkgJson },
    { name: 'index.html', content: indexHtml },
    { name: 'README.md', content: readme },
    { name: isTs ? 'vite.config.ts' : 'vite.config.mjs', content: "export default { esbuild: { jsx: 'automatic' } };\n" },
    { name: `src/main.${ext}`, content: mainCode },
    { name: `src/components/${exported.fileName}`, content: exported.code },
  ];
  if (exported.localFonts?.length) {
    const dependencies = exported.localFonts.map(font => {
      const bytes = options?.licensedFontBytes?.get(font.id);
      const included = !!bytes && validLocalFontPayload({ font, bytes });
      const assetPath = 'public/fonts/' + font.fileName;
      if (included) entries.push({ name: assetPath, content: new Uint8Array(bytes) });
      return { ...font, included, path: assetPath };
    });
    entries.push({ name: 'public/fonts/fonts.css', content: exported.localFonts.map(localFontCss).join('\n') });
    entries.push({ name: 'public/fonts/manifest.json', content: JSON.stringify(dependencies, null, 2) });
  }

  if (isTs) {
    entries.push({
      name: 'tsconfig.json',
      content: JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2022',
            lib: ['ES2022', 'DOM', 'DOM.Iterable'],
            module: 'ESNext',
            moduleResolution: 'Bundler',
            jsx: 'react-jsx',
            strict: true,
            noEmit: true,
            skipLibCheck: true,
          },
          include: ['src'],
        },
        null,
        2,
      ),
    });
  }

  return createZipArchive(entries);
}
