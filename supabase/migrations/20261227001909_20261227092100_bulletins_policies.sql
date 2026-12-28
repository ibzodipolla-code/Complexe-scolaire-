/*
# Notes 3b : politiques RLS des bulletins

- Lecture : admin et staff lisent tout ; élève uniquement ses bulletins publiés.
- Écriture : admin uniquement (insert, update, delete).
*/

DROP POLICY IF EXISTS "bulletins_staff_read" ON public.bulletins;
CREATE POLICY "bulletins_staff_read" ON public.bulletins FOR SELECT TO authenticated
USING (
  current_user_role() IN ('teacher','surveillant','admin')
  OR (current_user_role() = 'student' AND student_id = auth.uid() AND status = 'published')
);

DROP POLICY IF EXISTS "bulletins_admin_insert" ON public.bulletins;
CREATE POLICY "bulletins_admin_insert" ON public.bulletins FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "bulletins_admin_update" ON public.bulletins;
CREATE POLICY "bulletins_admin_update" ON public.bulletins FOR UPDATE TO authenticated
USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "bulletins_admin_delete" ON public.bulletins;
CREATE POLICY "bulletins_admin_delete" ON public.bulletins FOR DELETE TO authenticated
USING (current_user_role() = 'admin');