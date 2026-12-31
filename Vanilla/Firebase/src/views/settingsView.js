import { h, replaceContent } from '../core/dom.js';
import { Building2, Check, ChevronRight, LogOut, Palette, ShieldCheck, Upload, UserRound } from '../core/icons.js';
import { navigateTo } from '../core/router.js';
import { isWebpAvatar } from '../lib/avatars.js';
import { changePassword, signOut, updateOwnAvatar, updateOwnFullName } from '../lib/auth.js';
import { compressImageToWebp } from '../lib/imageWebp.js';
import { loadSettingsForUser, saveAppSettings, saveUserSettings, subscribeSettings } from '../lib/settings.js';
import { displayIdentifier, roleLabel } from '../lib/types.js';
import { openConfirmDialog, PageHeader, UserAvatar } from '../components/ui.js';

const THEMES = [
  { value: 'light', label: 'Clair' },
  { value: 'dark', label: 'Sombre' },
];

const ACCENTS = [
  { value: 'green', label: 'Vert institutionnel', color: '#0e6248' },
  { value: 'blue', label: 'Bleu académique', color: '#21517a' },
  { value: 'slate', label: 'Ardoise neutre', color: '#334155' },
];

const SECTION_LABELS = {
  account: 'Compte',
  appearance: 'Apparence',
  security: 'Sécurité',
  school: 'Établissement',
};

