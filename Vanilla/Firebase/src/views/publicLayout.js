/**
 * Layout public (En-tête, Navigation, Pied de page) pour Vanilla Firebase
 */
import { h, replaceContent } from '../core/dom.js';
import { navigateTo, currentPath } from '../core/router.js';

export function renderPublicLayout({ children, onSignIn }) {
  const path = currentPath();

  const navLinks = [
    { href: '/', label: 'Accueil' },
    { href: '/galerie', label: 'Galerie & Campus' },
    { href: '/contact', label: 'Contact' }
  ];

  return h('div', { className: 'pv-layout' },
    h('header', { className: 'pv-header' },
      h('div', { className: 'pv-container pv-header__inner' },
        h('div', { className: 'pv-brand', onclick: () => navigateTo('/') },
          h('span', { className: 'pv-brand__logo' }, 'CSSE'),
          h('div', { className: 'pv-brand__text' },
            h('strong', null, 'Groupe Scolaire Sada Sadio'),
            h('span', null, 'Excellence, Discipline, Réussite')
          )
        ),
        h('nav', { className: 'pv-nav' },
          navLinks.map(link =>
            h('a', {
              href: link.href,
              className: `pv-nav__link ${path === link.href ? 'is-active' : ''}`,
              onclick: (e) => {
                e.preventDefault();
                navigateTo(link.href);
              }
            }, link.label)
          ),
          h('button', {
            className: 'pv-btn pv-btn--navy',
            onclick: () => navigateTo('/connexion')
          }, 'Espace Numérique / Connexion')
        )
      )
    ),
    h('div', { className: 'pv-content' }, children),
    h('footer', { className: 'pv-footer' },
      h('div', { className: 'pv-container pv-footer__inner' },
        h('p', null, '© 2026 Groupe Scolaire Sada Sadio (CSSE) — Dakar, Sénégal.'),
        h('p', { className: 'pv-muted' }, 'Établissement d’enseignement préscolaire, élémentaire et secondaire.')
      )
    )
  );
}
