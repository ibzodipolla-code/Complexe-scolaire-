/**
 * Messagerie interne
 */
import { h } from '../core/dom.js';
import { getDbData, mutateDb } from '../lib/db.js';

export function renderMessengerView({ profile }) {
  const db = getDbData();
  const myMessages = db.messages.filter(m => m.fromId === profile.id || m.toId === profile.id);

  return h('div', { className: 'view-card' },
    h('h2', { className: 'pv-h2' }, 'Messagerie Interne'),
    h('div', { className: 'messenger-list', style: { marginTop: '16px' } },
      myMessages.length === 0 ? h('p', { className: 'pv-muted' }, 'Aucun message.') :
      myMessages.map(m =>
        h('div', { className: 'pv-card', style: { marginBottom: '12px' } },
          h('strong', null, `${m.fromName} → ${m.toName}`),
          h('p', null, m.content),
          h('span', { className: 'pv-muted', style: { fontSize: '12px' } }, new Date(m.date).toLocaleString('fr-FR'))
        )
      )
    ),
    h('form', {
      style: { marginTop: '20px' },
      onsubmit: (e) => {
        e.preventDefault();
        const content = e.target.content.value;
        mutateDb(d => {
          d.messages.push({
            id: 'm_' + Date.now(),
            fromId: profile.id,
            fromName: profile.fullName,
            toId: 'u1',
            toName: 'Direction',
            content,
            date: new Date().toISOString()
          });
        });
        e.target.reset();
        alert('Message envoyé !');
      }
    },
      h('div', { className: 'pv-form-group' },
        h('label', { className: 'pv-label' }, 'Nouveau message à la Direction'),
        h('input', { type: 'text', name: 'content', className: 'pv-input', placeholder: 'Votre message...', required: true })
      ),
      h('button', { type: 'submit', className: 'pv-btn pv-btn--navy' }, 'Envoyer')
    )
  );
}
