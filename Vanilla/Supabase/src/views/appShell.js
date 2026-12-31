/**
 * Coquille applicative (AppShell) pour les utilisateurs connectés
 */
import { h } from '../core/dom.js';
import { signOut } from '../lib/db.js';
import { navigateTo } from '../core/router.js';
import { roleLabel } from '../lib/types.js';

export function renderAppShell({ profile, children, activeTab, onTabChange }) {
  const tabs = [
    { id: 'dashboard', label: 'Tableau de bord' },
    { id: 'messenger', label: 'Messagerie' },
    { id: 'mailbox', label: 'Courrier' },
    { id: 'settings', label: 'Paramètres' }
  ];

  return h('div', { className: 'app-shell' },
    h('aside', { className: 'app-sidebar' },
      h('div', { className: 'sidebar-brand' },
        h('span', { className: 'pv-brand__logo' }, 'CSSE'),
        h('strong', null, 'ENT Scolaire')
      ),
      h('div', { className: 'sidebar-user' },
        h('img', { src: profile.avatar || '/logos/student/01.webp', alt: '', className: 'sidebar-avatar' }),
        h('div', null,
          h('strong', null, profile.fullName),
          h('span', { className: 'pv-muted' }, roleLabel(profile.role))
        )
      ),
      h('nav', { className: 'sidebar-nav' },
        tabs.map(tab =>
          h('button', {
            className: `sidebar-nav-btn ${activeTab === tab.id ? 'is-active' : ''}`,
            onclick: () => onTabChange(tab.id)
          }, tab.label)
        ),
        h('button', {
          className: 'sidebar-nav-btn sidebar-nav-btn--danger',
          onclick: async () => {
            await signOut();
            navigateTo('/');
          }
        }, 'Déconnexion')
      )
    ),
    h('main', { className: 'app-main' },
      h('header', { className: 'app-header' },
        h('h2', { className: 'app-header-title' }, `Espace ${roleLabel(profile.role)}`),
        h('div', { className: 'app-header-user' }, profile.fullName)
      ),
      h('div', { className: 'app-body' }, children)
    )
  );
}
