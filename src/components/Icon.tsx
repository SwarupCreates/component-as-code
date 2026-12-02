import type { CSSProperties } from 'react';
import { iconRegistry, type IconName } from './iconRegistry';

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

  return <span aria-hidden="true" className={'symbol ' + className} style={style} data-symbol={symbol}>{symbol}</span>;
}
