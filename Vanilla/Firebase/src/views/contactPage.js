/**
 * Page Contact
 */
import { h } from '../core/dom.js';
import { renderPublicLayout } from './publicLayout.js';

export function renderContactPage() {
  const content = h('main', { className: 'pv-main' },
    h('div', { className: 'pv-container pv-section' },
      h('h1', { className: 'pv-h1' }, 'Contactez le Groupe Scolaire Sada Sadio'),
      h('p', { className: 'pv-lead' }, 'Notre secrétariat est à votre disposition pour toute information relative aux inscriptions et au suivi scolaire.'),
      h('div', { className: 'pv-grid-2' },
        h('div', { className: 'pv-card' },
          h('h3', null, 'Coordonnées'),
          h('p', null, 'Adresse : Sacré-Cœur 3, Dakar, Sénégal'),
          h('p', null, 'Téléphone : +221 33 800 00 00'),
          h('p', null, 'Email : contact@csse-sada.sn'),
          h('p', null, 'Horaires : Lun - Ven : 07h30 - 17h00')
        ),
        h('div', { className: 'pv-card' },
          h('h3', null, 'Envoyer un message'),
          h('form', {
            onsubmit: (e) => {
              e.preventDefault();
              alert('Votre message a bien été envoyé au secrétariat du CSSE.');
              e.target.reset();
            }
          },
            h('div', { className: 'pv-form-group' },
              h('label', { className: 'pv-label' }, 'Nom complet'),
              h('input', { type: 'text', className: 'pv-input', required: true })
            ),
            h('div', { className: 'pv-form-group' },
              h('label', { className: 'pv-label' }, 'Email ou Téléphone'),
              h('input', { type: 'text', className: 'pv-input', required: true })
            ),
            h('div', { className: 'pv-form-group' },
              h('label', { className: 'pv-label' }, 'Message'),
              h('textarea', { className: 'pv-input pv-textarea', rows: 4, required: true })
            ),
            h('button', { type: 'submit', className: 'pv-btn pv-btn--navy' }, 'Envoyer')
          )
        )
      )
    )
  );
  return renderPublicLayout({ children: content });
}
