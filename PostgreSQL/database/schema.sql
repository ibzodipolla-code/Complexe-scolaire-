-- Schéma PostgreSQL complet pour la plateforme CSSE-SADA · Tamimou Wane

CREATE TABLE IF NOT EXISTS classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS subjects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  identifiant TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student', 'surveillant')),
  class_id TEXT NULL REFERENCES classes(id) ON DELETE SET NULL,
  track TEXT NULL CHECK (track IN ('ecole', 'renforcement')),
  can_add_reinforcement BOOLEAN NOT NULL DEFAULT FALSE,
  avatar TEXT NULL,
  subject TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role_class ON profiles(role, class_id);

CREATE TABLE IF NOT EXISTS auth_credentials (
  id TEXT PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  identifiant TEXT NOT NULL UNIQUE,
  salt TEXT NOT NULL,
  hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'student', 'surveillant')),
  student_password TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS teacher_class_assignments (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tca_teacher ON teacher_class_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS idx_tca_class ON teacher_class_assignments(class_id);

CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject TEXT NULL,
  title TEXT NOT NULL,
  description TEXT NULL,
  attachment_url TEXT NULL,
  attachment_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_courses_class_created ON courses(class_id, created_at DESC);

CREATE TABLE IF NOT EXISTS practice_exercises (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject TEXT NULL,
  title TEXT NOT NULL,
  description TEXT NULL,
  attachment_url TEXT NULL,
  attachment_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_practice_class_created ON practice_exercises(class_id, created_at DESC);

CREATE TABLE IF NOT EXISTS evaluations (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  subject TEXT NULL,
  eval_type TEXT NOT NULL CHECK (eval_type IN ('devoir', 'controle', 'composition', 'examen')),
  title TEXT NOT NULL,
  description TEXT NULL,
  planned_at TIMESTAMPTZ NULL,
  attachment_url TEXT NULL,
  attachment_name TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_evaluations_teacher ON evaluations(teacher_id, created_at DESC);

CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  class_id TEXT NOT NULL,
  teacher_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  instruction TEXT NOT NULL,
  due_at TIMESTAMPTZ NOT NULL,
  attachment_url TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_exercises_class_due ON exercises(class_id, due_at);

CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  exercise_id TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  note TEXT NULL,
  attachment_url TEXT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'graded')),
  grade DOUBLE PRECISION NULL,
  feedback TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_submissions_exercise ON submissions(exercise_id);
CREATE INDEX IF NOT EXISTS idx_submissions_student ON submissions(student_id);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  class_id TEXT NULL,
  title TEXT NOT NULL,
  description TEXT NULL,
  url TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcements_created ON announcements(created_at DESC);

CREATE TABLE IF NOT EXISTS student_requests (
  id TEXT PRIMARY KEY,
  proposed_by TEXT NOT NULL,
  full_name TEXT NOT NULL,
  class_id TEXT NOT NULL,
  track TEXT NOT NULL CHECK (track IN ('ecole', 'renforcement')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS gallery_items (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contact_channels (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL DEFAULT 'autre',
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contact_requests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trash (
  id TEXT PRIMARY KEY,
  table_name TEXT NOT NULL,
  row_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  deleted_by TEXT NULL,
  deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_messages (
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

CREATE INDEX IF NOT EXISTS idx_staff_messages_at ON staff_messages(sent_at ASC);

CREATE TABLE IF NOT EXISTS mail_messages (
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

CREATE INDEX IF NOT EXISTS idx_mail_to ON mail_messages(to_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_mail_from ON mail_messages(from_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  theme TEXT NOT NULL DEFAULT 'light',
  accent TEXT NOT NULL DEFAULT 'green',
  font_scale INTEGER NOT NULL DEFAULT 100,
  email_announcements BOOLEAN NOT NULL DEFAULT TRUE,
  email_grades BOOLEAN NOT NULL DEFAULT TRUE,
  signature TEXT NULL,
  announcement_limit INTEGER NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY,
  max_note_length INTEGER NOT NULL DEFAULT 500,
  max_announcement_length INTEGER NOT NULL DEFAULT 2000,
  contact_email TEXT NULL
);

CREATE TABLE IF NOT EXISTS stored_files (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('upload', 'media')),
  content_bytes BYTEA NULL,
  data_url TEXT NULL,
  mime_type TEXT NOT NULL,
  file_name TEXT NOT NULL,
  category TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO classes (id, name, level) VALUES
  ('seconde-s', 'Seconde S', 2),
  ('premiere-s1', 'Première S1', 1),
  ('premiere-s2', 'Première S2', 1),
  ('terminale-s1', 'Terminale S1', 0),
  ('terminale-s2', 'Terminale S2', 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO app_settings (id, max_note_length, max_announcement_length, contact_email)
VALUES ('1', 500, 2000, NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO profiles (id, full_name, email, identifiant, role, class_id, track, can_add_reinforcement, avatar, subject)
VALUES ('admin', 'Administration CSSE-SADA', 'admin@csse-sada.sn', 'admin', 'admin', NULL, NULL, TRUE, 'catalog:admin:01', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO auth_credentials (id, uid, identifiant, salt, hash, role)
VALUES (
  'admin',
  'admin',
  'admin',
  'c7ddedcc138b3d0f2f2835557d9d6e52',
  'fb9e93d9be6b2a1a31f10b8a781284bf7feaefbc2594708579a4164daa0bbe89',
  'admin'
)
ON CONFLICT (id) DO NOTHING;
