/**
 * Routeur SPA pur JavaScript compatible serveur statique (hash + pathname).
 * Permet de déployer le site sans aucune règle de réécriture côté serveur.
 */

const listeners = new Set();

function normalizeRoute(raw) {
  const value = String(raw || '/').trim();
  if (!value || value === '#' || value === '#/') return '/';
  const withoutHash = value.startsWith('#') ? value.slice(1) : value;
  const pathOnly = withoutHash.split('?')[0] || '/';
  const withSlash = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  return withSlash.length > 1 && withSlash.endsWith('/') ? withSlash.slice(0, -1) : withSlash;
}

export function currentPath() {
  if (typeof window === 'undefined') return '/';
  if (window.location.hash && window.location.hash.startsWith('#/')) {
    return normalizeRoute(window.location.hash);
  }
  const path = window.location.pathname || '/';
  // Si hébergé dans un sous-dossier ou via index.html directement, '/' par défaut
  if (path.endsWith('/index.html') || path === '/index.html') return '/';
  if (path === '/galerie' || path === '/contact' || path === '/connexion') return path;
  return '/';
}

export function routeHref(path) {
  const clean = normalizeRoute(path);
  return `#${clean}`;
}

export function navigateTo(path, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const [rawPath, hashAnchor] = String(path || '/').split('#');
  const target = normalizeRoute(rawPath || '/');
  const targetHash = `#${target}`;

  if (window.location.hash !== targetHash) {
    if (replace) {
      window.history.replaceState({}, '', targetHash);
    } else {
      window.history.pushState({}, '', targetHash);
    }
  }

  for (const fn of listeners) fn(target);

  if (hashAnchor) {
    setTimeout(() => {
      document.getElementById(hashAnchor)?.scrollIntoView({ behavior: 'smooth' });
    }, 40);
  } else {
    window.scrollTo?.(0, 0);
  }
}

export function subscribeRoute(listener) {
  listeners.add(listener);
  const onChange = () => listener(currentPath());
  if (typeof window !== 'undefined') {
    window.addEventListener('popstate', onChange);
    window.addEventListener('hashchange', onChange);
  }
  listener(currentPath());
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('popstate', onChange);
      window.removeEventListener('hashchange', onChange);
    }
  };
}
