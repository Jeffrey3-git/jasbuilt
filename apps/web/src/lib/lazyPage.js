import { lazy } from 'react';

const RELOADED_AT = 'jasbuilt_reloaded_at';
const RELOAD_GAP = 30_000;

// Reloading while offline would swap the app for the browser's own error page.
const siteIsReachable = () =>
  fetch('/', { cache: 'no-store' }).then((res) => res.ok, () => false);

const reloadedRecently = () => {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT)) < RELOAD_GAP) return true;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
    return false;
  } catch {
    return true; // Without storage we couldn't tell, and might reload forever
  }
};

/**
 * Each release renames the page files, so a tab opened before it asks for files that are gone.
 * Reloading picks up the new release. If that can't help, the error goes to the ErrorBoundary.
 */
export const loadOrRefresh = async (load, reload = () => window.location.reload()) => {
  try {
    return await load();
  } catch (error) {
    if (!(await siteIsReachable()) || reloadedRecently()) throw error;
    reload();
    return new Promise(() => {}); // Keep the loading message up until the new page arrives
  }
};

export const lazyPage = (load, name) =>
  lazy(() => loadOrRefresh(load).then((module) => ({ default: module[name] })));
