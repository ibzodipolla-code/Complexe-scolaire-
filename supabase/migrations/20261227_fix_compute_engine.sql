/*
# CORRECTIF CRITIQUE — moteur de calcul : filtre élève manquant

## Problème constaté
La fonction `compute_student_bulletin(p_student, p_school_year, p_semester)`
agrège les notes SANS filtrer sur l'élève : `WHERE e.class_id = v_class AND
e.subject_id = v_row.subject_id AND ...` — il manque `AND g.student_id = p_student`.
Conséquence : chaque bulletin d'une classe reçoit la moyenne de la CLASSE,
pas celle de l'élève (tous les élèves de la classe obtiennent exactement la
même moyenne et le même rang ex æquo).

## Ce que fait ce correctif
1. Remplace `compute_student_bulletin` par la version corrigée :
   filtrage par élève sur la moyenne du contrôle continu ET sur la note de
   composition. Le reste du moteur (pondérations, normalisation /20, arrondi
   final uniquement, statuts incomplet/partiel/complet, zéro d'absence non
   justifiée, dispensé) est conservé à l'identique.
2. `compute_class_bulletins`, `validate_bulletin`, `publish_bulletin` restent
   inchangés : ils appellent la fonction corrigée et deviennent justes
   automatiquement.

## Application
Exécuter une seule fois dans l'éditeur SQL du projet Supabase. Aucune donnée
n'est modifiée ; relancer ensuite « Lancer le calcul des bulletins » pour
recalculer les brouillons existants (les bulletins déjà PUBLIÉS restent figés).

## Vérification recommandée après application
Deux élèves d'une même classe avec des notes différentes doivent obtenir des
moyennes différentes ; les rangs ne doivent être ex æquo que si les moyennes
sont réellement égales.
*/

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
    -- CORRECTIF : filtrage par élève (g.student_id = p_student) ajouté.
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
      AND e.semester = p_semester AND e.eval_type <> 'composition'
      AND g.student_id = p_student;

    -- CORRECTIF : filtrage par élève ici aussi.
    SELECT
      CASE WHEN COUNT(*) > 0 THEN AVG(g.value / e.max_note * 20) END
    INTO v_comp
    FROM public.grades g
    JOIN public.evaluations e ON e.id = g.evaluation_id
    WHERE e.class_id = v_class AND e.subject_id = v_row.subject_id
      AND e.semester = p_semester AND e.eval_type = 'composition'
      AND g.status IN ('saisie','validee')
      AND g.student_id = p_student;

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
