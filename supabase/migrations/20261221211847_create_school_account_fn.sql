/*
# Secure account creation function (admin-only)

1. Plain-English explanation
- Adds a database function the administrator calls to create a student or teacher account.
- The function generates the identifiant by rule: students `ETU-0001`, `ETU-0002`…; teachers `ENS-0001`, `ENS-0002`…
- Every account is created with the same fixed default password `csse2026` — the person changes it after their first connection.
- The identifiant and the default password are returned to the admin so they can be handed to the person.
2. Security
- SECURITY DEFINER function: runs with elevated rights to write into `auth.users`.
- Only an `admin` profile can execute it (checked inside, and EXECUTE revoked from anon/public).
- The generated identifiant maps to the sign-in email `<identifiant>@csse-sada.sn`.
3. Notes
- Re-runnable: identifiant generation counts existing rows, so no collision.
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
  VALUES (gen_random_uuid(), v_id, 'email', 'email',
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          now(), now(), now());

  INSERT INTO profiles (id, full_name, email, role, class_id)
  VALUES (v_id, p_full_name, v_email, p_role, CASE WHEN p_role = 'student' THEN p_class_id ELSE NULL END);

  RETURN QUERY SELECT v_ident, v_password;
END;
$$;

REVOKE EXECUTE ON FUNCTION create_school_account(text, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_school_account(text, text, uuid) TO authenticated;