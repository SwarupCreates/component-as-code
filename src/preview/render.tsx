import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as MotionReact from 'motion/react';
import * as AnimeJs from 'animejs';
import { createRoot } from 'react-dom/client';
import { compilePreviewModule, type PreviewSource } from './compile';

function resolveDependency(id: string) {
  if (id === 'react') return React;
  if (id === 'react/jsx-runtime') return jsxRuntime;
  if (id === 'motion/react' || id === 'framer-motion') return MotionReact;
  if (id === 'animejs') return AnimeJs;
  throw new Error('Unsupported component dependency: ' + id);
}

export async function renderExport(root: HTMLElement, source: PreviewSource): Promise<void> {
  if (window.origin !== 'null' || window.opener !== null || window.top !== window.self) {
    throw new Error('Preview isolation is unavailable. Check the preview response headers.');
  }
  function showError(message: string, cause: unknown) {
    const error = document.createElement('pre');
    error.setAttribute('role', 'alert');
    error.textContent = message + '\n' + (cause instanceof Error ? cause.message : String(cause));
    root.replaceChildren(error);
  }
  window.addEventListener('error', event => showError('Component runtime error', event.error ?? event.message));
  window.addEventListener('unhandledrejection', event => showError('Component runtime error', event.reason));

  let compiled: string;
  try {
    compiled = compilePreviewModule(source);
  } catch (error) {
    showError('Component compilation failed', error);
    return;
  }

  const url = URL.createObjectURL(new Blob([compiled], { type: 'text/javascript' }));
  try {
    const generated = await import(/* @vite-ignore */ url);
    const Component = generated.loadComponent(resolveDependency);
    if (typeof Component !== 'function') throw new Error('The named component export is missing.');
    createRoot(root, { onUncaughtError: error => showError('Component runtime error', error) })
      .render(<Component />);
  } catch (error) {
    showError('Component runtime error', error);
  } finally {
    URL.revokeObjectURL(url);
  }
}
