import type { CSSProperties } from 'react';
import { formatAlignmentPaths, iconRegistry, type IconName } from './iconRegistry';

const iconSizes = { compact: 16, standard: 20, toolbar: 24 } as const;

export function Icon({
  name,
  className = '',
  size,
}: {
  name: IconName;
  className?: string;
  size?: keyof typeof iconSizes | number;
}) {
  const pixels = typeof size === 'string' ? iconSizes[size] : size;
  const style = pixels === undefined ? undefined : {
    '--symbol-size': `${pixels}px`,
    '--symbol-optical-size': Math.min(48, Math.max(20, pixels)),
  } as CSSProperties;
  const symbol = iconRegistry[name];

  if (symbol === 'format_align_left' || symbol === 'format_align_center' ||
    symbol === 'format_align_right' || symbol === 'format_align_justify') {
    return <svg aria-hidden="true" className={'symbol ' + className} style={style} data-symbol={symbol} viewBox="0 -960 960 960">
      <path fill="currentColor" d={formatAlignmentPaths[symbol]} />
    </svg>;
  }
  // The upstream Outlined title has identical geometry at FILL 0 and FILL 1.
  if (symbol === 'title') {
    return <svg aria-hidden="true" className={'symbol ' + className} style={style} data-symbol={symbol} viewBox="0 0 24 24">
      <path fill="currentColor" d="M10.5 20V7H5V4h14v3h-5.5v13z" />
    </svg>;
  }
  return <span aria-hidden="true" className={'symbol ' + className} style={style} data-symbol={symbol}>{symbol}</span>;
}
