import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiFetch } from '@/lib/api';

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
        const res = await apiFetch<{ user: UserSettings; app: AppSettings | null }>('/api/settings');
        if (cancelled) return;
        setApp(res.app);
        setUser(res.user);
      } catch {
        if (!cancelled) setUser(DEFAULT_USER);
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
      await apiFetch('/api/settings/user', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setUser(next);
      return null;
    } catch {
      return 'Le réglage n’a pas pu être enregistré.';
    }
  };

  const saveApp = async (patch: Partial<AppSettings>): Promise<string | null> => {
    try {
      const updated = await apiFetch<AppSettings>('/api/settings/app', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setApp(updated);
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
