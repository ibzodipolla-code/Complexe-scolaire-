/*
# Notes 2b-v2 : trigger notes + fonction prof de la classe

- Trigger validate_grade_value : la note doit rester dans le barème de l'évaluation.
- is_teacher_of_class(uuid) SECURITY DEFINER pour éviter la récursion RLS.
*/

CREATE OR REPLACE FUNCTION public.validate_grade_value() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.value IS NOT NULL THEN
    IF NEW.value < 0 OR NEW.value > (SELECT max_note FROM public.evaluations WHERE id = NEW.evaluation_id) THEN
      RAISE EXCEPTION 'La note doit être entre 0 et le barème de l''évaluation.';
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS grades_validate_value ON public.grades;
CREATE TRIGGER grades_validate_value
BEFORE INSERT OR UPDATE ON public.grades
FOR EACH ROW EXECUTE FUNCTION public.validate_grade_value();

CREATE OR REPLACE FUNCTION public.is_teacher_of_class(p_class uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.teacher_class_assignments a
    WHERE a.teacher_id = auth.uid() AND a.class_id = p_class
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_teacher_of_class(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_teacher_of_class(uuid) TO authenticated;