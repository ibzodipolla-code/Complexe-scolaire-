/*
# Fix account creation identity uniqueness failure

1. Plain-English explanation
- Fixes the account creation error where the second account could never be created.
- The `auth.identities` table has a UNIQUE constraint on (provider_id, provider). Our insert used a random uuid as the identity id, so every insert after the first collided on (provider_id='email', provider='email').
- The identity id must be the user id itself for the email provider — that is how Supabase's own signup path writes it.
2. Modified functions
- `create_school_account` : identity id is now the user id (v_id) instead of gen_random_uuid().
3. Security
- Same SECURITY DEFINER function, same admin-only check inside.
- EXECUTE still revoked from PUBLIC and anon, granted to authenticated only.
4. Notes
- Re-runnable: CREATE OR REPLACE.
*/

CREATE OR REPLACE FUNCTION create_school_account(p_full_name text, p_role text, p_class_id uuid)
RETURNS TABLE (identifiant text, default_password text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_id uuid;
  v_seq int;
  v_ident text;
  v_email text;
  v_password text := 'csse2026';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin') THEN
    RAISE EXCEPTION 'Seul l''administrateur peut créer des comptes.';
  END IF;

  IF p_role NOT IN ('student','teacher') THEN
    RAISE EXCEPTION 'Rôle invalide.';
  END IF;

  IF p_role = 'student' THEN
    SELECT coalesce(max(substring(email from '[0-9]+$')::int), 0) + 1 INTO v_seq
    FROM profiles WHERE role = 'student' AND email LIKE 'ETU-%@csse-sada.sn';
    v_ident := 'ETU-' || lpad(v_seq::text, 4, '0');
  ELSE
    SELECT coalesce(max(substring(email from '[0-9]+$')::int), 0) + 1 INTO v_seq
    FROM profiles WHERE role = 'teacher' AND email LIKE 'ENS-%@csse-sada.sn';
    v_ident := 'ENS-' || lpad(v_seq::text, 4, '0');
  END IF;

  v_email := lower(v_ident) || '@csse-sada.sn';

  INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
  VALUES ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
          v_email, crypt(v_password, gen_salt('bf')), now(), now(), now())
  RETURNING id INTO v_id;

  INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  VALUES (v_id, v_id, 'email', 'email',
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          now(), now(), now());

  INSERT INTO profiles (id, full_name, email, role, class_id)
  VALUES (v_id, p_full_name, v_email, p_role, CASE WHEN p_role = 'student' THEN p_class_id ELSE NULL END);

  RETURN QUERY SELECT v_ident, v_password;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_school_account(text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_school_account(text, text, uuid) TO authenticated;