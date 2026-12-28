/*
# Notes 4b : calcul, validation et publication des bulletins (fonctions admin)

- compute_class_bulletins(uuid, text, integer) : admin. Calcule chaque bulletin de la classe,
  moyenne de classe, rangs avec ex æquo (RANK), effectif. Statut draft sauf si déjà publié.
- validate_bulletin(uuid) : admin ; refuse si incomplet ; draft -> validated.
- publish_bulletin(uuid) : admin ; validated -> published ; fige le contenu (frozen).
- audit_bulletin_change() : trigger audit_log sur bulletins.
*/

CREATE OR REPLACE FUNCTION public.compute_class_bulletins(
  p_class uuid, p_school_year text, p_semester integer
) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_count integer := 0;
  v_student record;
  v_result jsonb;
  v_size integer;
BEGIN
  IF current_user_role() <> 'admin' THEN
    RAISE EXCEPTION 'Seule l administration peut lancer le calcul.';
  END IF;
  FOR v_student IN SELECT id, class_id FROM public.profiles WHERE role = 'student' AND class_id = p_class
  LOOP
    v_result := public.compute_student_bulletin(v_student.id, p_school_year, p_semester);
    INSERT INTO public.bulletins (student_id, class_id, school_year, semester, config_version, status, general_average)
    VALUES (v_student.id, p_class, p_school_year, p_semester,
      (v_result->>'config_version')::integer, 'draft', (v_result->>'general_average')::numeric)
    ON CONFLICT (student_id, school_year, semester) DO UPDATE
      SET class_id = EXCLUDED.class_id,
          config_version = EXCLUDED.config_version,
          general_average = EXCLUDED.general_average,
          status = CASE WHEN bulletins.status = 'published' THEN 'published' ELSE 'draft' END;
    v_count := v_count + 1;
  END LOOP;

  SELECT COUNT(*) INTO v_size FROM public.bulletins
  WHERE class_id = p_class AND school_year = p_school_year AND semester = p_semester;

  UPDATE public.bulletins b
  SET rank = ranked.r, class_average = stats.avg, class_size = v_size
  FROM (
    SELECT id, RANK() OVER (ORDER BY general_average DESC) AS r
    FROM public.bulletins
    WHERE class_id = p_class AND school_year = p_school_year AND semester = p_semester
  ) ranked,
  (
    SELECT AVG(general_average) AS avg FROM public.bulletins
    WHERE class_id = p_class AND school_year = p_school_year AND semester = p_semester
  ) stats
  WHERE b.id = ranked.id;

  RETURN v_count;
END $$;

CREATE OR REPLACE FUNCTION public.validate_bulletin(p_bulletin uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_student uuid; v_year text; v_sem integer; v_result jsonb;
BEGIN
  IF current_user_role() <> 'admin' THEN
    RAISE EXCEPTION 'Seule l administration peut valider.';
  END IF;
  SELECT student_id, school_year, semester INTO v_student, v_year, v_sem
  FROM public.bulletins WHERE id = p_bulletin;
  v_result := public.compute_student_bulletin(v_student, v_year, v_sem);
  IF (v_result->>'incomplete')::boolean THEN
    RAISE EXCEPTION 'Bulletin incomplet : des notes manquent.';
  END IF;
  UPDATE public.bulletins SET status = 'validated', validated_by = auth.uid()
  WHERE id = p_bulletin AND status = 'draft';
END $$;

CREATE OR REPLACE FUNCTION public.publish_bulletin(p_bulletin uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_student uuid; v_year text; v_sem integer; v_result jsonb;
BEGIN
  IF current_user_role() <> 'admin' THEN
    RAISE EXCEPTION 'Seule l administration peut publier.';
  END IF;
  SELECT student_id, school_year, semester INTO v_student, v_year, v_sem
  FROM public.bulletins WHERE id = p_bulletin AND status = 'validated';
  IF NOT FOUND THEN RAISE EXCEPTION 'Le bulletin doit être validé avant publication.'; END IF;
  v_result := public.compute_student_bulletin(v_student, v_year, v_sem);
  UPDATE public.bulletins
  SET status = 'published', published_at = now(), published_by = auth.uid(), frozen = v_result
  WHERE id = p_bulletin;
END $$;

CREATE OR REPLACE FUNCTION public.audit_bulletin_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.audit_log (actor, action, detail)
    VALUES (auth.uid(), 'bulletin_create',
      jsonb_build_object('bulletin_id', NEW.id, 'status', NEW.status));
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.audit_log (actor, action, detail)
    VALUES (auth.uid(), 'bulletin_status_' || NEW.status,
      jsonb_build_object('bulletin_id', NEW.id, 'status', NEW.status));
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS bulletins_audit ON public.bulletins;
CREATE TRIGGER bulletins_audit
AFTER INSERT OR UPDATE ON public.bulletins
FOR EACH ROW EXECUTE FUNCTION public.audit_bulletin_change();

REVOKE EXECUTE ON FUNCTION public.compute_class_bulletins(uuid, text, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.validate_bulletin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.publish_bulletin(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compute_class_bulletins(uuid, text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.validate_bulletin(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.publish_bulletin(uuid) TO authenticated;