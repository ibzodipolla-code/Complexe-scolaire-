/*
# Add the admin role and seed the admin account

1. Plain-English explanation
- Users can no longer create their own accounts: the administrator creates them and hands out credentials.
- The administrator signs in with the identifiant `admin` and the fixed password `admin`, and can change them later.
- Students and teachers sign in with the identifiant given by the admin (e.g. `ETU-0001`) and a fixed default password, which they can change afterwards.
- Identifiants follow rules: students are `ETU-0001`, `ETU-0002`, …; teachers are `ENS-0001`, `ENS-0002`, … The identifiant maps internally to an email `<identifiant>@csse-sada.sn`.
2. Modified Tables
- `profiles`: the `role` column now also accepts `'admin'`.
3. Security
- RLS unchanged. New policies: admin can read all profiles, update all profiles, insert announcements.
- Existing "teachers read all" policy replaced by a "staff" policy covering teacher + admin.
4. Important notes
- The admin user is seeded in `auth.users` with email `admin@csse-sada.sn` and encrypted password `admin` (bcrypt via pgcrypto). It must exist before first use; the insert is idempotent.
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('student','teacher','admin'));

DROP POLICY IF EXISTS "profiles_teachers_read_all" ON profiles;
CREATE POLICY "profiles_staff_read_all" ON profiles FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role IN ('teacher','admin')
    )
  );

DROP POLICY IF EXISTS "profiles_admin_update_all" ON profiles;
CREATE POLICY "profiles_admin_update_all" ON profiles FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

DROP POLICY IF EXISTS "announcements_staff_insert" ON announcements;
CREATE POLICY "announcements_staff_insert" ON announcements FOR INSERT TO authenticated
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM profiles p
      WHERE p.id = auth.uid() AND p.role IN ('teacher','admin')
    )
  );

-- Seed the administrator account (idempotent, fixed credentials: admin / admin)
INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
SELECT '00000000-0000-0000-0000-000000000000',
       '5f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b',
       'authenticated',
       'authenticated',
       'admin@csse-sada.sn',
       crypt('admin', gen_salt('bf')),
       now(), now(), now()
WHERE NOT EXISTS (SELECT 1 FROM auth.users WHERE email = 'admin@csse-sada.sn');

INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
SELECT '5f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b',
       '5f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b',
       'email', 'email',
       jsonb_build_object('sub', '5f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b', 'email', 'admin@csse-sada.sn', 'email_verified', true),
       now(), now(), now()
WHERE NOT EXISTS (SELECT 1 FROM auth.identities WHERE user_id = '5f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b');

INSERT INTO profiles (id, full_name, email, role)
VALUES ('5f1a2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b', 'Administration', 'admin@csse-sada.sn', 'admin')
ON CONFLICT (id) DO NOTHING;