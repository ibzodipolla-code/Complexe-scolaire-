/*
# Correctif : lecture des matières et des profils staff par les élèves

## Problème
Les politiques actuelles réservent la lecture de `subjects` et `class_subjects`
aux rôles teacher/surveillant/admin. L'élève peut lire son emploi du temps
(`timetable`), mais sans les noms des matières — l'affichage devient « Matière ».
De même, les noms des professeurs ne sont pas lisibles (profils réservés au staff).

## Correction
- Les élèves authentifiés peuvent LIRE `subjects` et `class_subjects`
  (lecture seule, aucune écriture).
- Les élèves authentifiés peuvent lire les profils du personnel
  (teachers, surveillants, administration) — uniquement pour afficher les noms.

Ce fichier complète `20261227_fix_compute_engine.sql` et
`20261227_fix_signup_security.sql`. Exécuter une seule fois dans l'éditeur SQL.
*/

DROP POLICY IF EXISTS "students_read_subjects" ON public.subjects;
CREATE POLICY "students_read_subjects" ON public.subjects FOR SELECT TO authenticated
USING (public.current_user_role() = 'student');

DROP POLICY IF EXISTS "students_read_class_subjects" ON public.class_subjects;
CREATE POLICY "students_read_class_subjects" ON public.class_subjects FOR SELECT TO authenticated
USING (public.current_user_role() = 'student');

DROP POLICY IF EXISTS "students_read_staff_profiles" ON public.profiles;
CREATE POLICY "students_read_staff_profiles" ON public.profiles FOR SELECT TO authenticated
USING (
  public.current_user_role() = 'student'
  AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role = 'student')
  AND role IN ('teacher', 'surveillant', 'admin')
);
