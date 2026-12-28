/*
# Teacher class assignments

1. Plain-English explanation
- Teachers no longer automatically see every class. The administrator chooses which classes each teacher can work with.
- A new table links a teacher (profiles.id) to the classes (classes.id) they are assigned to.
- The administrator assigns and removes these links from the admin space, with a double confirmation before each change.
- Students remain linked to a class through profiles.class_id and are unaffected.

2. New Tables
- `teacher_class_assignments`
  - `teacher_id` (uuid, primary key part, references profiles on delete cascade)
  - `class_id` (uuid, primary key part, references classes on delete cascade)
  - `assigned_at` (timestamptz, default now())

3. Security
- RLS enabled on the new table.
- Admins: full read/insert/delete on assignments (via current_user_role()).
- Teachers: read-only on their own assignments, so their space can filter classes.
- Students: no access.
- Grants follow the same rules: authenticated only, scoped to those verbs.
- Service role keeps full access for the account-creation edge function.

4. Important notes
- No data is deleted or modified; existing behaviors keep working until the apps use this table.
*/

CREATE TABLE IF NOT EXISTS public.teacher_class_assignments (
  teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (teacher_id, class_id)
);

ALTER TABLE public.teacher_class_assignments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.teacher_class_assignments TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teacher_class_assignments TO service_role;

DROP POLICY IF EXISTS "assignments_admin_manage" ON public.teacher_class_assignments;
CREATE POLICY "assignments_admin_manage" ON public.teacher_class_assignments FOR SELECT
TO authenticated
USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "assignments_admin_insert" ON public.teacher_class_assignments;
CREATE POLICY "assignments_admin_insert" ON public.teacher_class_assignments FOR INSERT
TO authenticated
WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "assignments_admin_delete" ON public.teacher_class_assignments;
CREATE POLICY "assignments_admin_delete" ON public.teacher_class_assignments FOR DELETE
TO authenticated
USING (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "assignments_teacher_read_own" ON public.teacher_class_assignments;
CREATE POLICY "assignments_teacher_read_own" ON public.teacher_class_assignments FOR SELECT
TO authenticated
USING (teacher_id = auth.uid() AND public.current_user_role() = 'teacher');
