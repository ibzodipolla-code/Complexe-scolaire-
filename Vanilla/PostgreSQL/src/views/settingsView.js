/**
 * Paramètres utilisateur
 */
import { h } from '../core/dom.js';

export function renderSettingsView({ profile }) {
  return h('div', { className: 'view-card' },
    h('h2', { className: 'pv-h2' }, 'Paramètres du compte'),
    h('p', { className: 'pv-muted' }, 'Gérez vos préférences personnelles et mots de passe.'),
    h('div', { className: 'pv-card', style: { marginTop: '20px' } },
      h('p', null, `Nom : ${profile.fullName}`),
      h('p', null, `Email : ${profile.email}`),
      h('p', null, `Rôle : ${profile.role}`)
    )
  );
}
