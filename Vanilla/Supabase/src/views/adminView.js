/**
 * Espace Direction (Admin)
 */
import { h } from '../core/dom.js';
import { getDbData, mutateDb } from '../lib/db.js';

export function renderAdminView({ profile }) {
  const db = getDbData();

  return h('div', { className: 'admin-dashboard' },
    h('div', { className: 'pv-card', style: { marginBottom: '20px' } },
      h('h2', { className: 'pv-h2' }, `Administration Générale — ${profile.fullName}`),
      h('p', { className: 'pv-muted' }, 'Gestion globale des utilisateurs, annonces et paramétrage de l’établissement.')
    ),
    h('div', { className: 'pv-grid-2' },
      h('div', { className: 'pv-card' },
        h('h3', null, 'Utilisateurs inscrits'),
        h('ul', { style: { marginTop: '10px', paddingLeft: '20px' } },
          db.users.map(u => h('li', null, `${u.fullName} (${u.role}) — ${u.email}`))
        )
      ),
      h('div', { className: 'pv-card' },
        h('h3', null, 'Annonces officielles'),
        db.announcements.map(a =>
          h('div', { style: { marginTop: '8px', borderBottom: '1px solid #eee', paddingBottom: '8px' } },
            h('strong', null, a.title),
            h('p', { className: 'pv-muted' }, a.content)
          )
        )
      )
    )
  );
}
