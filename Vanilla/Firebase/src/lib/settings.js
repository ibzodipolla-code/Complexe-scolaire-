import { db, doc, getDoc, handleFirestoreError, OperationType, serverTimestamp, setDoc, updateDoc } from './firebase.js';

const DEFAULT_USER = {
  theme: 'light',
  accent: 'green',
  font_scale: 100,
  email_announcements: true,
  email_grades: true,
  signature: null,
  announcement_limit: null,
};

let activeProfileId = null;
let userSettings = null;
let appSettings = null;
const settingsListeners = new Set();

function notify() {
  const snapshot = getSettingsState();
  for (const fn of settingsListeners) fn(snapshot);
}

export function getSettingsState() {
  return {
    user: userSettings,
    app: appSettings,
    noteMax: appSettings?.max_note_length ?? 500,
    announcementMax: appSettings?.max_announcement_length ?? 2000,
  };
}

export function subscribeSettings(listener) {
  settingsListeners.add(listener);
  listener(getSettingsState());
  return () => settingsListeners.delete(listener);
}

export function applyThemeSettings(settings) {
  if (!settings) {
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.accent;
    document.body.style.zoom = '';
    return;
  }
  document.documentElement.dataset.theme = settings.theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.accent = settings.accent === 'blue' || settings.accent === 'slate' ? settings.accent : 'green';
  document.body.style.zoom = settings.font_scale === 100 ? '' : String(settings.font_scale / 100);
}

export async function loadSettingsForUser(profileId) {
  if (!profileId) {
    activeProfileId = null;
    userSettings = null;
    appSettings = null;
    applyThemeSettings(null);
    notify();
    return;
  }
  if (activeProfileId === profileId && userSettings) {
    applyThemeSettings(userSettings);
    return;
  }
  activeProfileId = profileId;
  try {
    const [ownSnap, globalSnap] = await Promise.all([
      getDoc(doc(db, 'user_settings', profileId)),
      getDoc(doc(db, 'app_settings', '1')),
    ]);
    if (activeProfileId !== profileId) return;

    if (globalSnap.exists()) {
      appSettings = globalSnap.data();
    } else {
      appSettings = { max_note_length: 500, max_announcement_length: 2000, contact_email: null };
    }

    if (ownSnap.exists()) {
      const raw = ownSnap.data();
      const theme = raw.theme === 'dark' ? 'dark' : 'light';
      const accent = raw.accent === 'blue' || raw.accent === 'slate' ? raw.accent : 'green';
      const scaleNum = Number(raw.font_scale);
      const fontScale = Number.isFinite(scaleNum) ? Math.min(130, Math.max(80, scaleNum)) : 100;
      userSettings = {
        theme,
        accent,
        font_scale: fontScale,
        email_announcements: raw.email_announcements !== false,
        email_grades: raw.email_grades !== false,
        signature: typeof raw.signature === 'string' ? raw.signature : null,
        announcement_limit: typeof raw.announcement_limit === 'number' ? raw.announcement_limit : null,
      };
    } else {
      const initial = { user_id: profileId, ...DEFAULT_USER, updated_at: serverTimestamp() };
      await setDoc(doc(db, 'user_settings', profileId), initial);
      userSettings = { ...DEFAULT_USER };
    }
    applyThemeSettings(userSettings);
    notify();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `user_settings/${profileId}`);
  }
}

export async function saveUserSettings(patch) {
  if (!userSettings || !activeProfileId) return 'Réglages non chargés.';
  const next = { ...userSettings, ...patch };
  try {
    await updateDoc(doc(db, 'user_settings', activeProfileId), {
      ...patch,
      updated_at: serverTimestamp(),
    });
    userSettings = next;
    applyThemeSettings(userSettings);
    notify();
    return null;
  } catch {
    return 'Le réglage n’a pas pu être enregistré.';
  }
}

export async function saveAppSettings(patch) {
  try {
    await setDoc(
      doc(db, 'app_settings', '1'),
      {
        max_note_length: patch.max_note_length ?? appSettings?.max_note_length ?? 500,
        max_announcement_length: patch.max_announcement_length ?? appSettings?.max_announcement_length ?? 2000,
        contact_email: patch.contact_email !== undefined ? patch.contact_email : (appSettings?.contact_email ?? null),
        updated_at: serverTimestamp(),
      },
      { merge: true },
    );
    appSettings = {
      max_note_length: patch.max_note_length ?? appSettings?.max_note_length ?? 500,
      max_announcement_length: patch.max_announcement_length ?? appSettings?.max_announcement_length ?? 2000,
      contact_email: patch.contact_email !== undefined ? patch.contact_email : (appSettings?.contact_email ?? null),
    };
    notify();
    return null;
  } catch {
    return 'Seule l’administration peut modifier ces limites.';
  }
}
