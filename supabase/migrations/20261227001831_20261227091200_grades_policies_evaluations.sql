/*
# Notes 2c : politiques RLS de evaluations et grades

- evaluations : lecture staff ; insertion admin ou prof assigné ; modification/suppression
  admin ou prof auteur/assigné.
- grades : lecture staff + élève (uniquement ses lignes) ; écriture admin ou prof assigné
  à la classe de l'évaluation.
*/

DROP POLICY IF EXISTS "evaluations_staff_read" ON public.evaluations;
CREATE POLICY "evaluations_staff_read" ON public.evaluations FOR SELECT TO authenticated
USING (current_user_role() IN ('teacher','surveillant','admin'));

DROP POLICY IF EXISTS "evaluations_admin_insert" ON public.evaluations;
CREATE POLICY "evaluations_admin_insert" ON public.evaluations FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "evaluations_teacher_insert" ON public.evaluations;
CREATE POLICY "evaluations_teacher_insert" ON public.evaluations FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'teacher' AND is_teacher_of_class(class_id));

DROP POLICY IF EXISTS "evaluations_staff_update" ON public.evaluations;
CREATE POLICY "evaluations_staff_update" ON public.evaluations FOR UPDATE TO authenticated
USING (current_user_role() = 'admin' OR (current_user_role() = 'teacher' AND (teacher_id = auth.uid() OR is_teacher_of_class(class_id))))
WITH CHECK (current_user_role() = 'admin' OR (current_user_role() = 'teacher' AND (teacher_id = auth.uid() OR is_teacher_of_class(class_id))));

DROP POLICY IF EXISTS "evaluations_staff_delete" ON public.evaluations;
CREATE POLICY "evaluations_staff_delete" ON public.evaluations FOR DELETE TO authenticated
USING (current_user_role() = 'admin' OR (current_user_role() = 'teacher' AND teacher_id = auth.uid()));

DROP POLICY IF EXISTS "grades_read" ON public.grades;
CREATE POLICY "grades_read" ON public.grades FOR SELECT TO authenticated
USING (
  current_user_role() IN ('teacher','surveillant','admin')
  OR (current_user_role() = 'student' AND student_id = auth.uid())
);

DROP POLICY IF EXISTS "grades_staff_insert" ON public.grades;
CREATE POLICY "grades_staff_insert" ON public.grades FOR INSERT TO authenticated
WITH CHECK (
  current_user_role() = 'admin'
  OR (current_user_role() = 'teacher' AND is_teacher_of_class(
    (SELECT class_id FROM public.evaluations WHERE id = evaluation_id)))
);

DROP POLICY IF EXISTS "grades_staff_update" ON public.grades;
CREATE POLICY "grades_staff_update" ON public.grades FOR UPDATE TO authenticated
USING (
  current_user_role() = 'admin'
  OR (current_user_role() = 'teacher' AND is_teacher_of_class(
    (SELECT class_id FROM public.evaluations WHERE id = evaluation_id)))
);

DROP POLICY IF EXISTS "grades_staff_delete" ON public.grades;
CREATE POLICY "grades_staff_delete" ON public.grades FOR DELETE TO authenticated
USING (
  current_user_role() = 'admin'
  OR (current_user_role() = 'teacher' AND is_teacher_of_class(
    (SELECT class_id FROM public.evaluations WHERE id = evaluation_id)))
);