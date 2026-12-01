import React, { type ReactNode } from 'react';
import { m } from 'motion/react';
import { layoutSpring, useLayoutMotion } from './motion';
import { ReactComponent as BrandLogo } from './reactComponents/brandLogo';

export const repository = 'https://github.com/SwarupCreates/component-as-code';

export function Icon({ name, className = '' }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={'symbol ' + className}>{name}</span>;
}

export function HamburgerIcon({ open }: { open: boolean }) {
  const animateMotion = useLayoutMotion();

  if (!animateMotion) {
    return (
      <span className="hamburger-icon" aria-hidden="true">
        <span
          className="hamburger-line hamburger-line-top"
          style={{ transform: open ? 'rotate(45deg)' : 'translateY(-5px)' }}
        />
        <span
          className="hamburger-line hamburger-line-mid"
          style={{ opacity: open ? 0 : 1, transform: open ? 'scaleX(0.15)' : 'scaleX(1)' }}
        />
        <span
          className="hamburger-line hamburger-line-bot"
          style={{ transform: open ? 'rotate(-45deg)' : 'translateY(5px)' }}
        />
      </span>
    );
  }

  return (
    <span className="hamburger-icon" aria-hidden="true">
      <m.span
        className="hamburger-line hamburger-line-top"
        initial={false}
        animate={open ? { y: 0, rotate: 45 } : { y: -5, rotate: 0 }}
        transition={layoutSpring}
      />
      <m.span
        className="hamburger-line hamburger-line-mid"
        initial={false}
        animate={open ? { opacity: 0, scaleX: 0.15 } : { opacity: 1, scaleX: 1 }}
        transition={layoutSpring}
      />
      <m.span
        className="hamburger-line hamburger-line-bot"
        initial={false}
        animate={open ? { y: 0, rotate: -45 } : { y: 5, rotate: 0 }}
        transition={layoutSpring}
      />
    </span>
  );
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
