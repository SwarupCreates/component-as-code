import { MaterialCircularProgress } from '../components/MaterialProgress';
import { AnimatePresence, m } from 'motion/react';
import { useEffect, useState } from 'react';
import { Icon } from '../components/Icon';
import { layoutSpring, useLayoutMotion } from '../motion';
import type { SaveStatus } from './storage';

const feedback = {
  unsaved: { label: 'Unsaved', icon: 'draft' },
  saving: { label: 'Saving', icon: 'progress' },
  saved: { label: 'Saved', icon: 'check' },
  error: { label: 'Save failed', icon: 'error' },
} as const;

export function WorkspaceSaveStatus({ status, receipt }: { status: SaveStatus; receipt: number }) {
  const animate = useLayoutMotion();
  const [expiredReceipt, setExpiredReceipt] = useState(0);
  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => setExpiredReceipt(receipt), 1600);
    return () => window.clearTimeout(timer);
  }, [receipt]);

  const showPill = status !== 'saved' || (receipt !== 0 && receipt !== expiredReceipt);
  const { label, icon } = feedback[status];
  return (
    <span className="save-status" data-save-status={status}>
      <span className="sr-only" role="status" aria-atomic="true">
        {showPill && (status === 'error' ? 'Save failed. Open My Files to retry.' : label)}
      </span>
      <AnimatePresence initial={false}>
        {showPill && (
          <m.span
            className="save-status-track"
            aria-hidden="true"
            exit={{ width: 0, opacity: 0 }}
            transition={animate ? layoutSpring : { duration: 0 }}
          >
            <span className={`save-status-pill is-${status}`}>
              {status === 'saving' ? <MaterialCircularProgress label={label} size={14} /> : <Icon name={icon} size={14} />}
              {label}
            </span>
          </m.span>
        )}
      </AnimatePresence>
    </span>
  );
}
