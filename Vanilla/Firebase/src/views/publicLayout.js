import { h } from '../core/dom.js';
import { IconHome, IconPhotoStack, IconPinPhone, MapPin, X } from '../core/icons.js';
import { currentPath, navigateTo, routeHref } from '../core/router.js';
import { Logo } from '../components/ui.js';

const PAGES = [
  { to: '/', label: 'Accueil', Icon: IconHome },
  { to: '/galerie', label: 'Galerie', Icon: IconPhotoStack },
  { to: '/contact', label: 'Contact', Icon: IconPinPhone },
];

export function scrollToPublicSection(id) {
  const path = currentPath();
  if (path !== '/') {
    navigateTo('/');
    setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
    return;
  }
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function PublicLayout({ onSignIn, children }) {
  const path = currentPath();
  let drawerEl = null;
  let burgerBtn = null;
  let closeBtn = null;
  let keyHandler = null;

  function closeMenu() {
    document.body.style.overflow = '';
    if (keyHandler) {
      window.removeEventListener('keydown', keyHandler);
      keyHandler = null;
    }
    if (drawerEl && drawerEl.parentNode) {
      drawerEl.parentNode.removeChild(drawerEl);
      drawerEl = null;
    }
    burgerBtn?.setAttribute('aria-expanded', 'false');
    burgerBtn?.setAttribute('aria-label', 'Ouvrir le menu');
  }

  function openMenu() {
    if (drawerEl) return;
    document.body.style.overflow = 'hidden';
    burgerBtn?.setAttribute('aria-expanded', 'true');
    burgerBtn?.setAttribute('aria-label', 'Fermer le menu');

    closeBtn = h(
      'button',
      {
        className: 'pv-drawer-close',
        type: 'button',
        'aria-label': 'Fermer le menu',
        onClick: () => {
          closeMenu();
          burgerBtn?.focus();
        },
      },
      X({ size: 20 }),
    );

    drawerEl = h(
      'div',
      {
        className: 'pv-drawer',
        id: 'pv-menu-mobile',
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': 'Menu de navigation',
      },
      h(
        'div',
        { className: 'pv-drawer-top' },
        h(
          'a',
          {
            className: 'pv-brand pv-brand--drawer',
            href: routeHref('/'),
            onClick: (e) => {
              e.preventDefault();
              closeMenu();
              navigateTo('/');
            },
          },
          Logo({ size: 40 }),
          h(
            'span',
            { className: 'pv-brand-text' },
            h('strong', null, 'CSSE Sada Tamimou Wane'),
            h('small', null, 'Lycée scientifique d’excellence'),
          ),
        ),
        closeBtn,
      ),
      h(
        'nav',
        { className: 'pv-drawer-nav', 'aria-label': 'Pages du site' },
        ...PAGES.map((page) => {
          const active = path === page.to;
          return h(
            'a',
            {
              href: routeHref(page.to),
              className: active ? 'pv-drawer-link active' : 'pv-drawer-link',
              'aria-current': active ? 'page' : null,
              onClick: (e) => {
                e.preventDefault();
                closeMenu();
                navigateTo(page.to);
              },
            },
            h('span', { className: 'pv-drawer-icon', 'aria-hidden': 'true' }, page.Icon({ size: 22 })),
            h('span', { className: 'pv-drawer-label' }, page.label),
          );
        }),
      ),
      h(
        'div',
        { className: 'pv-drawer-foot' },
        h(
          'button',
          {
            className: 'pv-btn pv-btn--gold pv-btn--block',
            type: 'button',
            onClick: () => {
              closeMenu();
              onSignIn();
            },
          },
          'Accéder à mon espace',
        ),
        h(
          'p',
          { className: 'pv-drawer-hint' },
          'Élèves, professeurs et administration se connectent avec les identifiants remis par le lycée.',
        ),
      ),
    );

    keyHandler = (event) => {
      if (event.key === 'Escape') {
        closeMenu();
        burgerBtn?.focus();
      }
    };
    window.addEventListener('keydown', keyHandler);
    pvRoot.appendChild(drawerEl);
    closeBtn.focus();
  }

  burgerBtn = h(
    'button',
    {
      className: 'pv-burger',
      type: 'button',
      'aria-label': 'Ouvrir le menu',
      'aria-expanded': 'false',
      'aria-controls': 'pv-menu-mobile',
      onClick: () => {
        if (drawerEl) closeMenu();
        else openMenu();
      },
    },
    h('span', { className: 'pv-burger-lines', 'aria-hidden': 'true' }, h('span'), h('span'), h('span')),
  );

  const navLinks = PAGES.map((page) => {
    const active = path === page.to;
    return h(
      'a',
      {
        href: routeHref(page.to),
        className: active ? 'pv-nav-link active' : 'pv-nav-link',
        'aria-current': active ? 'page' : null,
        onClick: (e) => {
          e.preventDefault();
          closeMenu();
          navigateTo(page.to);
        },
      },
      h('span', { className: 'pv-nav-icon', 'aria-hidden': 'true' }, page.Icon({ size: 17 })),
      page.label,
    );
  });

  const navHandler = (to) => (e) => {
    e.preventDefault();
    navigateTo(to);
  };

  const pvRoot = h(
    'div',
    { className: 'pv' },
    h(
      'a',
      {
        className: 'pv-skip',
        href: '#contenu',
        onClick: (e) => {
          e.preventDefault();
          document.getElementById('contenu')?.focus?.();
          document.getElementById('contenu')?.scrollIntoView({ behavior: 'smooth' });
        },
      },
      'Aller au contenu principal',
    ),
    h(
      'header',
      { className: 'pv-header' },
      h(
        'div',
        { className: 'pv-header-inner' },
        h(
          'a',
          {
            className: 'pv-brand',
            href: routeHref('/'),
            'aria-label': 'CSSE Sada Tamimou Wane, retour à l’accueil',
            onClick: (e) => {
              e.preventDefault();
              closeMenu();
              navigateTo('/');
            },
          },
          Logo({ size: 44 }),
          h(
            'span',
            { className: 'pv-brand-text' },
            h('strong', null, 'CSSE Sada Tamimou Wane'),
            h('small', null, 'Lycée scientifique d’excellence'),
          ),
        ),
        h('nav', { className: 'pv-nav', 'aria-label': 'Pages du site' }, ...navLinks),
        h(
          'div',
          { className: 'pv-header-actions' },
          h(
            'button',
            {
              className: 'pv-btn pv-btn--navy pv-btn--sm',
              type: 'button',
              onClick: onSignIn,
            },
            'Mon espace',
          ),
          burgerBtn,
        ),
      ),
    ),
    children,
    h(
      'footer',
      { className: 'pv-footer' },
      h(
        'div',
        { className: 'pv-container pv-footer-grid' },
        h(
          'div',
          { className: 'pv-footer-brand' },
          h(
            'div',
            { className: 'pv-footer-logo' },
            Logo({ size: 48 }),
            h(
              'div',
              null,
              h('strong', null, 'CSSE Sada Tamimou Wane'),
              h('small', null, 'Lycée scientifique d’excellence'),
            ),
          ),
          h(
            'p',
            null,
            'Lycée privé à Mbour. Classes de la Seconde S à la Terminale S2, préparation au baccalauréat série S.',
          ),
          h('p', { className: 'pv-footer-place' }, MapPin({ size: 15 }), ' Mbour, Sénégal'),
        ),
        h(
          'nav',
          { className: 'pv-footer-col', 'aria-label': 'Pages du site (pied de page)' },
          h('h2', null, 'Pages'),
          h(
            'ul',
            null,
            ...PAGES.map((page) =>
              h('li', null, h('a', { href: routeHref(page.to), onClick: navHandler(page.to) }, page.label)),
            ),
            h('li', null, h('button', { type: 'button', onClick: onSignIn }, 'Mon espace')),
          ),
        ),
        h(
          'div',
          { className: 'pv-footer-col' },
          h('h2', null, 'L’établissement'),
          h(
            'ul',
            null,
            h('li', null, h('a', { href: routeHref('/contact'), onClick: navHandler('/contact') }, 'Nous contacter')),
            h('li', null, h('a', { href: routeHref('/galerie'), onClick: navHandler('/galerie') }, 'La galerie')),
            h(
              'li',
              null,
              h(
                'a',
                {
                  href: '#formations',
                  onClick: (e) => {
                    e.preventDefault();
                    scrollToPublicSection('formations');
                  },
                },
                'Nos classes',
              ),
            ),
            h(
              'li',
              null,
              h(
                'a',
                {
                  href: '#actualites',
                  onClick: (e) => {
                    e.preventDefault();
                    scrollToPublicSection('actualites');
                  },
                },
                'Les actualités',
              ),
            ),
          ),
        ),
      ),
      h(
        'div',
        { className: 'pv-footer-bar' },
        h(
          'div',
          { className: 'pv-container pv-footer-bar-inner' },
          h('span', null, `© ${new Date().getFullYear()} CSSE Sada Tamimou Wane, Mbour, Sénégal`),
          h('button', { type: 'button', onClick: onSignIn }, 'Espace privé'),
        ),
      ),
    ),
  );
  return pvRoot;
}
