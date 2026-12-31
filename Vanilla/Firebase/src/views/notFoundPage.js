/**
 * Page 404 introuvable
 */
import { h } from '../core/dom.js';
import { navigateTo } from '../core/router.js';
import { renderPublicLayout } from './publicLayout.js';

export function renderNotFoundPage() {
  const content = h('main', { className: 'pv-main' },
    h('div', { className: 'pv-container pv-section' },
      h('div', { className: 'pv-notfound' },
        h('h1', { className: 'pv-h1' }, 'Page introuvable'),
        h('p', { className: 'pv-muted' }, 'La page que vous recherchez n’existe pas ou a été déplacée.'),
        h('button', {
          className: 'pv-btn pv-btn--navy',
          onclick: () => navigateTo('/')
        }, 'Retour à l’accueil')
      )
    )
  );
  return renderPublicLayout({ children: content });
}
