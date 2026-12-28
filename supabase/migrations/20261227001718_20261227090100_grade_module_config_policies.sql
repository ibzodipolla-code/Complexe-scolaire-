/*
# Module notes — étape 1b : politiques RLS de la configuration

1. Sécurité
- subjects, class_subjects, grade_settings, grade_appreciations : lecture staff
  (teacher, surveillant, admin) ; écriture admin uniquement.
- module_settings : lecture pour tout connecté ; écriture admin.
- audit_log : lecture admin uniquement ; écriture via trigger SECURITY DEFINER plus tard.
- Toutes les politiques sont TO authenticated ; pas d'accès anon.
*/

DROP POLICY IF EXISTS "staff_read_subjects" ON public.subjects;
CREATE POLICY "staff_read_subjects" ON public.subjects FOR SELECT TO authenticated
USING (current_user_role() IN ('teacher','surveillant','admin'));

DROP POLICY IF EXISTS "admin_write_subjects" ON public.subjects;
CREATE POLICY "admin_write_subjects" ON public.subjects FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "admin_update_subjects" ON public.subjects;
CREATE POLICY "admin_update_subjects" ON public.subjects FOR UPDATE TO authenticated
USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "admin_delete_subjects" ON public.subjects;
CREATE POLICY "admin_delete_subjects" ON public.subjects FOR DELETE TO authenticated
USING (current_user_role() = 'admin');

DROP POLICY IF EXISTS "staff_read_class_subjects" ON public.class_subjects;
CREATE POLICY "staff_read_class_subjects" ON public.class_subjects FOR SELECT TO authenticated
USING (current_user_role() IN ('teacher','surveillant','admin'));

DROP POLICY IF EXISTS "admin_insert_class_subjects" ON public.class_subjects;
CREATE POLICY "admin_insert_class_subjects" ON public.class_subjects FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "admin_update_class_subjects" ON public.class_subjects;
CREATE POLICY "admin_update_class_subjects" ON public.class_subjects FOR UPDATE TO authenticated
USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "admin_delete_class_subjects" ON public.class_subjects;
CREATE POLICY "admin_delete_class_subjects" ON public.class_subjects FOR DELETE TO authenticated
USING (current_user_role() = 'admin');

DROP POLICY IF EXISTS "staff_read_grade_settings" ON public.grade_settings;
CREATE POLICY "staff_read_grade_settings" ON public.grade_settings FOR SELECT TO authenticated
USING (current_user_role() IN ('teacher','surveillant','admin'));

DROP POLICY IF EXISTS "admin_update_grade_settings" ON public.grade_settings;
CREATE POLICY "admin_update_grade_settings" ON public.grade_settings FOR UPDATE TO authenticated
USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "staff_read_appreciations" ON public.grade_appreciations;
CREATE POLICY "staff_read_appreciations" ON public.grade_appreciations FOR SELECT TO authenticated
USING (current_user_role() IN ('teacher','surveillant','admin'));

DROP POLICY IF EXISTS "admin_insert_appreciations" ON public.grade_appreciations;
CREATE POLICY "admin_insert_appreciations" ON public.grade_appreciations FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "admin_delete_appreciations" ON public.grade_appreciations;
CREATE POLICY "admin_delete_appreciations" ON public.grade_appreciations FOR DELETE TO authenticated
USING (current_user_role() = 'admin');

DROP POLICY IF EXISTS "authed_read_module_settings" ON public.module_settings;
CREATE POLICY "authed_read_module_settings" ON public.module_settings FOR SELECT TO authenticated
USING (true);

DROP POLICY IF EXISTS "admin_update_module_settings" ON public.module_settings;
CREATE POLICY "admin_update_module_settings" ON public.module_settings FOR UPDATE TO authenticated
USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "admin_read_audit_log" ON public.audit_log;
CREATE POLICY "admin_read_audit_log" ON public.audit_log FOR SELECT TO authenticated
USING (current_user_role() = 'admin');