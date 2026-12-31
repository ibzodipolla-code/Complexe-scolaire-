/**
 * Espace Élève (sans aucune évaluation ni notation modifiable)
 */
import { h } from '../core/dom.js';
import { getDbData } from '../lib/db.js';

export function renderStudentView({ profile }) {
  const db = getDbData();
  const myGrades = db.grades.filter(g => g.studentId === profile.id);
  const myAttendance = db.attendance.filter(a => a.studentId === profile.id);
  const mySubmissions = db.submissions.filter(s => s.studentId === profile.id);

  return h('div', { className: 'student-dashboard' },
    h('div', { className: 'pv-card', style: { marginBottom: '20px' } },
      h('h2', { className: 'pv-h2' }, `Bienvenue, ${profile.fullName}`),
      h('p', { className: 'pv-muted' }, 'Consultez votre emploi du temps, vos notes et vos devoirs.')
    ),
    h('div', { className: 'pv-grid-2' },
      h('div', { className: 'pv-card' },
        h('h3', null, 'Mes Notes & Bulletins'),
        myGrades.length === 0 ? h('p', { className: 'pv-muted' }, 'Aucune note enregistrée.') :
        myGrades.map(g =>
          h('div', { className: 'grade-item', style: { padding: '8px 0', borderBottom: '1px solid #eee' } },
            h('strong', null, g.subject),
            h('span', null, ` : ${g.grade} / ${g.max} (Coef ${g.coefficient})`),
            h('p', { className: 'pv-muted', style: { fontSize: '13px' } }, g.feedback)
          )
        )
      ),
      h('div', { className: 'pv-card' },
        h('h3', null, 'Assiduité & Absences'),
        myAttendance.length === 0 ? h('p', { className: 'pv-muted' }, 'Aucune absence signalée.') :
        myAttendance.map(a =>
          h('div', { style: { padding: '8px 0', borderBottom: '1px solid #eee' } },
            h('span', null, `${a.date} : `),
            h('strong', { style: { color: a.status === 'present' ? 'green' : 'red' } }, a.status)
          )
        )
      )
    )
  );
}
