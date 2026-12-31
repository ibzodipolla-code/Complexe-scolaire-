import { h, replaceContent } from '../core/dom.js';
import { ChevronRight, IconSliders, Menu, X } from '../core/icons.js';
import { displayIdentifier, roleLabel } from '../lib/types.js';
import { Logo, UserAvatar } from '../components/ui.js';

export function AppShell({
  profile,
  nav,
  active,
  subPage = null,
  onNavigate,
  fullBleed = false,
  children,
}) {
  let drawerOpen = false;
  const sidebarEl = h('aside', { className: 'sidebar' });
  const veilEl = h('div', {
    className: 'drawer-veil',
    role: 'presentation',
    style: { display: 'none' },
    onClick: () => setDrawer(false),
  });

  function setDrawer(open) {
    drawerOpen = open;
    sidebarEl.className = open ? 'sidebar open' : 'sidebar';
    veilEl.style.display = open ? 'block' : 'none';
  }

  function goTo(id) {
    setDrawer(false);
    onNavigate(id);
  }

  const currentLabel =
    active === 'settings'
      ? 'Paramètres'
      : (nav.find((entry) => entry.id === active)?.label ?? 'Vue générale');
  const canReturnToRoot = active !== 'overview' || Boolean(subPage);

  replaceContent(
    sidebarEl,
    h(
      'div',
      { className: 'sidebar-brand' },
      Logo({ size: 30 }),
      h(
        'span',
        { className: 'sidebar-brand-text' },
        h('strong', null, 'CSSE-SADA'),
        h('small', null, 'TAMIMOU WANE'),
      ),
      h(
        'button',
        {
          className: 'icon-btn sidebar-close',
          type: 'button',
          'aria-label': 'Fermer le menu',
          onClick: () => setDrawer(false),
        },
        X({ size: 18 }),
      ),
    ),
    h(
      'nav',
      { className: 'sidebar-nav', 'aria-label': 'Navigation de l’espace' },
      ...nav.map((entry) =>
        h(
          'button',
          {
            type: 'button',
            className: active === entry.id ? 'active' : '',
            title: entry.label,
            onClick: () => goTo(entry.id),
          },
          entry.icon,
          h('span', null, entry.label),
        ),
      ),
    ),
    h(
      'div',
      { className: 'sidebar-footer' },
      h(
        'button',
        {
          type: 'button',
          className: active === 'settings' ? 'sidebar-settings-btn active' : 'sidebar-settings-btn',
          title: 'Paramètres',
          'aria-label': 'Paramètres',
          onClick: () => goTo('settings'),
        },
        UserAvatar({ profile, size: 30, radius: 6, className: 'sidebar-user-logo' }),
        h('span', { className: 'sidebar-settings-label' }, 'Paramètres'),
        IconSliders({ size: 15, className: 'sidebar-settings-icon' }),
      ),
    ),
  );

  const crumbNodes = [];
  if (canReturnToRoot) {
    crumbNodes.push(
      h(
        'button',
        {
          type: 'button',
          className: 'topbar-crumb-link',
          title: `Retourner à ${roleLabel(profile.role)}`,
          onClick: () => goTo('overview'),
        },
        roleLabel(profile.role),
      ),
    );
  } else {
    crumbNodes.push(h('span', { className: 'topbar-crumb-root' }, roleLabel(profile.role)));
  }

  crumbNodes.push(ChevronRight({ size: 14, className: 'topbar-crumb-sep' }));

  if (subPage) {
    crumbNodes.push(
      h(
        'button',
        {
          type: 'button',
          className: 'topbar-crumb-link',
          title: `Retourner à ${currentLabel}`,
          onClick: () => goTo(active),
        },
        currentLabel,
      ),
      ChevronRight({ size: 14, className: 'topbar-crumb-sep' }),
      h('span', { className: 'topbar-crumb-current' }, subPage),
    );
  } else {
    crumbNodes.push(h('span', { className: 'topbar-crumb-current' }, currentLabel));
  }

  return h(
    'div',
    { className: 'shell-app' },
    sidebarEl,
    veilEl,
    h(
      'div',
      { className: 'shell-main' },
      h(
        'header',
        { className: 'topbar' },
        h(
          'button',
          {
            className: 'icon-btn burger',
            type: 'button',
            'aria-label': 'Basculer le menu',
            onClick: () => setDrawer(!drawerOpen),
          },
          Menu({ size: 18 }),
        ),
        h('nav', { className: 'topbar-breadcrumb', 'aria-label': 'Fil d’Ariane' }, ...crumbNodes),
        h(
          'div',
          { className: 'topbar-right' },
          h(
            'button',
            {
              type: 'button',
              className: 'who',
              title: 'Ouvrir les paramètres du compte',
              onClick: () => goTo('settings'),
            },
            UserAvatar({ profile, size: 32, radius: 8 }),
            h(
              'span',
              { className: 'who-text' },
              h('strong', null, profile.full_name),
              h('small', null, displayIdentifier(profile)),
            ),
          ),
        ),
      ),
      h('main', { className: fullBleed ? 'content content-full' : 'content' }, children),
    ),
  );
}
