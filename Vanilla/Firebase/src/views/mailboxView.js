/**
 * Courrier et documents
 */
import { h } from '../core/dom.js';
import { getDbData } from '../lib/db.js';

export function renderMailboxView() {
  const db = getDbData();
  return h('div', { className: 'view-card' },
    h('h2', { className: 'pv-h2' }, 'Courrier & Documents Officiels'),
    h('div', { style: { marginTop: '16px' } },
      db.documents.map(doc =>
        h('div', { className: 'pv-card', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' } },
          h('div', null,
            h('strong', null, doc.title),
            h('p', { className: 'pv-muted' }, `${doc.type} • ${doc.size} • ${doc.date}`)
          ),
          h('button', { className: 'pv-btn pv-btn--outline', onclick: () => alert('Téléchargement du document...') }, 'Télécharger')
        )
      )
    )
  );
}
