import { h } from '../core/dom.js';
import { navigateTo, routeHref } from '../core/router.js';
import { PublicLayout, scrollToPublicSection } from './publicLayout.js';

const HERO_IMAGE = './1797890138954.jpg';
const LEVELS = ['Seconde S', 'Première S1', 'Première S2', 'Terminale S1', 'Terminale S2'];

export function renderPublicHome({ onSignIn }) {
  return PublicLayout({
    onSignIn,
    children: h(
      'main',
      { className: 'pv-main', id: 'contenu' },
      h(
        'section',
        { className: 'pv-hero', 'aria-label': 'Présentation du lycée' },
        h('img', {
          className: 'pv-hero-media',
          src: HERO_IMAGE,
          alt: 'Élèves du CSSE Sada Tamimou Wane à Mbour',
        }),
        h('div', { className: 'pv-hero-scrim', 'aria-hidden': 'true' }),
        h(
          'div',
          { className: 'pv-container pv-hero-inner' },
          h('h1', { className: 'pv-title' }, 'Un lycée privé scientifique à Mbour'),
          h(
            'p',
            { className: 'pv-lead' },
            'Le CSSE Sada Tamimou Wane prépare au baccalauréat série S en cinq niveaux, de la Seconde S à la Terminale S2. Les effectifs par classe sont contenus et les professeurs suivent leurs classes toute l’année.',
          ),
          h(
            'div',
            { className: 'pv-hero-actions' },
            h(
              'a',
              {
                className: 'pv-btn pv-btn--gold',
                href: '#formations',
                onClick: (e) => {
                  e.preventDefault();
                  scrollToPublicSection('formations');
                },
              },
              'Nos classes',
            ),
            h(
              'a',
              {
                className: 'pv-btn pv-btn--ghost',
                href: routeHref('/contact'),
                onClick: (e) => {
                  e.preventDefault();
                  navigateTo('/contact');
                },
              },
              'Nous contacter',
            ),
          ),
        ),
      ),
      h(
        'section',
        { className: 'pv-section', id: 'a-propos' },
        h(
          'div',
          { className: 'pv-container' },
          h(
            'div',
            { className: 'pv-about-grid' },
            h(
              'div',
              { className: 'pv-about-copy' },
              h('h2', { className: 'pv-h2' }, 'L’établissement'),
              h(
                'p',
                null,
                'Le CSSE Sada Tamimou Wane est un lycée privé de Mbour. Il accueille uniquement des classes scientifiques, de la Seconde S à la Terminale S2.',
              ),
              h(
                'p',
                null,
                'Les effectifs sont contenus. Les professeurs suivent leurs classes sur l’année entière, jusqu’au baccalauréat.',
              ),
            ),
            h(
              'div',
              { className: 'pv-facts' },
              h('h3', null, 'En bref'),
              h(
                'ul',
                null,
                h('li', null, 'Cinq niveaux, de la Seconde S à la Terminale S2.'),
                h('li', null, 'Effectifs contenus par classe.'),
                h('li', null, 'L’année scolaire se déroule sans interruption.'),
                h('li', null, 'Préparation au baccalauréat série S.'),
              ),
            ),
          ),
        ),
      ),
      h(
        'section',
        { className: 'pv-section pv-section--navy', id: 'formations' },
        h(
          'div',
          { className: 'pv-container' },
          h('h2', { className: 'pv-h2' }, 'Nos classes'),
          h('p', { className: 'pv-section-sub' }, 'Cinq niveaux préparent au baccalauréat série S.'),
          h(
            'ol',
            { className: 'pv-level-list' },
            ...LEVELS.map((name) =>
              h(
                'li',
                { className: 'pv-level-row' },
                h('strong', null, name),
                h('span', { className: 'pv-level-note' }, 'Série S'),
              ),
            ),
          ),
        ),
      ),
      h(
        'section',
        { className: 'pv-section', id: 'actualites' },
        h(
          'div',
          { className: 'pv-container' },
          h('h2', { className: 'pv-h2' }, 'Actualités'),
          h(
            'div',
            { className: 'pv-notice' },
            h(
              'p',
              null,
              'Aucune actualité publiée pour le moment. Les annonces de l’établissement (rentrée, compositions, résultats) paraîtront ici.',
            ),
          ),
        ),
      ),
      h(
        'section',
        { className: 'pv-section pv-section--tight', 'aria-label': 'Contacter le lycée' },
        h(
          'div',
          { className: 'pv-container' },
          h(
            'div',
            { className: 'pv-cta' },
            h('h2', { className: 'pv-cta-title' }, 'Visiter le lycée'),
            h('p', null, 'Pour organiser une visite ou poser une question, écrivez à l’administration.'),
            h(
              'div',
              { className: 'pv-cta-actions' },
              h(
                'a',
                {
                  className: 'pv-btn pv-btn--gold',
                  href: routeHref('/contact'),
                  onClick: (e) => {
                    e.preventDefault();
                    navigateTo('/contact');
                  },
                },
                'Nous contacter',
              ),
              h(
                'a',
                {
                  className: 'pv-btn pv-btn--ghost',
                  href: routeHref('/galerie'),
                  onClick: (e) => {
                    e.preventDefault();
                    navigateTo('/galerie');
                  },
                },
                'Voir la galerie',
              ),
            ),
          ),
        ),
      ),
    ),
  });
}
