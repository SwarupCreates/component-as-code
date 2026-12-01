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

function AnimeJsFallbackMark({ inverted }: { inverted: boolean }) {
  return (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 24 24"
      fill="none"
      style={{ display: 'block' }}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="20"
        height="20"
        rx="5.5"
        fill={inverted ? 'currentColor' : '#FF4B4B'}
        fillOpacity={inverted ? 0.16 : 1}
        stroke={inverted ? 'currentColor' : 'none'}
        strokeWidth={inverted ? 1.5 : 0}
      />
      <path
        d="M7.2 16.8 11.4 7.3c.24-.52.96-.52 1.2 0l4.2 9.5"
        stroke={inverted ? 'currentColor' : '#FFFFFF'}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M8.8 14c1.9-1.1 4.5-1.1 6.4 0"
        stroke={inverted ? 'currentColor' : '#FFFFFF'}
        strokeWidth="1.9"
        strokeLinecap="round"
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
        <AnimeJsFallbackMark inverted={inverted} />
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
