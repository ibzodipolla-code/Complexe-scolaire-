/*
# Fix profile access policies without recursive checks

1. Plain-English explanation
- Fixes the error where a valid account was told that its profile did not exist.
- The previous security rule checked the `profiles` table from inside another `profiles` rule, causing a recursive policy evaluation and returning no profile to the application.
- Adds two private database helpers that read the signed-in user's role and class safely.
2. New functions
- `current_user_role()` — returns the role for the signed-in account.
- `current_user_class_id()` — returns the class for the signed-in student.
3. Modified policies
- Replaces recursive profile, exercise, submission, video and announcement checks with the secure helpers.
- The user's own profile remains readable and editable only by that user.
- Teachers and administrators can read the staff-managed profile lists needed by their spaces.
4. Security
- Helpers are SECURITY DEFINER with a fixed search path.
- Anonymous users cannot execute the helpers.
- No tables, rows or passwords are deleted or changed.
*/

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.current_user_class_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT class_id FROM public.profiles WHERE id = auth.uid();
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_user_class_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.current_user_class_id() TO authenticated;

DROP POLICY IF EXISTS "profiles_staff_read_all" ON public.profiles;
CREATE POLICY "profiles_staff_read_all" ON public.profiles FOR SELECT TO authenticated
  USING (public.current_user_role() IN ('teacher', 'admin'));

DROP POLICY IF EXISTS "profiles_admin_update_all" ON public.profiles;
CREATE POLICY "profiles_admin_update_all" ON public.profiles FOR UPDATE TO authenticated
  USING (public.current_user_role() = 'admin')
  WITH CHECK (public.current_user_role() = 'admin');

DROP POLICY IF EXISTS "exercises_read_class" ON public.exercises;
CREATE POLICY "exercises_read_class" ON public.exercises FOR SELECT TO authenticated
  USING (public.current_user_role() = 'teacher' OR public.current_user_class_id() = class_id);

DROP POLICY IF EXISTS "exercises_teachers_insert" ON public.exercises;
CREATE POLICY "exercises_teachers_insert" ON public.exercises FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('teacher', 'admin') AND teacher_id = auth.uid());

DROP POLICY IF EXISTS "submissions_read_own_or_teacher" ON public.submissions;
CREATE POLICY "submissions_read_own_or_teacher" ON public.submissions FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.current_user_role() IN ('teacher', 'admin'));

DROP POLICY IF EXISTS "submissions_students_insert" ON public.submissions;
CREATE POLICY "submissions_students_insert" ON public.submissions FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() AND public.current_user_role() = 'student');

DROP POLICY IF EXISTS "submissions_teachers_update" ON public.submissions;
CREATE POLICY "submissions_teachers_update" ON public.submissions FOR UPDATE TO authenticated
  USING (public.current_user_role() IN ('teacher', 'admin'))
  WITH CHECK (public.current_user_role() IN ('teacher', 'admin'));

DROP POLICY IF EXISTS "videos_teachers_insert" ON public.videos;
CREATE POLICY "videos_teachers_insert" ON public.videos FOR INSERT TO authenticated
  WITH CHECK (public.current_user_role() IN ('teacher', 'admin') AND teacher_id = auth.uid());

DROP POLICY IF EXISTS "announcements_staff_insert" ON public.announcements;
CREATE POLICY "announcements_staff_insert" ON public.announcements FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND public.current_user_role() IN ('teacher', 'admin'));

DROP POLICY IF EXISTS "announcements_teachers_insert" ON public.announcements;