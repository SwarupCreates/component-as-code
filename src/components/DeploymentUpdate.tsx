import { useEffect, useRef, useState } from 'react';

const checkInterval = 5 * 60 * 1000;

export function DeploymentUpdate({ prepareReload }: { prepareReload: () => string | undefined }) {
  const [updateId, setUpdateId] = useState<string>();
  const [dismissedId, setDismissedId] = useState<string>();
  const [saveProblem, setSaveProblem] = useState<string>();
  const reloadButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let request: AbortController | undefined;
    let mounted = true;
    async function check() {
      if (!mounted || document.visibilityState === 'hidden' || request) return;
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10_000);
      try {
        const url = new URL(import.meta.env.BASE_URL + 'version.json', location.href);
        const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (mounted && typeof data?.buildId === 'string' && /^[a-f0-9-]{36}$/i.test(data.buildId)) {
          setUpdateId(data.buildId === __CAC_BUILD_ID__ ? undefined : data.buildId);
        }
      } catch {
        // Offline, an incomplete deployment or an aborted request can be retried.
      } finally {
        window.clearTimeout(timeout);
        request = undefined;
      }
    }
    void check();
    const timer = window.setInterval(check, checkInterval);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('online', check);
    return () => {
      mounted = false;
      request?.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('online', check);
    };
  }, []);

  if (!updateId || updateId === dismissedId) return null;
  return <aside className="deployment-update" aria-label="App update">
    <div>
      <p role="status">A new version of CAC is available.</p>
      {saveProblem && <p role="alert">{saveProblem}</p>}
    </div>
    <div className="deployment-update-actions">
      <button type="button" className="workbar-tool-btn" onClick={() => {
        setSaveProblem(undefined);
        setDismissedId(updateId);
      }}>Later</button>
      <button ref={reloadButton} type="button" className="export-primary-btn" onClick={() => {
        const problem = prepareReload();
        if (problem) {
          setSaveProblem(problem);
          reloadButton.current?.focus();
          return;
        }
        const target = new URL(location.href);
        target.searchParams.set('build',updateId);
        window.location.replace(target);
      }}>Save and reload</button>
    </div>
  </aside>;
}
