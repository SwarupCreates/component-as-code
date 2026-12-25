import { build } from 'esbuild';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const file = 'export-preview.html';
const buildId = randomUUID();
const appVersion = JSON.parse(readFileSync('package.json', 'utf8')).version;
const headers = {
  'Content-Security-Policy': "sandbox allow-scripts; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
};

async function buildPreview() {
  const bundle = await build({
    entryPoints: ['src/preview/entry.ts'], bundle: true, write: false, format: 'iife',
    platform: 'browser', target: 'es2022', jsx: 'automatic', minify: true, legalComments: 'none',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  const script = bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  const hash = createHash('sha256').update(script).digest('base64');
  const policy = `default-src 'none'; script-src 'sha256-${hash}' blob:; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Component preview</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f4f4f2;color:#242522;font:1rem/1.5 system-ui,sans-serif}
main{display:grid;place-items:center;grid-template-columns:minmax(0,1fr);min-height:100dvh;padding:1rem;overflow-x:clip}pre{max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere}</style>
</head><body><main id="preview">Preparing component…</main><script>${script}</script></body></html>`;
}

function isolatedPreview(): Plugin {
  return {
    name: 'isolated-component-preview',
    configureServer(server) {
      let document: Promise<string> | undefined;
      server.watcher.on('change', path => {
        if (path.replaceAll('\\', '/').includes('/src/preview/')) document = undefined;
      });
      server.middlewares.use(async (req, res, next) => {
        if (req.url?.split('?')[0] !== '/' + file) return next();
        try {
          document ??= buildPreview();
          const html = await document;
          res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
          res.end(html);
        } catch (error) {
          document = undefined;
          next(error);
        }
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split('?')[0] === '/' + file) {
          for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
        }
        next();
      });
    },
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: file, source: await buildPreview() });
    },
  };
}

const TECH_STACK_VIRTUAL_ID = 'virtual:tech-stack-icons';
const TECH_STACK_RESOLVED_ID = '\0' + TECH_STACK_VIRTUAL_ID;
const SELECTED_TECH_ICONS = ['react', 'typescript', 'motion', 'css3'] as const;

function selectiveTechStackIcons(): Plugin {
  return {
    name: 'selective-tech-stack-icons',
    resolveId(id) {
      return id === TECH_STACK_VIRTUAL_ID ? TECH_STACK_RESOLVED_ID : null;
    },
    load(id) {
      if (id !== TECH_STACK_RESOLVED_ID) return null;
      const iconsPath = path.resolve(process.cwd(), 'node_modules/tech-stack-icons/icons.json');
      const rawCatalog = JSON.parse(readFileSync(iconsPath, 'utf8')) as Record<
        string,
        { svg?: Record<'light' | 'dark' | 'grayscale', string> } | Record<'light' | 'dark' | 'grayscale', string>
      >;
      const picked: Record<string, { light: string; dark: string; grayscale: string }> = {};
      for (const key of SELECTED_TECH_ICONS) {
        const entry = rawCatalog[key];
        const variants = entry && 'svg' in entry && entry.svg ? entry.svg : entry;
        picked[key] = {
          light: String((variants as Record<string, string>)?.light ?? ''),
          dark: String((variants as Record<string, string>)?.dark ?? ''),
          grayscale: String((variants as Record<string, string>)?.grayscale ?? ''),
        };
      }
      return `export const TECH_STACK_SVGS = ${JSON.stringify(picked)};`;
    },
  };
}

async function buildPreinitScript(): Promise<string> {
  const bundle = await build({
    entryPoints: ['src/personalization/preinit.ts'],
    bundle: true,
    write: false,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    minify: true,
    legalComments: 'none',
  });
  return bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').trim();
}

function personalizePreinit(): Plugin {
  let cachedScript: Promise<string> | undefined;
  const getScript = () => {
    cachedScript ??= buildPreinitScript().catch(error => {
      cachedScript = undefined;
      throw error;
    });
    return cachedScript;
  };
  return {
    name: 'cac-personalize-preinit',
    configureServer(server) {
      server.watcher.on('change', changedPath => {
        if (changedPath.replaceAll('\\', '/').includes('/src/personalization/')) {
          cachedScript = undefined;
        }
      });
    },
    buildStart() {
      cachedScript = undefined;
    },
    async transformIndexHtml(html) {
      const marker = '<script data-cac-theme-init></script>';
      if (!html.includes(marker)) return html;
      const script = await getScript();
      return html.replace(marker, `<script data-cac-theme-init>${script}</script>`);
    },
  };
}

export default defineConfig(({ mode }) => ({
  define: {
    __CAC_VERSION__: JSON.stringify(appVersion),
    __CAC_NATIVE__: ['desktop','android','ipados'].includes(mode),
    __CAC_ABI__: JSON.stringify(process.env.CAC_ANDROID_ABI ?? ''),
    __CAC_PLATFORM__: JSON.stringify(mode === 'desktop' ? 'windows' : ['android','ipados'].includes(mode) ? mode : 'web'),
    __CAC_CI__: process.env.CAC_BUILD_KIND === 'ci',
  },
  // Avoid cross-origin module fetches on the iPad's private WKURLSchemeHandler origin.
  build: mode === 'ipados' ? {
    modulePreload: false,
    cssCodeSplit: false,
    rollupOptions: { output: { inlineDynamicImports: true, format: 'iife' } },
  } : {},
  // Native packaging writes HTML under both directories. Don't reload the live editor.
  server: { watch: { ignored: ['**/src-tauri/**', '**/dist-desktop/**'] } },
  plugins: [
    selectiveTechStackIcons(), personalizePreinit(),
    // The opaque-origin test harness requires the HTTP sandbox response header.
    !['desktop','android','ipados'].includes(mode) && isolatedPreview(),
    {
      name: 'cac-deployment-version',
      apply: 'build',
      config() {
        return { define: { __CAC_BUILD_ID__: JSON.stringify(buildId) } };
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ buildId, version: appVersion, channel: appVersion.includes('-nightly.') ? 'nightly' : 'stable', revision: process.env.GITHUB_SHA }) });
      },
    },
  ],
}));
