import { useEffect, useState } from 'react';
import { listLocalFonts, subscribeLocalFonts, type LocalFontListing } from './localFontStore';

export function useLocalFontAssets(enabled: boolean) {
  const [assets, setAssets] = useState<LocalFontListing[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      void listLocalFonts().then(next => {
        if (!active || request !== revision) return;
        setAssets(next);
        setFailed(false);
      }, () => { if (active && request === revision) setFailed(true); });
    };
    refresh();
    const unsubscribe = subscribeLocalFonts(refresh);
    return () => { active = false; unsubscribe(); };
  }, [enabled]);
  return { assets, failed };
}
