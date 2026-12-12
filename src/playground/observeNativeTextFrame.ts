// BEGIN EXPORT
export function observeNativeTextFrame(sample/*ts*/: HTMLElement/*end*/,
  report/*ts*/: (size: { width: number; height: number }) => void/*end*/) {
  const read = (width/*ts*/: number/*end*/, height/*ts*/: number/*end*/) =>
    report({ width: Math.max(1, Math.ceil(width)), height: Math.max(1, Math.ceil(height)) });
  read(sample.offsetWidth, sample.offsetHeight);
  if (typeof ResizeObserver === 'undefined') return;
  const observer = new ResizeObserver(entries => {
    const size = entries[0]?.borderBoxSize?.[0];
    read(size?.inlineSize ?? sample.offsetWidth, size?.blockSize ?? sample.offsetHeight);
  });
  observer.observe(sample);
  return () => observer.disconnect();
}
// END EXPORT
