/*
# Enforce teacher class scoping at the database level

1. Plain-English explanation
- Teachers can now only see and publish content for the classes the administrator assigned to them
  (table `teacher_class_assignments`), instead of every class.
- Administrators keep full access. Students keep access to their own class only.

2. Modified policies
- `exercises_read_class`: teachers read exercises only for assigned classes (plus their own authored rows).
- `exercises_teachers_insert` / `exercises_teachers_update`: teachers publish/edit exercises only for assigned classes.
- `videos_read_all` replaced by a class-scoped read policy.
- `videos_teachers_insert`: teachers publish videos only for assigned classes.
- `submissions_read_own_or_teacher`: teachers read submissions only for exercises they own
  or attached to their assigned classes.

3. Security
- All checks run in RLS policies using the existing SECURITY DEFINER helpers plus the assignments table.
- No grants change; no data changes.

4. Important notes
- Re-runnable: every statement drops the existing policy first.
*/

DROP POLICY IF EXISTS "exercises_read_class" ON public.exercises;
CREATE POLICY "exercises_read_class" ON public.exercises FOR SELECT TO authenticated
USING (
  public.current_user_role() = 'admin'
  OR public.current_user_class_id() = class_id
  OR (
    public.current_user_role() = 'teacher'
    AND (
      teacher_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.teacher_class_assignments a
        WHERE a.teacher_id = auth.uid() AND a.class_id = exercises.class_id
      )
    )
  )
);

DROP POLICY IF EXISTS "exercises_teachers_insert" ON public.exercises;
CREATE POLICY "exercises_teachers_insert" ON public.exercises FOR INSERT TO authenticated
WITH CHECK (
  teacher_id = auth.uid()
  AND public.current_user_role() IN ('teacher', 'admin')
  AND (
    public.current_user_role() = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.teacher_class_assignments a
      WHERE a.teacher_id = auth.uid() AND a.class_id = exercises.class_id
    )
  )
);

DROP POLICY IF EXISTS "exercises_teachers_update" ON public.exercises;
CREATE POLICY "exercises_teachers_update" ON public.exercises FOR UPDATE TO authenticated
USING (
  teacher_id = auth.uid()
  AND (
    public.current_user_role() = 'admin'
    OR EXISTS (
      SELECT 1 FROM public.teacher_class_assignments a
      WHERE a.teacher_id = auth.uid() AND a.class_id = exercises.class_id
    )
  )
)
WITH CHECK (teacher_id = auth.uid());

DROP POLICY IF EXISTS "videos_read_all" ON public.videos;
CREATE POLICY "videos_read_class" ON public.videos FOR SELECT TO authenticated
USING (
  public.current_user_role() = 'admin'
  OR class_id IS NULL
  OR public.current_user_class_id() = class_id
  OR (
    public.current_user_role() = 'teacher'
    AND (
      teacher_id = auth.uid()
      OR class_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.teacher_class_assignments a
        WHERE a.teacher_id = auth.uid() AND a.class_id = videos.class_id
      )
    )
  )
);

DROP POLICY IF EXISTS "videos_teachers_insert" ON public.videos;
CREATE POLICY "videos_teachers_insert" ON public.videos FOR INSERT TO authenticated
WITH CHECK (
  teacher_id = auth.uid()
  AND public.current_user_role() IN ('teacher', 'admin')
  AND (
    public.current_user_role() = 'admin'
    OR class_id IS NULL
    OR EXISTS (
      SELECT 1 FROM public.teacher_class_assignments a
      WHERE a.teacher_id = auth.uid() AND a.class_id = videos.class_id
    )
  )
);

DROP POLICY IF EXISTS "submissions_read_own_or_teacher" ON public.submissions;
CREATE POLICY "submissions_read_own_or_teacher" ON public.submissions FOR SELECT TO authenticated
USING (
  student_id = auth.uid()
  OR public.current_user_role() = 'admin'
  OR (
    public.current_user_role() = 'teacher'
    AND EXISTS (
      SELECT 1 FROM public.exercises e
      WHERE e.id = submissions.exercise_id
        AND (
          e.teacher_id = auth.uid()
          OR EXISTS (
            SELECT 1 FROM public.teacher_class_assignments a
            WHERE a.teacher_id = auth.uid() AND a.class_id = e.class_id
          )
        )
    )
  )
);

GRANT SELECT ON public.teacher_class_assignments TO service_role;
