import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';

const file = 'export-preview.html';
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
main{display:grid;place-items:center;min-height:100dvh;padding:1rem}pre{max-width:100%;white-space:pre-wrap;overflow-wrap:anywhere}</style>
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

export default defineConfig({ plugins: [isolatedPreview()] });
