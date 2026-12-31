import { h } from '../core/dom.js';
import { navigateTo, routeHref } from '../core/router.js';
import { PublicLayout } from './publicLayout.js';

export function renderNotFoundPage({ onSignIn }) {
  return PublicLayout({
    onSignIn,
    children: h(
      'main',
      { className: 'pv-main', id: 'contenu' },
      h(
        'div',
        { className: 'pv-container pv-notfound' },
        h('h1', { className: 'pv-h1' }, 'Page introuvable'),
        h('p', { className: 'pv-muted' }, 'Cette page n’existe pas. Retournez à l’accueil pour poursuivre votre visite.'),
        h(
          'a',
          {
            className: 'pv-btn pv-btn--navy',
            href: routeHref('/'),
            onClick: (e) => {
              e.preventDefault();
              navigateTo('/');
            },
          },
          'Retour à l’accueil',
        ),
      ),
    ),
  });
}
