import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { doc, getDoc, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';

export type ThemeChoice = 'light' | 'dark';
export type AccentChoice = 'green' | 'blue' | 'slate';

export interface UserSettings {
  user_id: string;
  theme: ThemeChoice;
  accent: AccentChoice;
  font_scale: number;
  email_announcements?: boolean;
  email_grades?: boolean;
  signature?: string;
  announcement_limit?: number | null;
  updated_at?: string;
}

export interface AppSettings {
  max_note_length: number;
  max_announcement_length: number;
  contact_email?: string | null;
  updated_at?: string;
}

export interface SettingsContextValue {
  user: UserSettings | null;
  saveUser: (partial: Partial<UserSettings>) => Promise<string | null>;
  app: AppSettings | null;
  saveApp: (partial: Partial<AppSettings>) => Promise<string | null>;
  noteMax: number;
  announcementMax: number;
}

const DEFAULT_USER_SETTINGS: UserSettings = {
  user_id: '',
  theme: 'light',
  accent: 'green',
  font_scale: 100,
};

const DEFAULT_APP_SETTINGS: AppSettings = {
  max_note_length: 500,
  max_announcement_length: 2000,
  contact_email: null,
};

const SettingsContext = createContext<SettingsContextValue>({
  user: DEFAULT_USER_SETTINGS,
  saveUser: async () => null,
  app: DEFAULT_APP_SETTINGS,
  saveApp: async () => null,
  noteMax: 500,
  announcementMax: 2000,
});

const LOCAL_STORAGE_KEY = 'csse_local_settings';

function loadCachedLocalSettings(): Partial<UserSettings> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<UserSettings>;
  } catch {
    return {};
  }
}

function saveCachedLocalSettings(data: Partial<UserSettings>): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* ignore storage quota errors */
  }
}

function applyDomSettings(theme: ThemeChoice, accent: AccentChoice, fontScale: number): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (theme === 'dark') {
    root.setAttribute('data-theme', 'dark');
  } else {
    root.removeAttribute('data-theme');
  }

  if (accent === 'green') {
    root.removeAttribute('data-accent');
  } else {
    root.setAttribute('data-accent', accent);
  }

  if (fontScale && fontScale !== 100) {
    root.style.fontSize = `${fontScale}%`;
  } else {
    root.style.fontSize = '';
  }
}

