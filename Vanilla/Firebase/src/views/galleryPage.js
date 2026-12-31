import { h, replaceContent } from '../core/dom.js';
import { IconPhotoStack } from '../core/icons.js';
import { navigateTo, routeHref } from '../core/router.js';
import { fetchGalleryPublic } from '../lib/school.js';
import { isSafeMediaUrl } from '../lib/storage.js';
import { PublicLayout } from './publicLayout.js';

export function renderGalleryPage({ onSignIn }) {
  const slot = h('div', null, h('p', { className: 'pv-muted', role: 'status' }, 'Chargement de la galerie…'));

  void fetchGalleryPublic().then((rows) => {
    if (!slot.isConnected) return;
    const valid = rows.filter((row) => isSafeMediaUrl(row.image_url));
    if (valid.length === 0) {
      replaceContent(
        slot,
        h(
          'div',
          { className: 'pv-empty' },
          h('span', { className: 'pv-empty-icon', 'aria-hidden': 'true' }, IconPhotoStack({ size: 32 })),
          h('strong', null, 'La galerie est vide pour le moment'),
          h('p', null, 'L’administration publiera ici les photos de l’établissement et de la vie du lycée.'),
        ),
      );
      return;
    }

    replaceContent(
      slot,
      h(
        'div',
        { className: 'pv-gallery-grid' },
        ...valid.map((item) =>
          h(
            'figure',
            { className: 'pv-figure' },
            h('img', {
              src: item.image_url,
              alt: item.title || 'Image de la vie scolaire',
              loading: 'lazy',
              referrerPolicy: 'no-referrer',
            }),
            item.title ? h('figcaption', null, item.title) : null,
          ),
        ),
      ),
    );
  });

  return PublicLayout({
    onSignIn,
    children: h(
      'main',
      { className: 'pv-main', id: 'contenu' },
      h(
        'header',
        { className: 'pv-page-head' },
        h(
          'div',
          { className: 'pv-container' },
          h('h1', { className: 'pv-h1' }, 'Galerie'),
          h(
            'p',
            { className: 'pv-page-intro' },
            'Photos de l’établissement et de la vie scolaire, publiées par l’administration.',
          ),
        ),
      ),
      h(
        'section',
        { className: 'pv-section pv-section--tight', 'aria-label': 'Images de la galerie' },
        h(
          'div',
          { className: 'pv-container' },
          slot,
          h(
            'p',
            { className: 'pv-gallery-cta' },
            'Pour visiter l’établissement, ',
            h(
              'a',
              {
                href: routeHref('/contact'),
                onClick: (e) => {
                  e.preventDefault();
                  navigateTo('/contact');
                },
              },
              'prenez rendez-vous',
            ),
            ' avec l’administration.',
          ),
        ),
      ),
    ),
  });
}
