/**
 * Espace Professeur
 */
import { h } from '../core/dom.js';
import { getDbData, mutateDb } from '../lib/db.js';

export function renderTeacherView({ profile }) {
  const db = getDbData();

  return h('div', { className: 'teacher-dashboard' },
    h('div', { className: 'pv-card', style: { marginBottom: '20px' } },
      h('h2', { className: 'pv-h2' }, `Espace Pédagogique — ${profile.fullName}`),
      h('p', { className: 'pv-muted' }, 'Saisie des notes, des absences et suivi des devoirs.')
    ),
    h('div', { className: 'pv-card' },
      h('h3', null, 'Notes de la classe'),
      h('table', { className: 'pv-table', style: { width: '100%', marginTop: '12px' } },
        h('thead', null,
          h('tr', null,
            h('th', null, 'Élève'),
            h('th', null, 'Matière'),
            h('th', null, 'Note'),
            h('th', null, 'Appréciation')
          )
        ),
        h('tbody', null,
          db.grades.map(g =>
            h('tr', null,
              h('td', null, g.studentName),
              h('td', null, g.subject),
              h('td', null, `${g.grade}/20`),
              h('td', null, g.feedback)
            )
          )
        )
      )
    )
  );
}
