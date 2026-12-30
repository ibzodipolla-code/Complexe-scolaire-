-- Schéma Supabase complet (PostgreSQL + RLS + RPC SECURITY DEFINER + Storage + Realtime)
-- Exécuter ce script dans l'éditeur SQL de Supabase.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

/* =============== Tables principales =============== */

CREATE TABLE IF NOT EXISTS public.classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.subjects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  identifiant TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student', 'surveillant')),
  class_id TEXT NULL REFERENCES public.classes(id) ON DELETE SET NULL,
  track TEXT NULL CHECK (track IN ('ecole', 'renforcement')),
  can_add_reinforcement BOOLEAN NOT NULL DEFAULT FALSE,
  avatar TEXT NULL,
  subject TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.auth_credentials (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  identifiant TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student', 'surveillant')),
  student_password TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.csse_sessions (
  token TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.teacher_class_assignments (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.courses (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NULL,
  title TEXT NOT NULL,
  description TEXT NULL,
  attachment_url TEXT NULL,
  attachment_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.practice_exercises (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NULL,
  title TEXT NOT NULL,
  description TEXT NULL,
  attachment_url TEXT NULL,
  attachment_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.evaluations (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject TEXT NULL,
  eval_type TEXT NOT NULL CHECK (eval_type IN ('devoir', 'controle', 'composition', 'examen')),
  title TEXT NOT NULL,
  description TEXT NULL,
  planned_at TIMESTAMPTZ NULL,
  attachment_url TEXT NULL,
  attachment_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exercises (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  instruction TEXT NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  attachment_url TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.submissions (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL REFERENCES public.exercises(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  note TEXT NULL,
  attachment_url TEXT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'graded')),
  grade DOUBLE PRECISION NULL,
  feedback TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.videos (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id TEXT NULL,
  title TEXT NOT NULL,
  description TEXT NULL,
  url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.student_requests (
  id TEXT PRIMARY KEY,
  proposed_by TEXT NOT NULL,
  full_name TEXT NOT NULL,
  class_id TEXT NOT NULL,
  track TEXT NOT NULL CHECK (track IN ('ecole', 'renforcement')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.gallery_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.contact_channels (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'autre',
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.contact_requests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.trash (
  id TEXT PRIMARY KEY,
  table_name TEXT NOT NULL,
  row_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  deleted_by TEXT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_messages (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  recipient TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'file', 'voice')),
  text TEXT NULL,
  path TEXT NULL,
  mime_type TEXT NULL,
  file_name TEXT NULL,
  duration DOUBLE PRECISION NULL,
  sent_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.mail_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  from_id TEXT NOT NULL,
  from_name TEXT NOT NULL,
  from_role TEXT NOT NULL CHECK (from_role IN ('admin', 'teacher', 'student')),
  to_id TEXT NOT NULL,
  to_name TEXT NOT NULL,
  to_role TEXT NOT NULL CHECK (to_role IN ('admin', 'teacher', 'student')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'important', 'urgent', 'info', 'rappel')),
  read_by_recipient BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_by_sender BOOLEAN NOT NULL DEFAULT FALSE,
  deleted_by_recipient BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_settings (
  user_id TEXT PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'light',
  accent TEXT NOT NULL DEFAULT 'green',
  font_scale INTEGER NOT NULL DEFAULT 100,
  email_announcements BOOLEAN NOT NULL DEFAULT TRUE,
  email_grades BOOLEAN NOT NULL DEFAULT TRUE,
  signature TEXT NULL,
  announcement_limit INTEGER NULL
);

CREATE TABLE IF NOT EXISTS public.app_settings (
  id TEXT PRIMARY KEY,
  max_note_length INTEGER NOT NULL DEFAULT 500,
  max_announcement_length INTEGER NOT NULL DEFAULT 2000,
  contact_email TEXT NULL
);

CREATE TABLE IF NOT EXISTS public.school_media (
  id TEXT PRIMARY KEY,
  data_url TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  category TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

/* =============== Fonctions de hachage et session =============== */

CREATE OR REPLACE FUNCTION public.csse_hash_password(p_password TEXT, p_salt TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, extensions
AS $$
DECLARE
  v_base BYTEA := convert_to(p_salt || ':' || p_password, 'UTF8');
  v_digest BYTEA := digest(v_base, 'sha256');
  i INTEGER;
BEGIN
  FOR i IN 1..1500 LOOP
    v_digest := digest(v_digest || v_base, 'sha256');
  END LOOP;
  RETURN encode(v_digest, 'hex');
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_session_uid()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_token TEXT;
  v_uid TEXT;
BEGIN
  v_token := COALESCE(current_setting('request.headers', TRUE)::json->>'x-csse-session', '');
  IF v_token = '' THEN
    RETURN NULL;
  END IF;
  SELECT s.uid INTO v_uid
  FROM public.csse_sessions s
  WHERE s.token = v_token AND s.expires_at > NOW()
  LIMIT 1;
  RETURN v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_session_role()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid TEXT := public.csse_session_uid();
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;
  SELECT p.role INTO v_role FROM public.profiles p WHERE p.id = v_uid LIMIT 1;
  RETURN v_role;
END;
$$;

/* =============== RPC SECURITY DEFINER =============== */

CREATE OR REPLACE FUNCTION public.csse_login(p_identifiant TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id TEXT := LOWER(TRIM(REGEXP_REPLACE(COALESCE(p_identifiant, ''), '@csse-sada\.sn$', '')));
  v_cred RECORD;
  v_prof RECORD;
  v_hash TEXT;
  v_token TEXT;
BEGIN
  SELECT * INTO v_cred
  FROM public.auth_credentials
  WHERE id = v_id OR identifiant = v_id
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Identifiant ou mot de passe incorrect.');
  END IF;

  v_hash := public.csse_hash_password(COALESCE(p_password, ''), v_cred.salt);
  IF v_hash <> v_cred.hash THEN
    RETURN jsonb_build_object('error', 'Identifiant ou mot de passe incorrect.');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_cred.uid LIMIT 1;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('error', 'Profil introuvable.');
  END IF;

  v_token := encode(gen_random_bytes(32), 'hex');
  DELETE FROM public.csse_sessions WHERE expires_at < NOW();
  INSERT INTO public.csse_sessions (token, uid, role, expires_at)
  VALUES (v_token, v_prof.id, v_prof.role, NOW() + INTERVAL '7 days');

  RETURN jsonb_build_object(
    'token', v_token,
    'profile', to_jsonb(v_prof)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_logout()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_token TEXT := COALESCE(current_setting('request.headers', TRUE)::json->>'x-csse-session', '');
BEGIN
  IF v_token <> '' THEN
    DELETE FROM public.csse_sessions WHERE token = v_token;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_is_identifier_taken(p_identifiant TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id TEXT := LOWER(TRIM(REGEXP_REPLACE(COALESCE(p_identifiant, ''), '@csse-sada\.sn$', '')));
BEGIN
  IF public.csse_session_role() <> 'admin' THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.profiles WHERE id = v_id OR identifiant = v_id
    UNION ALL
    SELECT 1 FROM public.auth_credentials WHERE id = v_id OR identifiant = v_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_create_account(
  p_identifiant TEXT,
  p_password TEXT,
  p_role TEXT,
  p_full_name TEXT,
  p_class_id TEXT,
  p_track TEXT,
  p_subject TEXT,
  p_avatar TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id TEXT := LOWER(TRIM(REGEXP_REPLACE(COALESCE(p_identifiant, ''), '@csse-sada\.sn$', '')));
  v_salt TEXT := encode(gen_random_bytes(16), 'hex');
  v_hash TEXT;
BEGIN
  IF public.csse_session_role() <> 'admin' THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;
  IF LENGTH(COALESCE(p_password, '')) < 4 OR LENGTH(TRIM(COALESCE(p_full_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Données invalides.';
  END IF;

  v_hash := public.csse_hash_password(p_password, v_salt);

  INSERT INTO public.profiles (id, full_name, email, identifiant, role, class_id, track, can_add_reinforcement, avatar, subject)
  VALUES (
    v_id,
    TRIM(p_full_name),
    v_id || '@csse-sada.sn',
    v_id,
    p_role,
    CASE WHEN p_role = 'student' THEN p_class_id ELSE NULL END,
    CASE WHEN p_role = 'student' THEN COALESCE(p_track, 'ecole') ELSE NULL END,
    FALSE,
    p_avatar,
    CASE WHEN p_role = 'teacher' THEN NULLIF(TRIM(COALESCE(p_subject, '')), '') ELSE NULL END
  );

  INSERT INTO public.auth_credentials (id, uid, identifiant, salt, hash, role, student_password)
  VALUES (
    v_id,
    v_id,
    v_id,
    v_salt,
    v_hash,
    p_role,
    CASE WHEN p_role = 'student' THEN p_password ELSE NULL END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_delete_account(p_target_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF public.csse_session_role() <> 'admin' THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;
  IF p_target_id = 'admin' THEN
    RAISE EXCEPTION 'Ce compte ne peut pas être supprimé.';
  END IF;
  DELETE FROM public.profiles WHERE id = p_target_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_set_password(p_target_id TEXT, p_new_password TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_id TEXT := LOWER(TRIM(COALESCE(p_target_id, '')));
  v_role TEXT;
  v_salt TEXT := encode(gen_random_bytes(16), 'hex');
  v_hash TEXT;
BEGIN
  IF public.csse_session_role() <> 'admin' THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;
  SELECT role INTO v_role FROM public.profiles WHERE id = v_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compte introuvable.';
  END IF;
  IF v_role = 'student' THEN
    RAISE EXCEPTION 'Seul l’élève peut modifier son mot de passe.';
  END IF;
  IF LENGTH(COALESCE(p_new_password, '')) < 4 THEN
    RAISE EXCEPTION '4 caractères minimum.';
  END IF;
  v_hash := public.csse_hash_password(p_new_password, v_salt);
  INSERT INTO public.auth_credentials (id, uid, identifiant, salt, hash, role)
  VALUES (v_id, v_id, v_id, v_salt, v_hash, v_role)
  ON CONFLICT (id) DO UPDATE SET salt = EXCLUDED.salt, hash = EXCLUDED.hash, updated_at = NOW();
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_get_student_password(p_student_id TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_pwd TEXT;
BEGIN
  IF public.csse_session_role() <> 'admin' THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;
  SELECT student_password INTO v_pwd
  FROM public.auth_credentials
  WHERE id = LOWER(TRIM(p_student_id)) OR uid = LOWER(TRIM(p_student_id))
  LIMIT 1;
  RETURN v_pwd;
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_update_own_password(p_new_password TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid TEXT := public.csse_session_uid();
  v_salt TEXT := encode(gen_random_bytes(16), 'hex');
  v_hash TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Session expirée.';
  END IF;
  IF LENGTH(COALESCE(p_new_password, '')) < 4 THEN
    RAISE EXCEPTION '4 caractères minimum.';
  END IF;
  v_hash := public.csse_hash_password(p_new_password, v_salt);
  UPDATE public.auth_credentials
  SET salt = v_salt,
      hash = v_hash,
      student_password = CASE WHEN role = 'student' THEN p_new_password ELSE student_password END,
      updated_at = NOW()
  WHERE uid = v_uid OR id = v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_archive_to_trash(p_table TEXT, p_row_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid TEXT := public.csse_session_uid();
  v_payload JSONB;
BEGIN
  IF public.csse_session_role() <> 'admin' THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;
  IF p_table = 'announcements' THEN
    SELECT to_jsonb(t) INTO v_payload FROM public.announcements t WHERE id = p_row_id LIMIT 1;
    IF v_payload IS NOT NULL THEN DELETE FROM public.announcements WHERE id = p_row_id; END IF;
  ELSIF p_table = 'gallery_items' THEN
    SELECT to_jsonb(t) INTO v_payload FROM public.gallery_items t WHERE id = p_row_id LIMIT 1;
    IF v_payload IS NOT NULL THEN DELETE FROM public.gallery_items WHERE id = p_row_id; END IF;
  ELSIF p_table = 'contact_channels' THEN
    SELECT to_jsonb(t) INTO v_payload FROM public.contact_channels t WHERE id = p_row_id LIMIT 1;
    IF v_payload IS NOT NULL THEN DELETE FROM public.contact_channels WHERE id = p_row_id; END IF;
  ELSE
    RAISE EXCEPTION 'Table non supportée.';
  END IF;
  IF v_payload IS NULL THEN
    RAISE EXCEPTION 'L’élément n’a pas été trouvé.';
  END IF;
  INSERT INTO public.trash (id, table_name, row_id, payload, deleted_by)
  VALUES (gen_random_uuid()::TEXT, p_table, p_row_id, v_payload, v_uid);
END;
$$;

CREATE OR REPLACE FUNCTION public.csse_restore_from_trash(p_trash_id TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_entry RECORD;
BEGIN
  IF public.csse_session_role() <> 'admin' THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;
  SELECT * INTO v_entry FROM public.trash WHERE id = p_trash_id LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Entrée introuvable.';
  END IF;
  IF v_entry.table_name = 'announcements' THEN
    INSERT INTO public.announcements (id, author_id, title, body, created_at)
    VALUES (
      v_entry.row_id,
      COALESCE(v_entry.payload->>'author_id', 'admin'),
      COALESCE(v_entry.payload->>'title', ''),
      COALESCE(v_entry.payload->>'body', ''),
      COALESCE((v_entry.payload->>'created_at')::TIMESTAMPTZ, NOW())
    ) ON CONFLICT (id) DO NOTHING;
  ELSIF v_entry.table_name = 'gallery_items' THEN
    INSERT INTO public.gallery_items (id, title, image_url, position, active, created_at)
    VALUES (
      v_entry.row_id,
      COALESCE(v_entry.payload->>'title', ''),
      COALESCE(v_entry.payload->>'image_url', ''),
      COALESCE((v_entry.payload->>'position')::INTEGER, 0),
      COALESCE((v_entry.payload->>'active')::BOOLEAN, TRUE),
      COALESCE((v_entry.payload->>'created_at')::TIMESTAMPTZ, NOW())
    ) ON CONFLICT (id) DO NOTHING;
  ELSIF v_entry.table_name = 'contact_channels' THEN
    INSERT INTO public.contact_channels (id, kind, label, value, position, created_at)
    VALUES (
      v_entry.row_id,
      COALESCE(v_entry.payload->>'kind', 'autre'),
      COALESCE(v_entry.payload->>'label', ''),
      COALESCE(v_entry.payload->>'value', ''),
      COALESCE((v_entry.payload->>'position')::INTEGER, 0),
      COALESCE((v_entry.payload->>'created_at')::TIMESTAMPTZ, NOW())
    ) ON CONFLICT (id) DO NOTHING;
  ELSE
    RAISE EXCEPTION 'Ce type d’élément ne peut pas être restauré.';
  END IF;
  DELETE FROM public.trash WHERE id = p_trash_id;
END;
$$;

/* =============== Row Level Security (RLS) =============== */

ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auth_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.csse_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_class_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.practice_exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trash ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mail_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.school_media ENABLE ROW LEVEL SECURITY;

-- Accès direct interdit aux tables privées auth_credentials et csse_sessions (tout passe par RPC SECURITY DEFINER)
DROP POLICY IF EXISTS deny_auth_credentials ON public.auth_credentials;
CREATE POLICY deny_auth_credentials ON public.auth_credentials FOR ALL USING (FALSE) WITH CHECK (FALSE);

DROP POLICY IF EXISTS deny_csse_sessions ON public.csse_sessions;
CREATE POLICY deny_csse_sessions ON public.csse_sessions FOR ALL USING (FALSE) WITH CHECK (FALSE);

-- Classes & Matières
DROP POLICY IF EXISTS classes_read ON public.classes;
CREATE POLICY classes_read ON public.classes FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS classes_admin ON public.classes;
CREATE POLICY classes_admin ON public.classes FOR ALL USING (public.csse_session_role() = 'admin') WITH CHECK (public.csse_session_role() = 'admin');

DROP POLICY IF EXISTS subjects_read ON public.subjects;
CREATE POLICY subjects_read ON public.subjects FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS subjects_admin ON public.subjects;
CREATE POLICY subjects_admin ON public.subjects FOR ALL USING (public.csse_session_role() = 'admin') WITH CHECK (public.csse_session_role() = 'admin');

-- Profils
DROP POLICY IF EXISTS profiles_read ON public.profiles;
CREATE POLICY profiles_read ON public.profiles FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS profiles_update_self ON public.profiles;
CREATE POLICY profiles_update_self ON public.profiles FOR UPDATE USING (id = public.csse_session_uid()) WITH CHECK (id = public.csse_session_uid());
DROP POLICY IF EXISTS profiles_admin ON public.profiles;
CREATE POLICY profiles_admin ON public.profiles FOR ALL USING (public.csse_session_role() = 'admin') WITH CHECK (public.csse_session_role() = 'admin');

-- Affectations professeurs
DROP POLICY IF EXISTS tca_read ON public.teacher_class_assignments;
CREATE POLICY tca_read ON public.teacher_class_assignments FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS tca_admin ON public.teacher_class_assignments;
CREATE POLICY tca_admin ON public.teacher_class_assignments FOR ALL USING (public.csse_session_role() = 'admin') WITH CHECK (public.csse_session_role() = 'admin');

-- Cours, exercices libres, exercices à rendre, vidéos, annonces
DROP POLICY IF EXISTS courses_read ON public.courses;
CREATE POLICY courses_read ON public.courses FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS courses_write ON public.courses;
CREATE POLICY courses_write ON public.courses FOR ALL USING (public.csse_session_role() IN ('admin', 'teacher')) WITH CHECK (public.csse_session_role() IN ('admin', 'teacher'));

DROP POLICY IF EXISTS practice_read ON public.practice_exercises;
CREATE POLICY practice_read ON public.practice_exercises FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS practice_write ON public.practice_exercises;
CREATE POLICY practice_write ON public.practice_exercises FOR ALL USING (public.csse_session_role() IN ('admin', 'teacher')) WITH CHECK (public.csse_session_role() IN ('admin', 'teacher'));

-- Évaluations STRICTEMENT interdites aux élèves
DROP POLICY IF EXISTS evaluations_staff ON public.evaluations;
CREATE POLICY evaluations_staff ON public.evaluations FOR ALL USING (public.csse_session_role() IN ('admin', 'teacher', 'surveillant')) WITH CHECK (public.csse_session_role() IN ('admin', 'teacher'));

DROP POLICY IF EXISTS exercises_read ON public.exercises;
CREATE POLICY exercises_read ON public.exercises FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS exercises_write ON public.exercises;
CREATE POLICY exercises_write ON public.exercises FOR ALL USING (public.csse_session_role() IN ('admin', 'teacher')) WITH CHECK (public.csse_session_role() IN ('admin', 'teacher'));

DROP POLICY IF EXISTS submissions_access ON public.submissions;
CREATE POLICY submissions_access ON public.submissions FOR ALL
  USING (student_id = public.csse_session_uid() OR public.csse_session_role() IN ('admin', 'teacher'))
  WITH CHECK (student_id = public.csse_session_uid() OR public.csse_session_role() IN ('admin', 'teacher'));

DROP POLICY IF EXISTS videos_read ON public.videos;
CREATE POLICY videos_read ON public.videos FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS videos_write ON public.videos;
CREATE POLICY videos_write ON public.videos FOR ALL USING (public.csse_session_role() IN ('admin', 'teacher')) WITH CHECK (public.csse_session_role() IN ('admin', 'teacher'));

DROP POLICY IF EXISTS announcements_read ON public.announcements;
CREATE POLICY announcements_read ON public.announcements FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS announcements_write ON public.announcements;
CREATE POLICY announcements_write ON public.announcements FOR ALL USING (public.csse_session_role() IN ('admin', 'teacher')) WITH CHECK (public.csse_session_role() IN ('admin', 'teacher'));

DROP POLICY IF EXISTS student_requests_staff ON public.student_requests;
CREATE POLICY student_requests_staff ON public.student_requests FOR ALL USING (public.csse_session_role() IN ('admin', 'teacher')) WITH CHECK (public.csse_session_role() IN ('admin', 'teacher'));

-- Vitrine publique & Contact
DROP POLICY IF EXISTS gallery_public_read ON public.gallery_items;
CREATE POLICY gallery_public_read ON public.gallery_items FOR SELECT USING (active = TRUE OR public.csse_session_role() = 'admin');
DROP POLICY IF EXISTS gallery_admin_write ON public.gallery_items;
CREATE POLICY gallery_admin_write ON public.gallery_items FOR ALL USING (public.csse_session_role() = 'admin') WITH CHECK (public.csse_session_role() = 'admin');

DROP POLICY IF EXISTS channels_public_read ON public.contact_channels;
CREATE POLICY channels_public_read ON public.contact_channels FOR SELECT USING (TRUE);
DROP POLICY IF EXISTS channels_admin_write ON public.contact_channels;
CREATE POLICY channels_admin_write ON public.contact_channels FOR ALL USING (public.csse_session_role() = 'admin') WITH CHECK (public.csse_session_role() = 'admin');

DROP POLICY IF EXISTS contact_requests_public_insert ON public.contact_requests;
CREATE POLICY contact_requests_public_insert ON public.contact_requests FOR INSERT WITH CHECK (TRUE);
DROP POLICY IF EXISTS contact_requests_admin_read ON public.contact_requests;
CREATE POLICY contact_requests_admin_read ON public.contact_requests FOR ALL USING (public.csse_session_role() = 'admin');

-- Corbeille
DROP POLICY IF EXISTS trash_admin ON public.trash;
CREATE POLICY trash_admin ON public.trash FOR ALL USING (public.csse_session_role() = 'admin') WITH CHECK (public.csse_session_role() = 'admin');

-- Messagerie personnel & Boîte mail
DROP POLICY IF EXISTS staff_messages_access ON public.staff_messages;
CREATE POLICY staff_messages_access ON public.staff_messages FOR ALL
  USING (public.csse_session_role() IN ('admin', 'teacher', 'surveillant'))
  WITH CHECK (public.csse_session_role() IN ('admin', 'teacher', 'surveillant'));

DROP POLICY IF EXISTS mail_messages_access ON public.mail_messages;
DROP POLICY IF EXISTS mail_messages_select ON public.mail_messages;
DROP POLICY IF EXISTS mail_messages_insert ON public.mail_messages;
DROP POLICY IF EXISTS mail_messages_update ON public.mail_messages;
DROP POLICY IF EXISTS mail_messages_delete ON public.mail_messages;
CREATE POLICY mail_messages_select ON public.mail_messages FOR SELECT
  USING (from_id = public.csse_session_uid() OR to_id = public.csse_session_uid() OR public.csse_session_role() = 'admin');
CREATE POLICY mail_messages_insert ON public.mail_messages FOR INSERT
  WITH CHECK (
    from_id = public.csse_session_uid()
    AND (
      (from_role = 'student' AND to_role IN ('teacher', 'admin'))
      OR (to_role = 'student' AND from_role IN ('teacher', 'admin'))
    )
  );
CREATE POLICY mail_messages_update ON public.mail_messages FOR UPDATE
  USING (from_id = public.csse_session_uid() OR to_id = public.csse_session_uid())
  WITH CHECK (from_id = public.csse_session_uid() OR to_id = public.csse_session_uid());
CREATE POLICY mail_messages_delete ON public.mail_messages FOR DELETE
  USING (from_id = public.csse_session_uid() OR to_id = public.csse_session_uid());

-- Réglages & Médias
DROP POLICY IF EXISTS user_settings_self ON public.user_settings;
CREATE POLICY user_settings_self ON public.user_settings FOR ALL
  USING (user_id = public.csse_session_uid())
  WITH CHECK (user_id = public.csse_session_uid());

DROP POLICY IF EXISTS app_settings_read ON public.app_settings;
CREATE POLICY app_settings_read ON public.app_settings FOR SELECT USING (public.csse_session_uid() IS NOT NULL);
DROP POLICY IF EXISTS app_settings_admin ON public.app_settings;
CREATE POLICY app_settings_admin ON public.app_settings FOR ALL USING (public.csse_session_role() = 'admin') WITH CHECK (public.csse_session_role() = 'admin');

DROP POLICY IF EXISTS school_media_access ON public.school_media;
CREATE POLICY school_media_access ON public.school_media FOR ALL
  USING (public.csse_session_uid() IS NOT NULL)
  WITH CHECK (public.csse_session_uid() IS NOT NULL);

/* =============== Storage & Realtime =============== */

INSERT INTO storage.buckets (id, name, public)
VALUES ('school-files', 'school-files', FALSE)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS school_files_select ON storage.objects;
CREATE POLICY school_files_select ON storage.objects FOR SELECT USING (bucket_id = 'school-files');
DROP POLICY IF EXISTS school_files_insert ON storage.objects;
CREATE POLICY school_files_insert ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'school-files');
DROP POLICY IF EXISTS school_files_delete ON storage.objects;
CREATE POLICY school_files_delete ON storage.objects FOR DELETE USING (bucket_id = 'school-files');

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.staff_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.mail_messages;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

/* =============== Données initiales =============== */

INSERT INTO public.classes (id, name, level) VALUES
  ('seconde-s', 'Seconde S', 2),
  ('premiere-s1', 'Première S1', 1),
  ('premiere-s2', 'Première S2', 1),
  ('terminale-s1', 'Terminale S1', 0),
  ('terminale-s2', 'Terminale S2', 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.app_settings (id, max_note_length, max_announcement_length, contact_email)
VALUES ('1', 500, 2000, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.profiles (id, full_name, email, identifiant, role, class_id, track, can_add_reinforcement, avatar, subject)
VALUES ('admin', 'Administration CSSE-SADA', 'admin@csse-sada.sn', 'admin', 'admin', NULL, NULL, TRUE, 'catalog:admin:01', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.auth_credentials (id, uid, identifiant, salt, hash, role)
VALUES (
  'admin',
  'admin',
  'admin',
  'c7ddedcc138b3d0f2f2835557d9d6e52',
  'fb9e93d9be6b2a1a31f10b8a781284bf7feaefbc2594708579a4164daa0bbe89',
  'admin'
)
ON CONFLICT (id) DO NOTHING;
