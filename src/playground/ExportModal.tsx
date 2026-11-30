import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EditorGlyph } from './EditorIcons';
import { generateComponentCode, generateSvgLayerComponent } from './codegen';
import { sanitizeIdentifier } from './svgToReact';
import type { ComponentProject } from './types';
import { createZipArchive } from './zip';

type ExportModalProps = {
  open: boolean;
  project: ComponentProject;
  onClose: () => void;
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function ExportModal({ open, project, onClose }: ExportModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [format, setFormat] = useState<'tsx' | 'jsx'>('tsx');
  const [tab, setTab] = useState<'component' | 'svgr'>('component');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const exported = useMemo(
    () => generateComponentCode(project, format),
    [project, format],
  );

  const svgLayerCodes = useMemo(() => {
    return project.layers
      .filter(l => l.visible && l.kind === 'icon' && l.graphic)
      .map(layer => ({
        id: layer.id,
        name: layer.name,
        fileName: `${sanitizeIdentifier(layer.name, 'Icon')}.${format}`,
        code: generateSvgLayerComponent(layer, format) ?? '',
      }))
      .filter(item => item.code);
  }, [project.layers, format]);

  const activeCode =
    tab === 'component'
      ? exported.code
      : svgLayerCodes.map(s => `// ${s.fileName}\n${s.code}`).join('\n');

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(activeCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* Clipboard may be unavailable in restricted environments. */
    }
  }

  function handleDownloadFile() {
    triggerDownload(
      new Blob([activeCode], { type: 'text/plain;charset=utf-8' }),
      tab === 'component' ? exported.fileName : `${exported.componentName}Icons.${format}`,
    );
  }

  function handleDownloadStarterZip() {
    const isTs = format === 'tsx';
    const compName = exported.componentName;
    const ext = format;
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

    const appCode =
      `import { ${compName} } from './${compName}';\n\n` +
      `export default function App() {\n` +
      `  return (\n` +
      `    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#eeede7' }}>\n` +
      `      <${compName} />\n` +
      `    </main>\n` +
      `  );\n` +
      `}\n`;

    const mainCode =
      `import { StrictMode } from 'react';\n` +
      `import { createRoot } from 'react-dom/client';\n` +
      `import App from './App';\n\n` +
      `createRoot(document.getElementById('root')${isTs ? '!' : ''}).render(\n` +
      `  <StrictMode>\n` +
      `    <App />\n` +
      `  </StrictMode>,\n` +
      `);\n`;

    const indexHtml =
      `<!doctype html>\n<html lang="en">\n  <head>\n` +
      `    <meta charset="UTF-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n` +
      `    <title>${compName}</title>\n  </head>\n  <body>\n` +
      `    <div id="root"></div>\n    <script type="module" src="/src/main.${ext}"></script>\n  </body>\n</html>\n`;

    const readme =
      `# ${compName}\n\nGenerated with Component as Code.\n\n` +
      `\`\`\`sh\nnpm install\nnpm run dev\n\`\`\`\n`;

    const entries = [
      { name: 'package.json', content: pkgJson },
      { name: 'index.html', content: indexHtml },
      { name: 'README.md', content: readme },
      { name: `src/main.${ext}`, content: mainCode },
      { name: `src/App.${ext}`, content: appCode },
      { name: `src/${exported.fileName}`, content: exported.code },
    ];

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

    const zipBytes = createZipArchive(entries);
    triggerDownload(
      new Blob([zipBytes as unknown as BlobPart], { type: 'application/zip' }),
      `${compName}-starter.zip`,
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className="icons-modal export-modal"
      aria-labelledby="export-modal-title"
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      onClick={e => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div className="icons-modal-inner">
        <div className="icons-modal-head">
          <div>
            <h2 id="export-modal-title">Export React Code</h2>
            <p className="icons-modal-subtitle">
              Self-contained {format.toUpperCase()} component matching your current layers, Cartesian layout, and states.
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close export modal"
            onClick={onClose}
          >
            <EditorGlyph name="close" size={18} />
          </button>
        </div>

        <div className="export-toolbar">
          <div className="segmented-pills" role="group" aria-label="Export view">
            <button
              type="button"
              aria-pressed={tab === 'component'}
              onClick={() => setTab('component')}
            >
              {exported.fileName}
            </button>
            {svgLayerCodes.length > 0 && (
              <button
                type="button"
                aria-pressed={tab === 'svgr'}
                onClick={() => setTab('svgr')}
              >
                SVG Components ({svgLayerCodes.length})
              </button>
            )}
          </div>

          <div className="segmented-pills" role="group" aria-label="Code language">
            <button
              type="button"
              aria-pressed={format === 'tsx'}
              onClick={() => setFormat('tsx')}
            >
              TSX
            </button>
            <button
              type="button"
              aria-pressed={format === 'jsx'}
              onClick={() => setFormat('jsx')}
            >
              JSX
            </button>
          </div>
        </div>

        <pre className="export-code-box">
          <code>{activeCode}</code>
        </pre>

        <div className="export-foot">
          <button type="button" className="workbar-tool-btn" onClick={handleDownloadStarterZip}>
            <EditorGlyph name="download" size={15} />
            <span>Starter ZIP</span>
          </button>

          <div className="svg-foot-actions">
            <button type="button" className="workbar-tool-btn" onClick={handleDownloadFile}>
              <EditorGlyph name="download" size={15} />
              <span>Download .{format}</span>
            </button>
            <button type="button" className="export-primary-btn" onClick={handleCopy}>
              <EditorGlyph name={copied ? 'check' : 'copy'} size={15} />
              <span>{copied ? 'Copied!' : 'Copy code'}</span>
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
