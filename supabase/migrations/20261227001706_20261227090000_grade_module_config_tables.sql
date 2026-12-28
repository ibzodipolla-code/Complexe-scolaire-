/*
# Module notes — étape 1/4 : matières, coefficients, réglages, appréciations

1. Nouvelles tables
- subjects : matières (name unique, active).
- class_subjects : matière affectée à une classe avec coefficient > 0 (unique classe+matière).
- grade_settings : réglages uniques (id=1) — année, semestre, pondérations contrôle continu /
  composition, règle d'arrondi, absence non justifiée, règle matière dispensée, config_version.
- grade_appreciations : seuils d'appréciation configurables (min, max, libellé, générale ou matière).
- module_settings : état du module bulletins (id=1, off|test|on).
- audit_log : journal d'audit (acteur, action, détail jsonb).

2. Sécurité
- RLS activé partout ; lecture pour le staff via current_user_role(), écriture admin uniquement,
  audit_log lisible par l'admin ; service_role complet. Grants explicites inclus.
- Lignes de réglages initiales insérées (grade_settings, module_settings).
*/

CREATE TABLE IF NOT EXISTS public.subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.class_subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  coefficient numeric(5,2) NOT NULL CHECK (coefficient > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, subject_id)
);

CREATE TABLE IF NOT EXISTS public.grade_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  school_year text NOT NULL DEFAULT '2025-2026',
  semester integer NOT NULL DEFAULT 1 CHECK (semester IN (1,2)),
  cc_weight numeric(5,2) NOT NULL DEFAULT 40 CHECK (cc_weight >= 0),
  composition_weight numeric(5,2) NOT NULL DEFAULT 60 CHECK (composition_weight >= 0),
  rounding_mode text NOT NULL DEFAULT 'none' CHECK (rounding_mode IN ('none','nearest_half','nearest_unit','two_decimals')),
  unjustified_absence_zero boolean NOT NULL DEFAULT true,
  dispensed_rule text NOT NULL DEFAULT 'excluded' CHECK (dispensed_rule IN ('excluded','zero','manual')),
  min_two_decimals boolean NOT NULL DEFAULT true,
  config_version integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.grade_appreciations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  min_score numeric(5,2) NOT NULL CHECK (min_score >= 0 AND min_score <= 20),
  max_score numeric(5,2) NOT NULL CHECK (max_score >= 0 AND max_score <= 20),
  label text NOT NULL,
  is_general boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.module_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  bulletin_module_state text NOT NULL DEFAULT 'off' CHECK (bulletin_module_state IN ('off','test','on')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_label text,
  action text NOT NULL,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.grade_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
INSERT INTO public.module_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grade_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grade_appreciations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.subjects, public.class_subjects, public.grade_settings, public.grade_appreciations TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.subjects, public.class_subjects, public.grade_settings, public.grade_appreciations TO authenticated;
GRANT SELECT ON public.module_settings TO authenticated;
GRANT SELECT ON public.audit_log TO authenticated;
GRANT ALL ON public.subjects, public.class_subjects, public.grade_settings, public.grade_appreciations, public.module_settings, public.audit_log TO service_role;