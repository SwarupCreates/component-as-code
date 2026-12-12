import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export type ArtworkBounds = { x: number; y: number; width: number; height: number };

export function AdaptivePreviewArt({ bounds, children, className }: {
  bounds: ArtworkBounds;
  children: ReactNode;
  className?: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const { x, y, width, height } = bounds;
  const occupancy = width >= height ? .72 : .8;
  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => setScale(occupancy * Math.min(el.clientWidth / width, el.clientHeight / height));
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    return () => observer.disconnect();
  }, [width, height, occupancy]);
  return <div ref={frame} className={'lib-art-frame' + (className ? ' ' + className : '')} data-preview-occupancy={occupancy}>
    <div className="lib-art-scale" data-preview-scale={scale}
      style={{ width, height, visibility: scale ? undefined : 'hidden',
        transform: `translate(${-width * scale / 2}px, ${-height * scale / 2}px) scale(${scale})` }}>
      <div className="lib-art-origin" style={{ left: -x, top: -y }}>{children}</div>
    </div>
  </div>;
}
