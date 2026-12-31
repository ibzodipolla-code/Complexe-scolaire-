/**
 * Page de Connexion ENT
 */
import { h } from '../core/dom.js';
import { signIn } from '../lib/db.js';
import { navigateTo } from '../core/router.js';

export function renderLoginPage() {
  let errorMsg = '';

  const container = h('div', { className: 'auth-page' },
    h('div', { className: 'auth-card' },
      h('div', { className: 'auth-header' },
        h('span', { className: 'pv-badge' }, 'ENT CSSE'),
        h('h1', { className: 'pv-h2' }, 'Connexion à votre espace'),
        h('p', { className: 'pv-muted' }, 'Sélectionnez un profil préconfiguré ou saisissez vos identifiants.')
      ),
      h('div', { className: 'auth-presets' },
        h('button', {
          className: 'auth-preset-btn',
          onclick: async () => {
            await signIn('dir@csse-sada.sn', 'demo');
            navigateTo('/');
          }
        }, 'Direction (Mme Ndiaye)'),
        h('button', {
          className: 'auth-preset-btn',
          onclick: async () => {
            await signIn('prof.diallo@csse-sada.sn', 'demo');
            navigateTo('/');
          }
        }, 'Professeur (M. Diallo)'),
        h('button', {
          className: 'auth-preset-btn',
          onclick: async () => {
            await signIn('eleve.fall@csse-sada.sn', 'demo');
            navigateTo('/');
          }
        }, 'Élève (Aissatou Fall)')
      ),
      h('form', {
        className: 'auth-form',
        onsubmit: async (e) => {
          e.preventDefault();
          const email = e.target.email.value;
          const password = e.target.password.value;
          try {
            await signIn(email, password);
            navigateTo('/');
          } catch (err) {
            alert(err.message);
          }
        }
      },
        h('div', { className: 'pv-form-group' },
          h('label', { className: 'pv-label' }, 'Email institutionnel'),
          h('input', { type: 'email', name: 'email', className: 'pv-input', placeholder: 'nom@csse-sada.sn', required: true })
        ),
        h('div', { className: 'pv-form-group' },
          h('label', { className: 'pv-label' }, 'Mot de passe'),
          h('input', { type: 'password', name: 'password', className: 'pv-input', required: true })
        ),
        h('button', { type: 'submit', className: 'pv-btn pv-btn--navy' }, 'Se connecter')
      ),
      h('div', { className: 'auth-footer' },
        h('a', { href: '/', onclick: (e) => { e.preventDefault(); navigateTo('/'); } }, '← Retour au site public')
      )
    )
  );

  return container;
}
