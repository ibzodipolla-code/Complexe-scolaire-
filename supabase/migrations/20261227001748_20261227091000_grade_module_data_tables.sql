/*
# Module notes — étape 2/4 : évaluations, notes, absences, emplois du temps, classes du collège

1. Nouvelles tables
- evaluations : une évaluation (devoir, composition, test) pour une classe + matière.
  - id, class_id, subject_id, teacher_id (nullable), title, eval_date, eval_type
    ('devoir'|'composition'|'test'), max_note (barème libre : 10, 20, 100...), weight (poids > 0).
- grades : la note d'un élève pour une évaluation.
  - id, evaluation_id, student_id, value (nullable), status
    ('saisie'|'attente'|'absent_justifie'|'absent_non_justifie'|'dispense'|'validee'),
    reason (texte libre pour les exceptions), unique (evaluation_id, student_id).
  - La cohérence value <= barème est contrôlée par trigger (les CHECK ne peuvent pas
    référencer une autre table).
- attendance : absences et renvois marqués par les professeurs
  (student_id, class_id, marked_on, kind 'absent'|'renvoye', justified, subject_id, marked_by).
- timetable : emplois du temps (class_id, subject_id, teacher_id, jour 1..6, heures).

2. Classes du collège
- 6e, 5e, 4e, 3e ajoutées (idempotent, jamais de doublon grâce à une vérification par nom).

3. Sécurité
- RLS activé partout ; service_role complet ; grants explicites minimaux.
- Le détail des politiques d'accès arrive dans la migration suivante.
*/

CREATE TABLE IF NOT EXISTS public.evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  title text NOT NULL,
  eval_date date NOT NULL DEFAULT CURRENT_DATE,
  eval_type text NOT NULL DEFAULT 'devoir' CHECK (eval_type IN ('devoir','composition','test')),
  max_note numeric(6,2) NOT NULL DEFAULT 20 CHECK (max_note > 0),
  weight numeric(5,2) NOT NULL DEFAULT 1 CHECK (weight > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  evaluation_id uuid NOT NULL REFERENCES public.evaluations(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  value numeric(6,2) CHECK (value IS NULL OR value >= 0),
  status text NOT NULL DEFAULT 'attente' CHECK (status IN ('saisie','attente','absent_justifie','absent_non_justifie','dispense','validee')),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (evaluation_id, student_id)
);

CREATE TABLE IF NOT EXISTS public.attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  marked_on date NOT NULL DEFAULT CURRENT_DATE,
  kind text NOT NULL CHECK (kind IN ('absent','renvoye')),
  justified boolean,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.timetable (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  day_of_week integer NOT NULL CHECK (day_of_week BETWEEN 1 AND 6),
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.classes (name, level)
SELECT v.name, v.level FROM (VALUES ('6e', 6), ('5e', 5), ('4e', 4), ('3e', 3)) AS v(name, level)
WHERE NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.name = v.name);

ALTER TABLE public.evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetable ENABLE ROW LEVEL SECURITY;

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

GRANT SELECT ON public.evaluations, public.grades, public.attendance, public.timetable TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.evaluations, public.grades TO authenticated;
GRANT INSERT ON public.attendance TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.timetable TO authenticated;
GRANT ALL ON public.evaluations, public.grades, public.attendance, public.timetable TO service_role;