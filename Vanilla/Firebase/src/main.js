import { h, replaceContent } from './core/dom.js';
import { currentPath, navigateTo, subscribeRoute } from './core/router.js';
import { ensureDefaultAdminSeeded, signOut, subscribeSession } from './lib/auth.js';
import { applyThemeSettings, loadSettingsForUser } from './lib/settings.js';
import { Logo } from './components/ui.js';
import { renderContactPage } from './views/contactPage.js';
import { renderGalleryPage } from './views/galleryPage.js';
import { renderLoginPage } from './views/loginPage.js';
import { renderNotFoundPage } from './views/notFoundPage.js';
import { renderPublicHome } from './views/publicHome.js';
import { createAdminView } from './views/adminView.js';
import { createStudentView } from './views/studentView.js';
import { createTeacherView } from './views/teacherView.js';

const rootEl = document.getElementById('root') || document.body;

let routePath = currentPath();
let sessionProfile = null;
let activeAppCtrl = null;
let activeUserKey = '';

function cleanupActiveApp() {
  if (activeAppCtrl) {
    activeAppCtrl.cleanup?.();
    activeAppCtrl = null;
    activeUserKey = '';
  }
}

function renderRetiredRoleScreen() {
  return h(
    'div',
    { className: 'boot', style: { padding: '24px' } },
    h(
      'div',
      { className: 'panel', style: { maxWidth: '460px', width: '100%', textAlign: 'center', padding: '28px' } },
      h('div', { style: { display: 'flex', justifyContent: 'center', marginBottom: '12px' } }, Logo({ size: 42 })),
      h('h1', { style: { fontSize: '20px', marginBottom: '8px' } }, 'Compte désactivé'),
      h(
        'p',
        { className: 'muted', style: { fontSize: '13.5px', lineHeight: 1.55, marginBottom: '18px' } },
        'Les comptes surveillant ont été retirés de la plateforme. Contactez l’administration pour obtenir un nouvel accès.',
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'btn btn-primary',
          onClick: () => {
            void signOut();
          },
        },
        'Retourner à l’accueil',
      ),
    ),
  );
}

function renderRoute() {
  try {
    if (sessionProfile) {
      if (routePath === '/connexion') {
        navigateTo('/', { replace: true });
        return;
      }

      if (sessionProfile.role === 'surveillant') {
        cleanupActiveApp();
        replaceContent(rootEl, renderRetiredRoleScreen());
        return;
      }

      const key = `${sessionProfile.id}:${sessionProfile.role}`;
      if (activeAppCtrl && activeUserKey === key) {
        activeAppCtrl.updateProfile(sessionProfile);
        return;
      }

      cleanupActiveApp();
      if (sessionProfile.role === 'student') {
        activeAppCtrl = createStudentView({ profile: sessionProfile });
      } else if (sessionProfile.role === 'teacher') {
        activeAppCtrl = createTeacherView({ profile: sessionProfile });
      } else {
        activeAppCtrl = createAdminView({ profile: sessionProfile });
      }
      activeUserKey = key;
      replaceContent(rootEl, activeAppCtrl.el);
      return;
    }

    cleanupActiveApp();
    applyThemeSettings(null);

    const openSignIn = () => navigateTo('/connexion');

    if (routePath === '/connexion') {
      void ensureDefaultAdminSeeded().catch(() => {});
      replaceContent(
        rootEl,
        renderLoginPage({
          onSignedIn: () => {
            navigateTo('/', { replace: true });
          },
        }),
      );
      return;
    }

    if (routePath === '/galerie') {
      replaceContent(rootEl, renderGalleryPage({ onSignIn: openSignIn }));
      return;
    }

    if (routePath === '/contact') {
      replaceContent(rootEl, renderContactPage({ onSignIn: openSignIn }));
      return;
    }

    if (routePath === '/' || routePath === '') {
      replaceContent(rootEl, renderPublicHome({ onSignIn: openSignIn }));
      return;
    }

    replaceContent(rootEl, renderNotFoundPage({ onSignIn: openSignIn }));
  } catch (err) {
    cleanupActiveApp();
    replaceContent(
      rootEl,
      h(
        'div',
        { className: 'boot', style: { padding: '24px' } },
        h(
          'div',
          { className: 'panel', style: { maxWidth: '460px', width: '100%' } },
          h('h1', { style: { fontSize: '20px', marginBottom: '8px' } }, 'Une erreur est survenue'),
          h(
            'p',
            { className: 'muted', style: { fontSize: '13.5px', lineHeight: 1.5, marginBottom: '16px' } },
            err instanceof Error ? err.message : 'L’affichage de la page a rencontré un problème.',
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'btn btn-primary',
              onClick: () => window.location.reload(),
            },
            'Recharger la page',
          ),
        ),
      ),
    );
  }
}

subscribeRoute((nextPath) => {
  routePath = nextPath;
  renderRoute();
});

subscribeSession((nextProfile) => {
  const prevId = sessionProfile?.id ?? null;
  sessionProfile = nextProfile;
  if (nextProfile?.id && nextProfile.id !== prevId) {
    void loadSettingsForUser(nextProfile.id).catch(() => {});
  } else if (!nextProfile) {
    void loadSettingsForUser(null);
  }
  renderRoute();
});
