/*
# Notes 2d : politiques RLS de attendance et timetable

- attendance : lecture staff + élève (uniquement ses lignes) ; insertion prof de la classe
  ou admin ; modification/suppression staff.
- timetable : lecture pour tous les connectés ; écriture admin + surveillants.
*/

DROP POLICY IF EXISTS "attendance_read" ON public.attendance;
CREATE POLICY "attendance_read" ON public.attendance FOR SELECT TO authenticated
USING (
  current_user_role() IN ('teacher','surveillant','admin')
  OR (current_user_role() = 'student' AND student_id = auth.uid())
);

DROP POLICY IF EXISTS "attendance_teacher_insert" ON public.attendance;
CREATE POLICY "attendance_teacher_insert" ON public.attendance FOR INSERT TO authenticated
WITH CHECK (
  current_user_role() = 'admin'
  OR (current_user_role() = 'teacher' AND is_teacher_of_class(class_id))
  OR current_user_role() = 'surveillant'
);

DROP POLICY IF EXISTS "attendance_staff_update" ON public.attendance;
CREATE POLICY "attendance_staff_update" ON public.attendance FOR UPDATE TO authenticated
USING (current_user_role() IN ('teacher','surveillant','admin'));

DROP POLICY IF EXISTS "attendance_staff_delete" ON public.attendance;
CREATE POLICY "attendance_staff_delete" ON public.attendance FOR DELETE TO authenticated
USING (current_user_role() IN ('teacher','surveillant','admin'));

DROP POLICY IF EXISTS "timetable_read" ON public.timetable;
CREATE POLICY "timetable_read" ON public.timetable FOR SELECT TO authenticated
USING (current_user_role() IN ('teacher','surveillant','admin','student'));

DROP POLICY IF EXISTS "timetable_staff_insert" ON public.timetable;
CREATE POLICY "timetable_staff_insert" ON public.timetable FOR INSERT TO authenticated
WITH CHECK (current_user_role() IN ('admin','surveillant'));

DROP POLICY IF EXISTS "timetable_staff_update" ON public.timetable;
CREATE POLICY "timetable_staff_update" ON public.timetable FOR UPDATE TO authenticated
USING (current_user_role() IN ('admin','surveillant'))
WITH CHECK (current_user_role() IN ('admin','surveillant'));

DROP POLICY IF EXISTS "timetable_staff_delete" ON public.timetable;
CREATE POLICY "timetable_staff_delete" ON public.timetable FOR DELETE TO authenticated
USING (current_user_role() IN ('admin','surveillant'));