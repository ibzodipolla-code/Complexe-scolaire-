/**
 * Galerie & Campus
 */
import { h } from '../core/dom.js';
import { renderPublicLayout } from './publicLayout.js';

export function renderGalleryPage() {
  const images = [
    { src: '/logos/admin/01.webp', title: 'Bâtiment Principal' },
    { src: '/logos/admin/02.webp', title: 'Laboratoire Informatique' },
    { src: '/logos/admin/03.webp', title: 'Bibliothèque & Centre de Documentation' },
    { src: '/logos/admin/04.webp', title: 'Cour de Récréation' },
    { src: '/logos/admin/05.webp', title: 'Salle de Classe Élémentaire' },
    { src: '/logos/admin/06.webp', title: 'Espace Polyvalent' }
  ];

  const content = h('main', { className: 'pv-main' },
    h('div', { className: 'pv-container pv-section' },
      h('h1', { className: 'pv-h1' }, 'Galerie & Campus CSSE'),
      h('p', { className: 'pv-muted' }, 'Découvrez nos installations modernes conçues pour offrir un cadre d’étude idéal.'),
      h('div', { className: 'pv-grid-3' },
        images.map(img =>
          h('div', { className: 'pv-card pv-card--img' },
            h('img', { src: img.src, alt: img.title, className: 'pv-gallery__img' }),
            h('h4', { className: 'pv-gallery__title' }, img.title)
          )
        )
      )
    )
  );
  return renderPublicLayout({ children: content });
}
