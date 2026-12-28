/*
# Settings center: user preferences and global limits

1. Plain-English explanation
- Adds two tables that power the new "Paramètres" screen available in every private space.
- `user_settings`: one row per person — theme (light/dark), accent color, text size, email notification preferences, teacher signature, and a personal announcement length limit for teachers.
- `app_settings`: one single global row — maximum note length students may write, maximum announcement length, and the school contact email. Only the administration can change it.
2. New Tables
- `user_settings` (user_id primary key defaulting to the signed-in user, theme, accent, font_scale, email_announcements, email_grades, signature, announcement_limit, updated_at)
- `app_settings` (id fixed at 1, max_note_length, max_announcement_length, contact_email, updated_at)
3. Security
- RLS enabled on both tables.
- `user_settings`: each authenticated user selects/inserts/updates only their own row (auth.uid() checks).
- `app_settings`: every authenticated user can read the limits; only an admin profile can update them (via the current_user_role() helper).
- Grants: authenticated gets SELECT/INSERT/UPDATE on user_settings (own rows) and SELECT on app_settings; admin updates go through the policy. service_role also granted for potential server use.
4. Notes
- The app_settings row is seeded immediately (single row enforced by CHECK).
- Re-runnable: IF NOT EXISTS / ON CONFLICT DO NOTHING / DROP POLICY IF EXISTS.
*/

CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id uuid PRIMARY KEY DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  theme text NOT NULL DEFAULT 'light' CHECK (theme IN ('light','dark')),
  accent text NOT NULL DEFAULT 'green' CHECK (accent IN ('green','blue','slate')),
  font_scale int NOT NULL DEFAULT 100 CHECK (font_scale IN (90,100,112)),
  email_announcements boolean NOT NULL DEFAULT true,
  email_grades boolean NOT NULL DEFAULT true,
  signature text,
  announcement_limit int,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  max_note_length int NOT NULL DEFAULT 500 CHECK (max_note_length BETWEEN 100 AND 5000),
  max_announcement_length int NOT NULL DEFAULT 2000 CHECK (max_announcement_length BETWEEN 200 AND 10000),
  contact_email text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT DO NOTHING;

ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public.user_settings TO authenticated;
GRANT SELECT ON public.app_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_settings TO service_role;
GRANT SELECT, UPDATE ON public.app_settings TO service_role;

DROP POLICY IF EXISTS "user_settings_select_own" ON public.user_settings;
CREATE POLICY "user_settings_select_own" ON public.user_settings FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "user_settings_insert_own" ON public.user_settings;
CREATE POLICY "user_settings_insert_own" ON public.user_settings FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "user_settings_update_own" ON public.user_settings;
CREATE POLICY "user_settings_update_own" ON public.user_settings FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "app_settings_read_all" ON public.app_settings;
CREATE POLICY "app_settings_read_all" ON public.app_settings FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "app_settings_admin_update" ON public.app_settings;
CREATE POLICY "app_settings_admin_update" ON public.app_settings FOR UPDATE TO authenticated
  USING (current_user_role() = 'admin')
  WITH CHECK (current_user_role() = 'admin');