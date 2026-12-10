import { transform } from 'sucrase';
import type { LocalFontPayload } from '../playground/localFontExport';

export interface PreviewSource {
  componentName: string;
  code: string;
  fonts?: LocalFontPayload[];
}

// Generate an ES module without evaluating the user's source. The caller supplies
// the same React runtime used by the preview root, including the JSX runtime.
export function compilePreviewModule({ code, componentName }: PreviewSource): string {
  const transformed = transform(code, {
    transforms: ['typescript', 'jsx', 'imports'],
    jsxRuntime: 'automatic',
    production: true,
    disableESTransforms: true,
    filePath: componentName + '.tsx',
  });
  return [
    'export function loadComponent(require) {',
    '  const exports = {};',
    transformed.code,
    '  return exports[' + JSON.stringify(componentName) + '] ?? exports.default;',
    '}',
  ].join('\n');
}
