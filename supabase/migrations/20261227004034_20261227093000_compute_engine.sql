/*
# Notes 4a : moteur de calcul des moyennes

- evaluations gagne une colonne semester (1 ou 2, défaut 1) pour cibler le semestre.
- grade_settings gagne appreciation_fallback (texte) non nécessaire ici — non ajouté.
- compute_student_bulletin(uuid, text, integer) : SECURITY DEFINER, staff uniquement.
  Calcule par matière : moyenne du contrôle continu (pondérée par le poids de chaque devoir),
  note de composition, moyenne de matière selon les pondérations configurées (normalisées),
  normalisation de chaque note sur 20 selon le barème (10, 20, 100...).
  Règles appliquées : absence non justifiée = 0 si unjustified_absence_zero, sinon exclue ;
  absence justifiée = exclue du calcul (décision à venir) ; dispensé selon dispensed_rule.
  Arithmétique numeric, aucun arrondi intermédiaire ; arrondi final selon rounding_mode.
  Retourne jsonb : lignes par matière (moyennes, coefficient, complet ou non), moyenne générale,
  total coefficients, indicateurs d'incomplétude. N'écrit rien.
*/

ALTER TABLE public.evaluations ADD COLUMN IF NOT EXISTS semester integer NOT NULL DEFAULT 1 CHECK (semester IN (1,2));

CREATE OR REPLACE FUNCTION public.round_final(p_value numeric) RETURNS numeric
LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT CASE (SELECT rounding_mode FROM public.grade_settings WHERE id = 1)
    WHEN 'nearest_half' THEN round(p_value * 2) / 2
    WHEN 'nearest_unit' THEN round(p_value)
    WHEN 'two_decimals' THEN round(p_value, 2)
    ELSE p_value
  END;
$$;

CREATE OR REPLACE FUNCTION public.compute_student_bulletin(
  p_student uuid, p_school_year text, p_semester integer
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_class uuid;
  v_cfg record;
  v_cc_w numeric;
  v_comp_w numeric;
  v_row record;
  v_out jsonb := '[]'::jsonb;
  v_sum numeric := 0;
  v_coef_sum numeric := 0;
  v_incomplete boolean := false;
  v_subj_avg numeric;
  v_cc numeric;
  v_comp numeric;
  v_status text;
BEGIN
  IF current_user_role() NOT IN ('admin','teacher','surveillant') THEN
    RAISE EXCEPTION 'Accès refusé.';
  END IF;
  SELECT class_id INTO v_class FROM public.profiles WHERE id = p_student AND role = 'student';
  IF v_class IS NULL THEN RAISE EXCEPTION 'Élève introuvable.'; END IF;
  SELECT * INTO v_cfg FROM public.grade_settings WHERE id = 1;
  v_cc_w := v_cfg.cc_weight; v_comp_w := v_cfg.composition_weight;

  FOR v_row IN
    SELECT cs.coefficient, s.name, s.id AS subject_id
    FROM public.class_subjects cs
    JOIN public.subjects s ON s.id = cs.subject_id AND s.active
    WHERE cs.class_id = v_class
  LOOP
    SELECT
      CASE WHEN SUM(CASE WHEN g.value IS NOT NULL OR g.status = 'absent_non_justifie' THEN e.weight ELSE 0 END) > 0
        THEN COALESCE(SUM(
          CASE g.status
            WHEN 'absent_non_justifie' THEN CASE WHEN v_cfg.unjustified_absence_zero THEN 0 * e.weight ELSE NULL END
            WHEN 'dispense' THEN CASE WHEN v_cfg.dispensed_rule = 'zero' THEN 0 * e.weight ELSE NULL END
            ELSE (g.value / e.max_note * 20) * e.weight
          END)
        ) / SUM(CASE WHEN g.value IS NOT NULL OR g.status = 'absent_non_justifie' THEN e.weight ELSE 0 END) END
    INTO v_cc
    FROM public.grades g
    JOIN public.evaluations e ON e.id = g.evaluation_id
    WHERE e.class_id = v_class AND e.subject_id = v_row.subject_id
      AND e.semester = p_semester AND e.eval_type <> 'composition';

    SELECT
      CASE WHEN COUNT(*) > 0 THEN AVG(g.value / e.max_note * 20) END
    INTO v_comp
    FROM public.grades g
    JOIN public.evaluations e ON e.id = g.evaluation_id
    WHERE e.class_id = v_class AND e.subject_id = v_row.subject_id
      AND e.semester = p_semester AND e.eval_type = 'composition'
      AND g.status IN ('saisie','validee');

    IF v_cc IS NULL AND v_comp IS NULL THEN
      v_status := 'incomplete';
    ELSIF v_cc IS NULL OR v_comp IS NULL THEN
      v_subj_avg := COALESCE(v_cc, v_comp);
      v_status := 'partial';
    ELSE
      IF v_cc_w + v_comp_w = 0 THEN
        v_subj_avg := (v_cc + v_comp) / 2;
      ELSE
        v_subj_avg := (v_cc * v_cc_w + v_comp * v_comp_w) / (v_cc_w + v_comp_w);
      END IF;
      v_status := 'complete';
    END IF;

    IF v_status <> 'complete' THEN
      v_incomplete := true;
    ELSE
      v_sum := v_sum + v_subj_avg * v_row.coefficient;
      v_coef_sum := v_coef_sum + v_row.coefficient;
    END IF;

    v_out := v_out || jsonb_build_object(
      'subject_id', v_row.subject_id, 'subject', v_row.name,
      'coefficient', v_row.coefficient, 'cc_average', v_cc,
      'composition_average', v_comp, 'subject_average',
      CASE WHEN v_subj_avg IS NULL THEN NULL ELSE public.round_final(v_subj_avg) END,
      'weighted', CASE WHEN v_subj_avg IS NULL THEN NULL ELSE public.round_final(v_subj_avg) * v_row.coefficient END,
      'status', v_status
    );
  END LOOP;

  RETURN jsonb_build_object(
    'school_year', p_school_year, 'semester', p_semester,
    'config_version', v_cfg.config_version,
    'subjects', v_out,
    'general_average', CASE WHEN v_coef_sum > 0 THEN public.round_final(v_sum / v_coef_sum) ELSE NULL END,
    'coefficient_total', v_coef_sum,
    'weighted_total', v_sum,
    'incomplete', v_incomplete
  );
END $$;

REVOKE EXECUTE ON FUNCTION public.compute_student_bulletin(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.compute_student_bulletin(uuid, text, integer) TO authenticated;