export function createSettingsView({ profile, onSectionChange = null }) {
  const root = h('div');
  const mq = window.matchMedia('(min-width: 901px)');
  let isDesktop = mq.matches;
  let section = isDesktop ? 'account' : null;
  const isAdmin = profile.role === 'admin';
  let settingsState = null;

  // Account local state
  let fullName = profile.full_name || '';
  let nameMsg = null;
  let nameErr = null;
  let nameBusy = false;
  let avatarBusy = false;
  let avatarMsg = null;
  let avatarErr = null;

  // Security local state
  let newPassword = '';
  let confirmPassword = '';
  let secErr = null;
  let secMsg = null;
  let secBusy = false;

  // School local state
  let contactEmail = '';
  let noteLimit = '';
  let annLimit = '';
  let schoolMsg = null;
  let schoolErr = null;
  let schoolSynced = false;

  function effectiveSection() {
    if (section === 'school' && !isAdmin) return isDesktop ? 'account' : null;
    return section;
  }

  function notifySection() {
    const eff = effectiveSection();
    onSectionChange?.(eff ? SECTION_LABELS[eff] : null);
  }

  function buildSections() {
    const items = [
      { id: 'account', title: 'Compte', description: 'Logo, nom et déconnexion', icon: UserRound({ size: 18 }) },
      { id: 'appearance', title: 'Apparence', description: 'Thème, couleur et texte', icon: Palette({ size: 18 }) },
      { id: 'security', title: 'Sécurité', description: 'Mot de passe', icon: ShieldCheck({ size: 18 }) },
    ];
    if (isAdmin) {
      items.push({ id: 'school', title: 'Établissement', description: 'Contact et limites', icon: Building2({ size: 18 }) });
    }
    return items;
  }

  function renderAccountPanel() {
    const hasCustomWebp = isWebpAvatar(profile.avatar);
    const avatarSubtitle = hasCustomWebp ? 'Image personnelle (WebP)' : 'Logo par défaut';

    const fileInput = h('input', {
      type: 'file',
      accept: 'image/*',
      hidden: true,
      tabIndex: -1,
      'aria-hidden': 'true',
      onChange: async (event) => {
        const file = event.currentTarget.files?.[0] ?? null;
        event.currentTarget.value = '';
        if (!file || avatarBusy) return;
        avatarBusy = true;
        avatarErr = null;
        avatarMsg = null;
        render();
        try {
          const compressed = await compressImageToWebp(file);
          const err = await updateOwnAvatar(profile, compressed.dataUrl);
          if (err) {
            avatarErr = err;
            return;
          }
          profile = { ...profile, avatar: compressed.dataUrl };
          const kb = (compressed.byteLength / 1024).toFixed(1).replace('.', ',');
          avatarMsg = `Logo mis à jour (${kb} Ko en WebP).`;
        } catch (e) {
          avatarErr = e instanceof Error ? e.message : 'L’image n’a pas pu être compressée.';
        } finally {
          avatarBusy = false;
          render();
        }
      },
    });

    const saveNameBtn = h(
      'button',
      {
        className: 'btn btn-primary',
        type: 'button',
        disabled: nameBusy || fullName.trim() === profile.full_name,
        onClick: async () => {
          const value = fullName.trim();
          if (value.length < 2) {
            nameErr = 'Nom trop court.';
            nameMsg = null;
            render();
            return;
          }
          if (value === profile.full_name) {
            nameErr = null;
            render();
            return;
          }
          nameBusy = true;
          nameErr = null;
          nameMsg = null;
          render();
          const message = await updateOwnFullName(profile.id, value);
          nameBusy = false;
          if (message) {
            nameErr = message;
            render();
            return;
          }
          profile = { ...profile, full_name: value };
          nameMsg = 'Enregistré.';
          render();
        },
      },
      nameBusy ? 'Enregistrement…' : 'Enregistrer',
    );

    const nameInput = h('input', {
      maxLength: 120,
      value: fullName,
      placeholder: 'Prénom et nom',
      autoComplete: 'name',
      onInput: (e) => {
        fullName = e.currentTarget.value;
        saveNameBtn.disabled = nameBusy || fullName.trim() === profile.full_name;
      },
    });

    return h(
      'section',
      { className: 'panel settings-panel', 'aria-label': 'Compte' },
      h('h2', null, 'Logo du profil'),
      h(
        'div',
        { className: 'avatar-settings-card' },
        UserAvatar({ profile, size: 64, radius: 12 }),
        h(
          'div',
          { className: 'avatar-settings-info' },
          h('strong', null, profile.full_name),
          h('small', null, avatarSubtitle),
          h(
            'div',
            { className: 'avatar-settings-actions' },
            h(
              'button',
              {
                type: 'button',
                className: 'btn btn-small btn-primary',
                disabled: avatarBusy,
                onClick: () => fileInput.click(),
              },
              Upload({ size: 14 }),
              ` ${avatarBusy ? 'Compression WebP…' : 'Changer par une image'}`,
            ),
            fileInput,
          ),
        ),
      ),
      avatarErr ? h('div', { className: 'form-error', role: 'alert' }, avatarErr) : null,
      avatarMsg ? h('div', { className: 'form-success', role: 'status' }, avatarMsg) : null,

      h('h2', { style: { marginTop: '8px' } }, 'Identité du compte'),
      h(
        'div',
        { className: 'form-grid' },
        h(
          'label',
          { className: 'field' },
          h('span', { className: 'field-label' }, h('span', null, 'Nom complet')),
          nameInput,
        ),
        h(
          'div',
          { className: 'field' },
          h('span', { className: 'field-label' }, h('span', null, 'Identifiant')),
          h('input', {
            className: 'mono-id',
            value: displayIdentifier(profile),
            readOnly: true,
            'aria-readonly': 'true',
          }),
        ),
      ),
      nameErr ? h('div', { className: 'form-error', role: 'alert' }, nameErr) : null,
      nameMsg ? h('div', { className: 'form-success', role: 'status' }, nameMsg) : null,
      saveNameBtn,

      h(
        'div',
        { className: 'pair-row', style: { marginTop: '20px' } },
        h('div', null, h('strong', null, 'Rôle'), h('small', null, roleLabel(profile.role))),
      ),

      h(
        'div',
        { className: 'danger-zone' },
        h('div', null, h('strong', { style: { fontSize: '13.5px' } }, 'Session')),
        h(
          'button',
          {
            className: 'btn btn-danger',
            type: 'button',
            onClick: () => {
              openConfirmDialog({
                title: 'Se déconnecter ?',
                message: 'Vous devrez saisir à nouveau votre identifiant et votre mot de passe pour vous reconnecter.',
                confirmLabel: 'Se déconnecter',
                danger: true,
                onConfirm: async () => {
                  await signOut();
                  navigateTo('/');
                },
              });
            },
          },
          LogOut({ size: 15 }),
          ' Déconnexion',
        ),
      ),
    );
  }

  function renderAppearancePanel() {
    const user = settingsState?.user;
    if (!user) {
      return h('section', { className: 'panel' }, h('p', { className: 'muted' }, 'Chargement…'));
    }

    return h(
      'section',
      { className: 'panel settings-panel', 'aria-label': 'Apparence' },
      h(
        'div',
        { className: 'settings-split' },
        h(
          'div',
          { className: 'settings-split-main' },
          h('h2', null, 'Thème d’affichage'),
          h(
            'div',
            { className: 'segment' },
            ...THEMES.map((item) =>
              h(
                'button',
                {
                  type: 'button',
                  className: user.theme === item.value ? 'on' : '',
                  onClick: () => void saveUserSettings({ theme: item.value }),
                },
                item.label,
              ),
            ),
          ),

          h('h2', { style: { marginTop: '22px' } }, 'Couleur principale'),
          h(
            'div',
            { className: 'option-list' },
            ...ACCENTS.map((item) =>
              h(
                'button',
                {
                  type: 'button',
                  className: user.accent === item.value ? 'option-row on' : 'option-row',
                  onClick: () => void saveUserSettings({ accent: item.value }),
                },
                h(
                  'div',
                  { className: 'accent-preview' },
                  h('span', { className: 'accent-dot', style: { background: item.color } }),
                  h('strong', null, item.label),
                ),
                user.accent === item.value ? Check({ size: 16 }) : null,
              ),
            ),
          ),

          h('h2', { style: { marginTop: '22px' } }, 'Échelle du texte'),
          h(
            'div',
            { className: 'segment segment-3' },
            ...[
              { value: 90, label: 'Compact' },
              { value: 100, label: 'Standard' },
              { value: 112, label: 'Grand' },
            ].map((item) =>
              h(
                'button',
                {
                  type: 'button',
                  className: user.font_scale === item.value ? 'on' : '',
                  onClick: () => void saveUserSettings({ font_scale: item.value }),
                },
                item.label,
              ),
            ),
          ),
        ),

        h(
          'aside',
          { className: 'settings-preview', 'aria-label': 'Aperçu de l’affichage' },
          h('span', { className: 'settings-preview-label' }, 'Aperçu'),
          h(
            'div',
            { className: 'settings-preview-card' },
            h('strong', null, 'CSSE-SADA · Tamimou Wane'),
            h('p', null, 'Exemple de texte affiché avec le thème, la couleur principale et l’échelle sélectionnés.'),
            h(
              'div',
              { className: 'settings-preview-actions' },
              h('span', { className: 'btn btn-primary btn-small', 'aria-hidden': 'true' }, 'Bouton principal'),
              h('span', { className: 'btn btn-small', 'aria-hidden': 'true' }, 'Secondaire'),
            ),
          ),
        ),
      ),
    );
  }

  function renderSecurityPanel() {
    const newInput = h('input', {
      required: true,
      type: 'password',
      value: newPassword,
      placeholder: '••••••••',
      autoComplete: 'new-password',
      onInput: (e) => { newPassword = e.currentTarget.value; },
    });
    const confirmInput = h('input', {
      required: true,
      type: 'password',
      value: confirmPassword,
      placeholder: '••••••••',
      autoComplete: 'new-password',
      onInput: (e) => { confirmPassword = e.currentTarget.value; },
    });

    return h(
      'section',
      { className: 'panel settings-panel', 'aria-label': 'Sécurité' },
      h(
        'div',
        { className: 'settings-split' },
        h(
          'div',
          { className: 'settings-split-main' },
          h('h2', null, 'Modifier mon mot de passe'),
          h(
            'form',
            {
              onSubmit: async (event) => {
                event.preventDefault();
                secErr = null;
                secMsg = null;
                if (newPassword.length < 4) {
                  secErr = '4 caractères minimum.';
                  render();
                  return;
                }
                if (newPassword !== confirmPassword) {
                  secErr = 'Les mots de passe diffèrent.';
                  render();
                  return;
                }
                secBusy = true;
                render();
                const message = await changePassword(newPassword);
                secBusy = false;
                if (message) {
                  secErr = message;
                  render();
                  return;
                }
                newPassword = '';
                confirmPassword = '';
                secMsg = 'Mot de passe modifié.';
                render();
              },
            },
            h('label', { className: 'field' }, h('span', { className: 'field-label' }, h('span', null, 'Nouveau mot de passe')), newInput),
            h('label', { className: 'field' }, h('span', { className: 'field-label' }, h('span', null, 'Confirmation')), confirmInput),
            secErr ? h('div', { className: 'form-error', role: 'alert' }, secErr) : null,
            secMsg ? h('div', { className: 'form-success', role: 'status' }, secMsg) : null,
            h('button', { className: 'btn btn-primary', type: 'submit', disabled: secBusy }, secBusy ? 'Modification…' : 'Mettre à jour'),
          ),
        ),
        h(
          'aside',
          { className: 'settings-preview', 'aria-label': 'Recommandations' },
          h('span', { className: 'settings-preview-label' }, 'Bonnes pratiques'),
          h(
            'ul',
            { className: 'settings-tip-list' },
            h('li', null, 'Utilisez au moins 8 caractères en combinant lettres et chiffres.'),
            h('li', null, 'Évitez de réutiliser un mot de passe déjà employé ailleurs.'),
            h('li', null, 'Pensez à vous déconnecter depuis l’onglet Compte sur un ordinateur partagé.'),
          ),
        ),
      ),
    );
  }

  function renderSchoolPanel() {
    const noteMax = settingsState?.noteMax ?? 500;
    const announcementMax = settingsState?.announcementMax ?? 2000;

    return h(
      'section',
      { className: 'panel settings-panel', 'aria-label': 'Établissement' },
      h('h2', null, 'Configuration de l’établissement'),
      h(
        'form',
        {
          onSubmit: async (event) => {
            event.preventDefault();
            schoolMsg = null;
            schoolErr = null;
            const email = contactEmail.trim();
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              schoolErr = 'Email invalide.';
              render();
              return;
            }
            const parsedNote = Number(noteLimit);
            const parsedAnn = Number(annLimit);
            if (!Number.isInteger(parsedNote) || parsedNote < 100 || parsedNote > 5000) {
              schoolErr = 'Notes : 100 à 5000.';
              render();
              return;
            }
            if (!Number.isInteger(parsedAnn) || parsedAnn < 200 || parsedAnn > 10000) {
              schoolErr = 'Annonces : 200 à 10000.';
              render();
              return;
            }
            const err = await saveAppSettings({
              contact_email: email || null,
              max_note_length: parsedNote,
              max_announcement_length: parsedAnn,
            });
            if (err) {
              schoolErr = err;
              render();
              return;
            }
            schoolMsg = 'Paramètres enregistrés.';
            render();
          },
        },
        h(
          'label',
          { className: 'field' },
          h('span', { className: 'field-label' }, h('span', null, 'Email de contact')),
          h('input', {
            value: contactEmail,
            onInput: (e) => { contactEmail = e.currentTarget.value; },
            placeholder: 'contact@csse-sada.sn',
            type: 'email',
            autoComplete: 'off',
          }),
        ),
        h(
          'div',
          { className: 'form-grid' },
          h(
            'label',
            { className: 'field' },
            h('span', { className: 'field-label' }, h('span', null, `Longueur max des notes (${noteMax})`)),
            h('input', {
              type: 'number',
              min: 100,
              max: 5000,
              value: noteLimit,
              onInput: (e) => { noteLimit = e.currentTarget.value; },
            }),
          ),
          h(
            'label',
            { className: 'field' },
            h('span', { className: 'field-label' }, h('span', null, `Longueur max des annonces (${announcementMax})`)),
            h('input', {
              type: 'number',
              min: 200,
              max: 10000,
              value: annLimit,
              onInput: (e) => { annLimit = e.currentTarget.value; },
            }),
          ),
        ),
        schoolErr ? h('div', { className: 'form-error', role: 'alert' }, schoolErr) : null,
        schoolMsg ? h('div', { className: 'form-success', role: 'status' }, schoolMsg) : null,
        h('button', { className: 'btn btn-primary', type: 'submit' }, 'Enregistrer'),
      ),
    );
  }

  function renderPanel(id) {
    if (id === 'appearance') return renderAppearancePanel();
    if (id === 'security') return renderSecurityPanel();
    if (id === 'school' && isAdmin) return renderSchoolPanel();
    return renderAccountPanel();
  }

  function render() {
    notifySection();
    const eff = effectiveSection();
    const sections = buildSections();

    if (isDesktop) {
      const activeId = eff ?? 'account';
      replaceContent(
        root,
        PageHeader({ title: 'Paramètres' }),
        h(
          'div',
          { className: 'settings-layout' },
          h(
            'nav',
            { className: 'settings-nav', 'aria-label': 'Catégories des paramètres' },
            ...sections.map((item) =>
              h(
                'button',
                {
                  type: 'button',
                  className: activeId === item.id ? 'settings-nav-card active' : 'settings-nav-card',
                  'aria-current': activeId === item.id ? 'page' : undefined,
                  onClick: () => {
                    section = item.id;
                    render();
                  },
                },
                h('span', { className: 'settings-menu-icon', 'aria-hidden': 'true' }, item.icon),
                h('span', { className: 'settings-menu-body' }, h('strong', null, item.title), h('span', null, item.description)),
              ),
            ),
          ),
          h('div', { className: 'settings-detail' }, renderPanel(activeId)),
        ),
      );
      return;
    }

    if (eff) {
      replaceContent(root, PageHeader({ title: SECTION_LABELS[eff] }), renderPanel(eff));
      return;
    }

    replaceContent(
      root,
      PageHeader({ title: 'Paramètres' }),
      h(
        'div',
        { className: 'settings-menu-grid' },
        ...sections.map((item) =>
          h(
            'button',
            {
              type: 'button',
              className: 'settings-menu-card',
              onClick: () => {
                section = item.id;
                render();
              },
            },
            h('span', { className: 'settings-menu-icon', 'aria-hidden': 'true' }, item.icon),
            h('span', { className: 'settings-menu-body' }, h('strong', null, item.title), h('span', null, item.description)),
            ChevronRight({ size: 17, className: 'settings-menu-arrow' }),
          ),
        ),
      ),
    );
  }

  const onMediaChange = (event) => {
    isDesktop = event.matches;
    section = isDesktop ? (section ?? 'account') : null;
    render();
  };
  mq.addEventListener('change', onMediaChange);

  const unsubSettings = subscribeSettings((snapshot) => {
    settingsState = snapshot;
    if (snapshot.app && !schoolSynced) {
      schoolSynced = true;
      contactEmail = snapshot.app.contact_email ?? '';
      noteLimit = String(snapshot.app.max_note_length ?? 500);
      annLimit = String(snapshot.app.max_announcement_length ?? 2000);
    }
    render();
  });

  void loadSettingsForUser(profile.id);
  render();

  return {
    el: root,
    reset() {
      section = isDesktop ? 'account' : null;
      render();
    },
    cleanup() {
      mq.removeEventListener('change', onMediaChange);
      unsubSettings();
    },
  };
}
