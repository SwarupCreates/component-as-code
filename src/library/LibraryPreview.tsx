import { MaterialLoadingIndicator } from '../components/MaterialProgress';
import React, { Suspense, useMemo, type ComponentType } from 'react';
import { LazyMotion, domMax } from 'motion/react';
import type { MotionEngine } from '../playground/types';
import { PreviewErrorBoundary } from './PreviewBoundary';
import type { LibraryComponentEntry } from './types';
import { AdaptivePreviewArt } from './AdaptivePreviewArt';

const LazyPlaygroundPreview = React.lazy(() => import('./PlaygroundPreviewAdapter'));

const handcraftedCache = new WeakMap<
  LibraryComponentEntry,
  React.LazyExoticComponent<ComponentType>
>();

function getLazyHandcraftedComponent(entry: LibraryComponentEntry) {
  let cached = handcraftedCache.get(entry);
  if (!cached && entry.handcrafted) {
    cached = React.lazy(entry.handcrafted.loadComponent);
    handcraftedCache.set(entry, cached);
  }
  return cached ?? null;
}

function HandcraftedRenderer({ entry }: { entry: LibraryComponentEntry }) {
  const Comp = getLazyHandcraftedComponent(entry);
  return Comp ? <Comp /> : null;
}

export function LibraryPreview({
  entry,
  engine,
  onStateChange,
}: {
  entry: LibraryComponentEntry;
  engine?: MotionEngine;
  onStateChange?: (stateName: string) => void;
}) {
  const activeEngine = engine ?? entry.defaultEngine;
  const project = useMemo(
    () => (entry.handcrafted ? null : entry.createProject(activeEngine)),
    [entry, activeEngine],
  );

  const backdrop = entry.preview?.backdrop ?? '#eeede7';
  const stageStyle: React.CSSProperties = {
    backgroundColor: backdrop,
    color: backdrop.toLowerCase() === '#131317' ? '#eae5dc' : '#242522',
  };

  return (
    <div
      className="lib-preview-stage"
      data-component-id={entry.id}
      data-preview-origin={entry.origin}
      style={stageStyle}
    >
      <PreviewErrorBoundary componentName={entry.name}>
        {/* Override root LazyMotion strict mode inside isolated preview cards so handcrafted <motion.*> runs safely. */}
        <LazyMotion features={domMax} strict={false}>
          <Suspense
            fallback={
              <MaterialLoadingIndicator label="Loading preview" size={32} />
            }
          >
            {entry.handcrafted ? (
              entry.preview?.handcraftedBounds
                ? <AdaptivePreviewArt bounds={entry.preview.handcraftedBounds} className="lib-cloud-art">
                  <HandcraftedRenderer entry={entry} />
                </AdaptivePreviewArt>
                : <HandcraftedRenderer entry={entry} />
            ) : (
              project && (
                <LazyPlaygroundPreview
                  project={project}
                  engine={activeEngine}
                  onStateChange={onStateChange}
                />
              )
            )}
          </Suspense>
        </LazyMotion>
      </PreviewErrorBoundary>
    </div>
  );
}
