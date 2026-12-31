/**
 * Point d'entrée principal Vanilla Firebase SPA
 */
import { currentPath, subscribeRoute, navigateTo } from './core/router.js';
import { replaceContent, h } from './core/dom.js';
import { getCurrentUser, subscribeSession } from './lib/db.js';

import { renderPublicHome } from './views/publicHome.js';
import { renderGalleryPage } from './views/galleryPage.js';
import { renderContactPage } from './views/contactPage.js';
import { renderNotFoundPage } from './views/notFoundPage.js';
import { renderLoginPage } from './views/loginPage.js';
import { renderAppShell } from './views/appShell.js';
import { renderSettingsView } from './views/settingsView.js';
import { renderMessengerView } from './views/messengerView.js';
import { renderMailboxView } from './views/mailboxView.js';
import { renderStudentView } from './views/studentView.js';
import { renderTeacherView } from './views/teacherView.js';
import { renderAdminView } from './views/adminView.js';

let currentTab = 'dashboard';

function renderApp() {
  const root = document.getElementById('app');
  if (!root) return;

  const user = getCurrentUser();
  const path = currentPath();

  if (user) {
    let viewContent;
    if (currentTab === 'settings') viewContent = renderSettingsView({ profile: user });
    else if (currentTab === 'messenger') viewContent = renderMessengerView({ profile: user });
    else if (currentTab === 'mailbox') viewContent = renderMailboxView({ profile: user });
    else {
      if (user.role === 'admin') viewContent = renderAdminView({ profile: user });
      else if (user.role === 'teacher') viewContent = renderTeacherView({ profile: user });
      else viewContent = renderStudentView({ profile: user });
    }

    const shell = renderAppShell({
      profile: user,
      activeTab: currentTab,
      onTabChange: (tab) => {
        currentTab = tab;
        renderApp();
      },
      children: viewContent
    });
    replaceContent(root, shell);
    return;
  }

  let page;
  if (path === '/' || path === '') page = renderPublicHome();
  else if (path === '/galerie') page = renderGalleryPage();
  else if (path === '/contact') page = renderContactPage();
  else if (path === '/connexion') page = renderLoginPage();
  else page = renderNotFoundPage();

  replaceContent(root, page);
}

document.addEventListener('DOMContentLoaded', () => {
  subscribeRoute(() => renderApp());
  subscribeSession(() => renderApp());
});
