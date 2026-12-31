/**
 * Routeur SPA pur JavaScript base sur History API.
 */

const listeners = new Set();

export function currentPath() {
  if (typeof window === 'undefined') return '/';
  const raw = window.location.pathname || '/';
  return raw.length > 1 && raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

export function navigateTo(path, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const target = path.startsWith('/') ? path : `/${path}`;
  if (currentPath() !== target) {
    if (replace) {
      window.history.replaceState({}, '', target);
    } else {
      window.history.pushState({}, '', target);
    }
    window.scrollTo?.(0, 0);
  }
  for (const fn of listeners) fn(target);
}

export function subscribeRoute(listener) {
  listeners.add(listener);
  const onPop = () => listener(currentPath());
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', onPop);
  }
  listener(currentPath());
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('popstate', onPop);
    }
  };
}
