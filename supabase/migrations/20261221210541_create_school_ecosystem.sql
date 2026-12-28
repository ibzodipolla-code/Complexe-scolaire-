/*
# Create the school ecosystem (accounts, classes, exercises, submissions, videos, announcements)

1. Plain-English explanation
- This migration builds the real data model of the CSSE-SADA TAMIMOU WANE high school platform.
- Real accounts: every person signs up with email + password. A `profiles` row is created with their role (student or teacher).
- Classes: the school has 5 classes — Seconde S, Première S1, Première S2, Terminale S1, Terminale S2.
- Teachers publish exercises (with a class, a due date and an optional attachment link), students submit their work with an optional note (max 500 characters).
- Teachers publish video lessons (YouTube or Vimeo links), students watch them.
- Teachers and the school publish announcements for students.
2. New Tables
- `profiles` — one row per account: id (matches auth.users id), full_name, email, role ('student' | 'teacher'), class_id (students only), created_at.
- `classes` — the 5 classes: id, name, level (cycle order), created_at.
- `exercises` — teacher-published work: id, class_id, teacher_id, title, instruction, due_at, attachment_url (optional), created_at.
- `submissions` — student work: id, exercise_id, student_id, note (max 500 chars, optional), attachment_url (optional), status ('submitted' | 'graded'), grade (0-20, optional), feedback (optional), created_at.
- `videos` — teacher-published lessons: id, teacher_id, title, description, url, class_id (optional: if null, visible to all), created_at.
- `announcements` — school/teacher messages: id, author_id, title, body, created_at.
3. Modified Tables
- None. All tables are new.
4. Security
- RLS enabled on every table.
- `classes` is public read (everyone can see the 5 classes).
- `profiles`: each authenticated user reads their own profile; signup creates it via the client (authenticated insert own row). Teachers can read student profiles of the school (needed for the students list).
- `exercises`: students read exercises of their class; teachers create/edit/delete their own.
- `submissions`: students create and read their own; teachers read all and update to grade.
- `videos`: everyone authenticated reads; teachers create/delete their own.
- `announcements`: authenticated read; teachers create/delete their own.
- Grants given to `authenticated` only — the app requires sign-in.
5. Important notes
- Class order: Seconde S (level 2), Première S1/S2 (level 1), Terminale S1/S2 (level 0, final year). The platform does not manage primary or middle school.
- The note on a submission is OPTIONAL (max 500 characters) so students never lose time.
- No grades or statistics are invented anywhere; they only appear once a teacher enters real data.
*/

CREATE TABLE IF NOT EXISTS classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  level int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('student','teacher')),
  class_id uuid REFERENCES classes(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exercises (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  teacher_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  instruction text NOT NULL,
  due_at timestamptz NOT NULL,
  attachment_url text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exercise_id uuid NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  note text CHECK (char_length(note) <= 500),
  attachment_url text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','graded')),
  grade numeric(4,2) CHECK (grade >= 0 AND grade <= 20),
  feedback text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (exercise_id, student_id)
);

CREATE TABLE IF NOT EXISTS videos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  class_id uuid REFERENCES classes(id),
  title text NOT NULL,
  description text,
  url text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE exercises ENABLE ROW LEVEL SECURITY;
ALTER TABLE submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;

-- Grants (app requires sign-in)
GRANT SELECT ON classes TO authenticated, anon;
GRANT SELECT, INSERT, UPDATE ON profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON exercises TO authenticated;
GRANT SELECT, INSERT, UPDATE ON submissions TO authenticated;
GRANT SELECT, INSERT, DELETE ON videos TO authenticated;
GRANT SELECT, INSERT, DELETE ON announcements TO authenticated;

-- classes: public read
DROP POLICY IF EXISTS "classes_public_read" ON classes;
CREATE POLICY "classes_public_read" ON classes FOR SELECT TO anon, authenticated USING (true);

-- profiles
DROP POLICY IF EXISTS "profiles_read_own" ON profiles;
CREATE POLICY "profiles_read_own" ON profiles FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_teachers_read_all" ON profiles;
CREATE POLICY "profiles_teachers_read_all" ON profiles FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'teacher'));

DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
CREATE POLICY "profiles_insert_own" ON profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own" ON profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- exercises
DROP POLICY IF EXISTS "exercises_read_class" ON exercises;
CREATE POLICY "exercises_read_class" ON exercises FOR SELECT TO authenticated
  USING (
    EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'teacher')
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.class_id = exercises.class_id)
  );

DROP POLICY IF EXISTS "exercises_teachers_insert" ON exercises;
CREATE POLICY "exercises_teachers_insert" ON exercises FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'teacher') AND teacher_id = auth.uid());

DROP POLICY IF EXISTS "exercises_teachers_update" ON exercises;
CREATE POLICY "exercises_teachers_update" ON exercises FOR UPDATE TO authenticated
  USING (teacher_id = auth.uid()) WITH CHECK (teacher_id = auth.uid());

DROP POLICY IF EXISTS "exercises_teachers_delete" ON exercises;
CREATE POLICY "exercises_teachers_delete" ON exercises FOR DELETE TO authenticated
  USING (teacher_id = auth.uid());

-- submissions
DROP POLICY IF EXISTS "submissions_read_own_or_teacher" ON submissions;
CREATE POLICY "submissions_read_own_or_teacher" ON submissions FOR SELECT TO authenticated
  USING (
    student_id = auth.uid()
    OR EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'teacher')
  );

DROP POLICY IF EXISTS "submissions_students_insert" ON submissions;
CREATE POLICY "submissions_students_insert" ON submissions FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() AND EXISTS (
    SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'student'
  ));

DROP POLICY IF EXISTS "submissions_students_update" ON submissions;
CREATE POLICY "submissions_students_update" ON submissions FOR UPDATE TO authenticated
  USING (student_id = auth.uid() AND status = 'submitted') WITH CHECK (student_id = auth.uid());

-- teachers grade submissions
DROP POLICY IF EXISTS "submissions_teachers_update" ON submissions;
CREATE POLICY "submissions_teachers_update" ON submissions FOR UPDATE TO authenticated
  USING (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'teacher'))
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'teacher'));

-- videos
DROP POLICY IF EXISTS "videos_read_all" ON videos;
CREATE POLICY "videos_read_all" ON videos FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "videos_teachers_insert" ON videos;
CREATE POLICY "videos_teachers_insert" ON videos FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'teacher') AND teacher_id = auth.uid());

DROP POLICY IF EXISTS "videos_teachers_delete" ON videos;
CREATE POLICY "videos_teachers_delete" ON videos FOR DELETE TO authenticated
  USING (teacher_id = auth.uid());

-- announcements
DROP POLICY IF EXISTS "announcements_read_all" ON announcements;
CREATE POLICY "announcements_read_all" ON announcements FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "announcements_teachers_insert" ON announcements;
CREATE POLICY "announcements_teachers_insert" ON announcements FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM profiles p WHERE p.id = auth.uid() AND p.role = 'teacher') AND author_id = auth.uid());

DROP POLICY IF EXISTS "announcements_teachers_delete" ON announcements;
CREATE POLICY "announcements_teachers_delete" ON announcements FOR DELETE TO authenticated
  USING (author_id = auth.uid());

-- Seed the 5 classes of the lycée
INSERT INTO classes (name, level) VALUES
  ('Seconde S', 2),
  ('Première S1', 1),
  ('Première S2', 1),
  ('Terminale S1', 0),
  ('Terminale S2', 0)
ON CONFLICT (name) DO NOTHING;