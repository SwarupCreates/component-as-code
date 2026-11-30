import React, { type ReactNode } from 'react';
import { ReactComponent as BrandLogo } from './reactComponents/brandLogo';
import type { ResolvedTheme, ThemePreference } from './theme';

export const repository = 'https://github.com/SwarupCreates/component-as-code';

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={'symbol ' + className}>{name}</span>;
}

export function Brand() {
  return (
    <a className="brand" href="#library" aria-label="Component as Code home">
      <span className="brand-mark">
        <BrandLogo className="brand-logo-svg" aria-hidden="true" />
      </span>
      <span>Component as Code</span>
    </a>
  );
}

const THEME_OPTIONS: {
  id: ThemePreference;
  label: string;
  path: string;
}[] = [
  {
    id: 'system',
    label: 'System theme',
    path: 'M324-111.5Q251-143 197-197t-85.5-127Q80-397 80-480t31.5-156Q143-709 197-763t127-85.5Q397-880 480-880t156 31.5Q709-817 763-763t85.5 127Q880-563 880-480t-31.5 156Q817-251 763-197t-127 85.5Q563-80 480-80t-156-31.5ZM520-163q119-15 199.5-104.5T800-480q0-123-80.5-212.5T520-797v634Z',
  },
  {
    id: 'light',
    label: 'Light theme',
    path: 'M565-395q35-35 35-85t-35-85q-35-35-85-35t-85 35q-35 35-35 85t35 85q35 35 85 35t85-35Zm-226.5 56.5Q280-397 280-480t58.5-141.5Q397-680 480-680t141.5 58.5Q680-563 680-480t-58.5 141.5Q563-280 480-280t-141.5-58.5ZM200-440H40v-80h160v80Zm720 0H760v-80h160v80ZM440-760v-160h80v160h-80Zm0 720v-160h80v160h-80ZM256-650l-101-97 57-59 96 100-52 56Zm492 496-97-101 53-55 101 97-57 59Zm-98-550 97-101 59 57-100 96-56-52ZM154-212l101-97 55 53-97 101-59-57Zm326-268Z',
  },
  {
    id: 'dark',
    label: 'Dark theme',
    path: 'M480-120q-150 0-255-105T120-480q0-150 105-255t255-105q14 0 27.5 1t26.5 3q-41 29-65.5 75.5T444-660q0 90 63 153t153 63q55 0 101-24.5t75-65.5q2 13 3 26.5t1 27.5q0 150-105 255T480-120Zm0-80q88 0 158-48.5T740-375q-20 5-40 8t-40 3q-123 0-209.5-86.5T364-660q0-20 3-40t8-40q-78 32-126.5 102T200-480q0 116 82 198t198 82Zm-10-270Z',
  },
];

export function ThemeSwitcher({
  preference,
  resolved,
  onChange,
}: {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  onChange: (next: ThemePreference) => void;
}) {
  return (
    <div className="theme-switcher" role="group" aria-label="Color theme">
      {THEME_OPTIONS.map(opt => {
        const title =
          opt.id === 'system'
            ? `Follow system (${resolved})`
            : opt.label;
        return (
          <button
            key={opt.id}
            type="button"
            className="theme-btn"
            aria-label={title}
            title={title}
            aria-pressed={preference === opt.id}
            onClick={() => onChange(opt.id)}
          >
            <svg
              aria-hidden="true"
              width="16"
              height="16"
              viewBox="0 -960 960 960"
              fill="currentColor"
            >
              <path d={opt.path} />
            </svg>
          </button>
        );
      })}
    </div>
  );
}

type ActionProps = {
  href: string;
  children: ReactNode;
  icon?: string;
  secondary?: boolean;
  external?: boolean;
};

export function ActionLink({
  href,
  children,
  icon = 'arrow_outward',
  secondary = false,
  external = false,
}: ActionProps) {
  return (
    <a
      className={'action ' + (secondary ? 'secondary' : 'primary')}
      href={href}
      {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
    >
      {children}
      <Icon name={icon} />
    </a>
  );
}
