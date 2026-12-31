/**
 * Page d'accueil publique
 */
import { h } from '../core/dom.js';
import { navigateTo } from '../core/router.js';
import { renderPublicLayout } from './publicLayout.js';

export function renderPublicHome() {
  const content = h('main', { className: 'pv-main' },
    h('section', { className: 'pv-hero' },
      h('div', { className: 'pv-container pv-hero__grid' },
        h('div', { className: 'pv-hero__col' },
          h('span', { className: 'pv-badge' }, 'Rentrée 2025-2026'),
          h('h1', { className: 'pv-h1' }, 'Former l’élite de demain avec rigueur et valeurs'),
          h('p', { className: 'pv-lead' }, 'Bienvenue au Groupe Scolaire Sada Sadio (CSSE). Un cadre d’apprentissage moderne, sécurisé et exigeant pour le plein épanouissement de vos enfants.'),
          h('div', { className: 'pv-cta-group' },
            h('button', { className: 'pv-btn pv-btn--navy', onclick: () => navigateTo('/connexion') }, 'Accéder à l’ENT'),
            h('button', { className: 'pv-btn pv-btn--outline', onclick: () => navigateTo('/galerie') }, 'Découvrir le campus')
          )
        ),
        h('div', { className: 'pv-hero__imgbox' },
          h('img', { src: '/logos/admin/01.webp', alt: 'Campus CSSE', className: 'pv-hero__img' })
        )
      )
    ),
    h('section', { className: 'pv-section' },
      h('div', { className: 'pv-container' },
        h('h2', { className: 'pv-h2' }, 'Nos Cycles d’Enseignement'),
        h('div', { className: 'pv-grid-3' },
          h('div', { className: 'pv-card' },
            h('h3', null, 'Préscolaire & Maternel'),
            h('p', null, 'Éveil sensoriel, bilinguisme précoce et ateliers ludiques dans un espace dédié.')
          ),
          h('div', { className: 'pv-card' },
            h('h3', null, 'Enseignement Élémentaire'),
            h('p', null, 'Maîtrise des fondamentaux (français, mathématiques), sciences et citoyenneté.')
          ),
          h('div', { className: 'pv-card' },
            h('h3', null, 'Collège & Secondaire'),
            h('p', null, 'Préparation rigoureuse aux examens officiels (BFEM, concours) et orientation personnalisée.')
          )
        )
      )
    )
  );
  return renderPublicLayout({ children: content });
}
