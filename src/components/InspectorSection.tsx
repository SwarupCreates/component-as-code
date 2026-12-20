import { useId, useState, type ReactNode } from 'react';
import { AnimatePresence, m, useIsPresent } from 'motion/react';
import { layoutSpring, useLayoutMotion } from '../motion';
import { Icon } from './Icon';

// The outer box participates in layout. Only crop during motion, so focus rings,
// slider labels and anchored controls can extend past the settled content.
export function InspectorItem({ children, className = '' }: { children: ReactNode; className?: string }) {
  const present = useIsPresent();
  const [moving, setMoving] = useState(false);
  const animate = useLayoutMotion();
  // Fractional grid tracks follow intrinsic changes during a reversal. Measuring
  // height:auto once can capture a still-collapsed nested section in WebKit.
  const closed = { gridTemplateRows: '0fr', opacity: 0 };
  return <m.div className={'inspector-item ' + className} inert={!present}
    initial={animate ? closed : false}
    animate={{ gridTemplateRows: '1fr', opacity: 1 }}
    exit={closed}
    onAnimationStart={() => setMoving(true)}
    onAnimationComplete={() => setMoving(false)}
    transition={animate ? { ...layoutSpring, damping: 35, opacity: { duration: .14 } } : { duration: 0 }}>
    <div className="inspector-track" style={{ overflow: moving || !present ? 'clip' : 'visible' }}>{children}</div>
  </m.div>;
}

export function InspectorReveal({ children, open, id }: { children: ReactNode; open: boolean; id?: string }) {
  const content = open && <InspectorItem><div className="inspector-flow">{children}</div></InspectorItem>;
  return <div id={id} className="inspector-reveal">
    <AnimatePresence initial={false}>{content}</AnimatePresence>
  </div>;
}

export function DisclosureIcon({ open }: { open: boolean }) {
  const animate = useLayoutMotion();
  return <m.span aria-hidden="true" className="disclosure-icon" initial={false}
    animate={{ rotate: open ? 90 : 0 }} transition={animate ? layoutSpring : { duration: 0 }}>
    <Icon name="chevronRight" size={16} />
  </m.span>;
}

type Props = { title: ReactNode; children: ReactNode; actions?: ReactNode | ((expand: () => void) => ReactNode); onCollapse?: () => void };

export function InspectorSection({ title, children, actions, onCollapse }: Props) {
  const [open, setOpen] = useState(true);
  const id = useId();
  return <>
    <div className="prop-group-head">
      <h5><button type="button" className="inspector-toggle" aria-expanded={open} aria-controls={id}
        onClick={() => { if (open) onCollapse?.(); setOpen(!open); }}>
        <DisclosureIcon open={open}/>{title}
      </button></h5>
      {actions && <div className="prop-group-head-actions" onClick={typeof actions === 'function' ? undefined : () => setOpen(true)}>
        {typeof actions === 'function' ? actions(() => setOpen(true)) : actions}
      </div>}
    </div>
    <InspectorReveal id={id} open={open}>{children}</InspectorReveal>
  </>;
}

// Keep native summary activation for keyboard and assistive technology. Delay
// closing the details element until the animated body has left layout.
export function InspectorDetails({ title, children, className }: Props & { className?: string }) {
  const [open,setOpen] = useState(false);
  const [mounted,setMounted] = useState(false);
  const animate = useLayoutMotion();
  return <details className={className} open={open || mounted}>
    <summary aria-expanded={open} onClick={event => {
      event.preventDefault();
      setMounted(animate && open);
      setOpen(!open);
    }}><DisclosureIcon open={open}/>{title}</summary>
    <AnimatePresence initial={false} onExitComplete={() => setMounted(false)}>
      {open && <InspectorItem><div className="inspector-flow">{children}</div></InspectorItem>}
    </AnimatePresence>
  </details>;
}
