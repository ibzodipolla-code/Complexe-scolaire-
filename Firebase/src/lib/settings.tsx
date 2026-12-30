import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';

export type ThemeChoice = 'light' | 'dark';
export type AccentChoice = 'green' | 'blue' | 'slate';

export type UserSettings = {
  theme: ThemeChoice;
  accent: AccentChoice;
  font_scale: number;
  email_announcements: boolean;
  email_grades: boolean;
  signature: string | null;
  announcement_limit: number | null;
};

export type AppSettings = {
  max_note_length: number;
  max_announcement_length: number;
  contact_email: string | null;
};

const DEFAULT_USER: UserSettings = {
  theme: 'light',
  accent: 'green',
  font_scale: 100,
  email_announcements: true,
  email_grades: true,
  signature: null,
  announcement_limit: null,
};

type SettingsValue = {
  user: UserSettings | null;
  app: AppSettings | null;
  saveUser: (patch: Partial<UserSettings>) => Promise<string | null>;
  saveApp: (patch: Partial<AppSettings>) => Promise<string | null>;
  noteMax: number;
  announcementMax: number;
};

const SettingsContext = createContext<SettingsValue>({
  user: DEFAULT_USER,
  app: null,
  saveUser: async () => null,
  saveApp: async () => 'Non disponible.',
  noteMax: 500,
  announcementMax: 2000,
});

export function useSettings(): SettingsValue {
  return useContext(SettingsContext);
}

export function SettingsProvider({ profileId, children }: { profileId: string; children: ReactNode }) {
  const [user, setUser] = useState<UserSettings | null>(null);
  const [app, setApp] = useState<AppSettings | null>(null);

  useEffect(() => {
    if (!profileId) return;
    let cancelled = false;
    const load = async (): Promise<void> => {
      try {
        const [ownSnap, globalSnap] = await Promise.all([
          getDoc(doc(db, 'user_settings', profileId)),
          getDoc(doc(db, 'app_settings', '1')),
        ]);
        if (cancelled) return;
        if (globalSnap.exists()) {
          setApp(globalSnap.data() as AppSettings);
        }
        if (ownSnap.exists()) {
          const raw = ownSnap.data() as Record<string, unknown>;
          const theme: ThemeChoice = raw.theme === 'dark' ? 'dark' : 'light';
          const accent: AccentChoice = raw.accent === 'blue' || raw.accent === 'slate' ? raw.accent : 'green';
          const scaleNum = Number(raw.font_scale);
          const fontScale = Number.isFinite(scaleNum) ? Math.min(130, Math.max(80, scaleNum)) : 100;
          setUser({
            theme,
            accent,
            font_scale: fontScale,
            email_announcements: raw.email_announcements !== false,
            email_grades: raw.email_grades !== false,
            signature: typeof raw.signature === 'string' ? raw.signature : null,
            announcement_limit: typeof raw.announcement_limit === 'number' ? raw.announcement_limit : null,
          });
        } else {
          const initial = { user_id: profileId, ...DEFAULT_USER, updated_at: serverTimestamp() };
          await setDoc(doc(db, 'user_settings', profileId), initial);
          if (!cancelled) setUser(DEFAULT_USER);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `user_settings/${profileId}`);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [profileId]);

  useEffect(() => {
    if (!user) return;
    document.documentElement.dataset.theme = user.theme;
    document.documentElement.dataset.accent = user.accent;
    document.body.style.zoom = user.font_scale === 100 ? '' : String(user.font_scale / 100);
    return () => {
      delete document.documentElement.dataset.theme;
      delete document.documentElement.dataset.accent;
      document.body.style.zoom = '';
    };
  }, [user]);

  const saveUser = async (patch: Partial<UserSettings>): Promise<string | null> => {
    if (!user) return 'Réglages non chargés.';
    const next = { ...user, ...patch };
    try {
      await updateDoc(doc(db, 'user_settings', profileId), {
        ...patch,
        updated_at: serverTimestamp(),
      });
      setUser(next);
      return null;
    } catch {
      return 'Le réglage n’a pas pu être enregistré.';
    }
  };

  const saveApp = async (patch: Partial<AppSettings>): Promise<string | null> => {
    try {
      await setDoc(
        doc(db, 'app_settings', '1'),
        {
          max_note_length: patch.max_note_length ?? app?.max_note_length ?? 500,
          max_announcement_length: patch.max_announcement_length ?? app?.max_announcement_length ?? 2000,
          contact_email: patch.contact_email !== undefined ? patch.contact_email : (app?.contact_email ?? null),
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );
      setApp((current) => ({
        max_note_length: patch.max_note_length ?? current?.max_note_length ?? 500,
        max_announcement_length: patch.max_announcement_length ?? current?.max_announcement_length ?? 2000,
        contact_email: patch.contact_email !== undefined ? patch.contact_email : (current?.contact_email ?? null),
      }));
      return null;
    } catch {
      return 'Seule l’administration peut modifier ces limites.';
    }
  };

  const noteMax = app?.max_note_length ?? 500;
  const announcementMax = app?.max_announcement_length ?? 2000;

  return (
    <SettingsContext.Provider value={{ user, app, saveUser, saveApp, noteMax, announcementMax }}>
      {children}
    </SettingsContext.Provider>
  );
}
