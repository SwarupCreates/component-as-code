import React, { useEffect, useId, useState } from 'react';
import {
  TECH_STACK_SVGS,
  type TechStackCatalogKey,
  type TechStackVariant,
} from 'virtual:tech-stack-icons';

export type SupportedTechStackId =
  | 'react'
  | 'typescript'
  | 'framer-motion'
  | 'animejs'
  | 'css';

// Reserved for future target support; do not expose until code generation is implemented.
export type FutureTechStackId = 'angular';
export type TechStackId = SupportedTechStackId | FutureTechStackId;

type RegistryEntry =
  | {
      supported: true;
      label: string;
      sourceKey: TechStackCatalogKey;
    }
  | {
      supported: true;
      label: string;
      fallback: 'animejs';
    }
  | {
      supported: false;
      label: string;
    };

export const TECH_STACK_REGISTRY: Record<TechStackId, RegistryEntry> = {
  react: { supported: true, label: 'React', sourceKey: 'react' },
  typescript: { supported: true, label: 'TypeScript', sourceKey: 'typescript' },
  'framer-motion': { supported: true, label: 'Motion', sourceKey: 'motion' },
  animejs: { supported: true, label: 'Anime.js', fallback: 'animejs' },
  css: { supported: true, label: 'CSS', sourceKey: 'css3' },
  angular: { supported: false, label: 'Angular' },
};

export function isSupportedTechStack(id: TechStackId): id is SupportedTechStackId {
  return TECH_STACK_REGISTRY[id].supported;
}

function readDocumentTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function useResolvedThemeMode(): 'light' | 'dark' {
  const [mode, setMode] = useState<'light' | 'dark'>(readDocumentTheme);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setMode(readDocumentTheme());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return mode;
}

function scopeSvgIds(rawSvg: string, instancePrefix: string): string {
  const ids = new Set<string>();
  for (const match of rawSvg.matchAll(/\bid="([^"]+)"/g)) {
    ids.add(match[1]);
  }
  let scoped = rawSvg;
  for (const rawId of ids) {
    const safeId = `${instancePrefix}-${rawId}`;
    scoped = scoped
      .replaceAll(`id="${rawId}"`, `id="${safeId}"`)
      .replaceAll(`url(#${rawId})`, `url(#${safeId})`)
      .replaceAll(`href="#${rawId}"`, `href="#${safeId}"`);
  }
  return scoped.replace(
    /<svg([^>]*)>/,
    '<svg$1 style="width:100%;height:100%;display:block">',
  );
}

function AnimeJsLogoMark({
  variant,
}: {
  variant: TechStackVariant;
}) {
  const isLight = variant === 'light';
  const isGray = variant === 'grayscale';
  const circleFill = isGray ? '#E5E5E5' : isLight ? '#FFFFFF' : '#000000';
  const letterFill = isGray ? '#1A1A1A' : isLight ? '#000000' : '#FFFFFF';
  const accentFill = isGray ? '#6B6B6B' : '#EB5049';
  const ringStroke = isGray
    ? 'rgba(0, 0, 0, 0.16)'
    : isLight
      ? 'rgba(0, 0, 0, 0.16)'
      : 'rgba(255, 255, 255, 0.18)';

  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 49 48"
      fill="none"
      style={{ display: 'block' }}
      aria-hidden="true"
    >
      <circle
        cx="24"
        cy="24"
        r="23.25"
        fill={circleFill}
        stroke={ringStroke}
        strokeWidth="1.5"
      />
      <path
        d="M16.6309 9.70605C22.8572 9.09868 30.9938 9.26077 34.4736 9.41895L33.5244 16.7266H41.6865C41.9712 17.8657 41.5921 21.0924 40.9277 25.9326C40.3963 29.8048 39.6308 35.2023 39.3145 37.417H29.3486L29.8232 34.5703C26.3116 38.4615 22.7044 37.9863 15.9658 37.9863C9.22734 37.9863 7.70825 35.8986 6.56934 34.2852C5.43048 32.6715 5.90548 24.0347 8.84766 21.7568C11.79 19.4792 20.2364 19.4788 25.2666 19.8584C29.2908 20.1621 30.9928 21.7573 31.3408 22.5166C31.7837 20.4285 32.3855 16.0652 30.4873 15.6855C28.4272 15.2735 25.1716 15.3027 21.7549 15.3027C19.022 15.3029 18.1488 17.0741 18.0537 17.96H8.46777C8.65801 14.0721 10.4046 10.3135 16.6309 9.70605ZM19.4697 25.8418C17.8893 25.8763 16.5383 26.991 16.2041 28.5361C16.1963 28.5724 16.1888 28.6139 16.1729 28.6963C16.1566 28.7804 16.1482 28.8226 16.1426 28.8564C15.8994 30.3319 17.014 31.683 18.5088 31.7246C18.5431 31.7256 18.5861 31.7256 18.6719 31.7256H27.2949C27.3788 31.7256 27.4208 31.7254 27.458 31.7246C29.0384 31.6901 30.3895 30.5763 30.7236 29.0312C30.7315 28.9949 30.7389 28.9526 30.7549 28.8701C30.7712 28.786 30.7796 28.7438 30.7852 28.71C31.0282 27.2346 29.9136 25.8834 28.4189 25.8418C28.3846 25.8408 28.3416 25.8408 28.2559 25.8408H19.6328C19.5489 25.8408 19.5069 25.841 19.4697 25.8418Z"
        fill={letterFill}
      />
      <path
        d="M35.5195 15.0165L36.7534 6H48.1426L46.6241 15.0165H35.5195Z"
        fill={accentFill}
      />
    </svg>
  );
}

export function TechStackLogo({
  id,
  size = 15,
  variant = 'auto',
  inverted = false,
  grayscale = false,
  label,
  className = '',
}: {
  id: TechStackId;
  size?: number;
  variant?: 'auto' | TechStackVariant;
  inverted?: boolean;
  grayscale?: boolean;
  label?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const resolvedTheme = useResolvedThemeMode();
  const entry = TECH_STACK_REGISTRY[id];

  if (!entry || !entry.supported) {
    return null;
  }

  const effectiveVariant: TechStackVariant =
    variant !== 'auto'
      ? variant
      : grayscale
        ? 'grayscale'
        : inverted
          ? resolvedTheme === 'dark'
            ? 'light'
            : 'dark'
          : resolvedTheme;

  const boxStyle: React.CSSProperties = {
    width: size,
    height: size,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flex: '0 0 auto',
    lineHeight: 0,
  };

  if ('fallback' in entry) {
    return (
      <span
        className={'tech-stack-logo is-fallback ' + className}
        data-tech-id={id}
        data-tech-variant={effectiveVariant}
        style={boxStyle}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      >
        <AnimeJsLogoMark variant={effectiveVariant} />
      </span>
    );
  }

  const rawSvg = TECH_STACK_SVGS[entry.sourceKey]?.[effectiveVariant] ?? '';
  if (!rawSvg) return null;

  return (
    <span
      className={'tech-stack-logo ' + className}
      data-tech-id={id}
      data-tech-variant={effectiveVariant}
      style={boxStyle}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      dangerouslySetInnerHTML={{ __html: scopeSvgIds(rawSvg, `tsi-${uid}`) }}
    />
  );
}
