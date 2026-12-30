import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';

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
        const [{ data: uData }, { data: aData }] = await Promise.all([
          supabase.from('user_settings').select('*').eq('user_id', profileId).maybeSingle(),
          supabase.from('app_settings').select('*').eq('id', '1').maybeSingle(),
        ]);
        if (cancelled) return;
        setApp(
          aData
            ? {
                max_note_length: Number(aData.max_note_length ?? 500),
                max_announcement_length: Number(aData.max_announcement_length ?? 2000),
                contact_email: (aData.contact_email as string | null) ?? null,
              }
            : { max_note_length: 500, max_announcement_length: 2000, contact_email: null },
        );
        setUser(
          uData
            ? {
                theme: uData.theme === 'dark' ? 'dark' : 'light',
                accent: uData.accent === 'blue' || uData.accent === 'slate' ? uData.accent : 'green',
                font_scale: Number(uData.font_scale ?? 100),
                email_announcements: uData.email_announcements !== false,
                email_grades: uData.email_grades !== false,
                signature: (uData.signature as string | null) ?? null,
                announcement_limit: uData.announcement_limit !== null ? Number(uData.announcement_limit) : null,
              }
            : DEFAULT_USER,
        );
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
    const { error } = await supabase.from('user_settings').upsert({ user_id: profileId, ...next });
    if (error) return 'Le réglage n’a pas pu être enregistré.';
    setUser(next);
    return null;
  };

  const saveApp = async (patch: Partial<AppSettings>): Promise<string | null> => {
    const base = app ?? { max_note_length: 500, max_announcement_length: 2000, contact_email: null };
    const next = { ...base, ...patch };
    const { error } = await supabase.from('app_settings').upsert({ id: '1', ...next });
    if (error) return 'Seule l’administration peut modifier ces limites.';
    setApp(next);
    return null;
  };

  const noteMax = app?.max_note_length ?? 500;
  const announcementMax = app?.max_announcement_length ?? 2000;

  return (
    <SettingsContext.Provider value={{ user, app, saveUser, saveApp, noteMax, announcementMax }}>
      {children}
    </SettingsContext.Provider>
  );
}
