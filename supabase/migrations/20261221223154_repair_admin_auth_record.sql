/*
# Repair the administrator authentication record

1. Plain-English explanation
- Repairs the administrator account created by the first setup migration.
- The password hash and email remain unchanged.
- Fills the authentication metadata and empty token fields expected by Supabase Auth so the account can sign in normally.
2. Modified data
- `auth.users` for `admin@csse-sada.sn`: raw application metadata, raw user metadata, confirmation and recovery token fields.
3. Security
- No public access is added.
- No password is exposed or replaced.
- The administrator remains linked to the existing `admin` profile.
4. Important notes
- This repair is idempotent and only fills fields that are currently empty.
*/

UPDATE auth.users
SET raw_app_meta_data = COALESCE(raw_app_meta_data, '{"provider":"email","providers":["email"]}'::jsonb),
    raw_user_meta_data = COALESCE(raw_user_meta_data, '{}'::jsonb),
    confirmation_token = COALESCE(confirmation_token, ''),
    recovery_token = COALESCE(recovery_token, ''),
    email_change_token_new = COALESCE(email_change_token_new, ''),
    email_change = COALESCE(email_change, '')
WHERE email = 'admin@csse-sada.sn';