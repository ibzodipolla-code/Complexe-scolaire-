/*
# Notes 3a : table bulletins (workflow et version figée)

- bulletins : un bulletin par élève / année / semestre (unique).
- status : draft -> validated -> published.
- config_version : version des paramètres de calcul utilisée.
- frozen : copie jsonb figée à la publication.
- RLS : élève lit ses bulletins publiés ; staff lit tout ; écritures admin (migration suivante).
*/

CREATE TABLE IF NOT EXISTS public.bulletins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  school_year text NOT NULL,
  semester integer NOT NULL CHECK (semester IN (1,2)),
  config_version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','validated','published')),
  general_average numeric(6,3),
  class_average numeric(6,3),
  rank integer,
  class_size integer,
  observations text,
  frozen jsonb,
  published_at timestamptz,
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  validated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_id, school_year, semester)
);

ALTER TABLE public.bulletins ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.bulletins TO authenticated;
GRANT ALL ON public.bulletins TO service_role;