export function SettingsProvider({
  profileId,
  children,
}: {
  profileId?: string;
  children: ReactNode;
}) {
  const [user, setUser] = useState<UserSettings>(() => {
    const cached = loadCachedLocalSettings();
    const initial: UserSettings = {
      ...DEFAULT_USER_SETTINGS,
      user_id: profileId ?? '',
      theme: cached.theme === 'dark' ? 'dark' : 'light',
      accent: cached.accent === 'blue' || cached.accent === 'slate' ? cached.accent : 'green',
      font_scale: typeof cached.font_scale === 'number' && cached.font_scale >= 80 && cached.font_scale <= 130 ? cached.font_scale : 100,
    };
    applyDomSettings(initial.theme, initial.accent, initial.font_scale);
    return initial;
  });

  const [app, setApp] = useState<AppSettings>(DEFAULT_APP_SETTINGS);

  // Apply DOM theme/accent/font_scale whenever user preferences change
  useEffect(() => {
    applyDomSettings(user.theme, user.accent, user.font_scale);
  }, [user.theme, user.accent, user.font_scale]);

  // Synchronize user settings with Firestore
  useEffect(() => {
    if (!profileId) return;

    const userRef = doc(db, 'user_settings', profileId);
    let unsubscribed = false;

    const unsub = onSnapshot(
      userRef,
      (snap) => {
        if (unsubscribed) return;
        if (snap.exists()) {
          const data = snap.data();
          const nextUser: UserSettings = {
            user_id: profileId,
            theme: data.theme === 'dark' ? 'dark' : 'light',
            accent: data.accent === 'blue' || data.accent === 'slate' ? data.accent : 'green',
            font_scale:
              typeof data.font_scale === 'number' && data.font_scale >= 80 && data.font_scale <= 130
                ? data.font_scale
                : 100,
            email_announcements: typeof data.email_announcements === 'boolean' ? data.email_announcements : undefined,
            email_grades: typeof data.email_grades === 'boolean' ? data.email_grades : undefined,
            signature: typeof data.signature === 'string' ? data.signature : undefined,
            announcement_limit: typeof data.announcement_limit === 'number' ? data.announcement_limit : null,
          };
          setUser(nextUser);
          saveCachedLocalSettings({
            theme: nextUser.theme,
            accent: nextUser.accent,
            font_scale: nextUser.font_scale,
          });
        } else {
          // Initialize document if not yet created
          const cached = loadCachedLocalSettings();
          void setDoc(
            userRef,
            {
              user_id: profileId,
              theme: cached.theme === 'dark' ? 'dark' : 'light',
              accent: cached.accent === 'blue' || cached.accent === 'slate' ? cached.accent : 'green',
              font_scale:
                typeof cached.font_scale === 'number' && cached.font_scale >= 80 && cached.font_scale <= 130
                  ? cached.font_scale
                  : 100,
            },
            { merge: true },
          ).catch(() => {
            /* ignore init failure */
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `user_settings/${profileId}`);
      },
    );

    return () => {
      unsubscribed = true;
      unsub();
    };
  }, [profileId]);

  // Synchronize app_settings ('1') with Firestore
  useEffect(() => {
    const appRef = doc(db, 'app_settings', '1');
    const unsub = onSnapshot(
      appRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setApp({
            max_note_length:
              typeof data.max_note_length === 'number' && data.max_note_length >= 100 && data.max_note_length <= 5000
                ? data.max_note_length
                : 500,
            max_announcement_length:
              typeof data.max_announcement_length === 'number' && data.max_announcement_length >= 200 && data.max_announcement_length <= 10000
                ? data.max_announcement_length
                : 2000,
            contact_email: typeof data.contact_email === 'string' ? data.contact_email : null,
          });
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, 'app_settings/1');
      },
    );

    return () => unsub();
  }, []);

  const saveUser = useCallback(
    async (partial: Partial<UserSettings>): Promise<string | null> => {
      const targetUserId = profileId || user.user_id;
      const nextUser: UserSettings = {
        ...user,
        ...partial,
        user_id: targetUserId,
      };
      setUser(nextUser);
      saveCachedLocalSettings({
        theme: nextUser.theme,
        accent: nextUser.accent,
        font_scale: nextUser.font_scale,
      });

      if (!targetUserId) return null;

      try {
        const userRef = doc(db, 'user_settings', targetUserId);
        const snap = await getDoc(userRef);
        const payload: Record<string, unknown> = {
          user_id: targetUserId,
          theme: nextUser.theme,
          accent: nextUser.accent,
          font_scale: nextUser.font_scale,
          updated_at: serverTimestamp(),
        };
        if (nextUser.email_announcements !== undefined) payload.email_announcements = nextUser.email_announcements;
        if (nextUser.email_grades !== undefined) payload.email_grades = nextUser.email_grades;
        if (nextUser.signature !== undefined) payload.signature = nextUser.signature;
        if (nextUser.announcement_limit !== undefined) payload.announcement_limit = nextUser.announcement_limit;

        if (snap.exists()) {
          await setDoc(userRef, payload, { merge: true });
        } else {
          // create requires user_id, theme, accent, font_scale
          delete payload.updated_at;
          await setDoc(userRef, payload);
        }
        return null;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `user_settings/${targetUserId}`);
        return 'Impossible d’enregistrer vos préférences.';
      }
    },
    [profileId, user],
  );

  const saveApp = useCallback(
    async (partial: Partial<AppSettings>): Promise<string | null> => {
      try {
        const appRef = doc(db, 'app_settings', '1');
        const nextApp = {
          ...app,
          ...partial,
        };
        setApp(nextApp);

        await setDoc(
          appRef,
          {
            max_note_length: nextApp.max_note_length,
            max_announcement_length: nextApp.max_announcement_length,
            contact_email: nextApp.contact_email ?? null,
            updated_at: serverTimestamp(),
          },
          { merge: true },
        );
        return null;
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, 'app_settings/1');
        return 'Impossible d’enregistrer la configuration de l’établissement.';
      }
    },
    [app],
  );

  const noteMax = app.max_note_length ?? 500;
  const announcementMax = app.max_announcement_length ?? 2000;

  const value = useMemo(
    () => ({
      user,
      saveUser,
      app,
      saveApp,
      noteMax,
      announcementMax,
    }),
    [user, saveUser, app, saveApp, noteMax, announcementMax],
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
