/*
# Notes 3c : corrections de bulletins et corbeille générique

- bulletin_corrections : motif, auteur, horodatage pour toute correction d'un bulletin publié.
- trash : corbeille générique (table source, id de ligne, contenu jsonb, auteur, date).
- restore_trash(uuid) : SECURITY DEFINER, admin uniquement ; réinsère la ligne si absente,
  liste blanche de tables, puis retire l'entrée de la corbeille.
*/

CREATE TABLE IF NOT EXISTS public.bulletin_corrections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bulletin_id uuid NOT NULL REFERENCES public.bulletins(id) ON DELETE CASCADE,
  reason text NOT NULL,
  corrected_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.trash (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name text NOT NULL,
  row_id text NOT NULL,
  payload jsonb NOT NULL,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  deleted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (table_name, row_id)
);

ALTER TABLE public.bulletin_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trash ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.bulletin_corrections TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.trash TO authenticated;
GRANT ALL ON public.bulletin_corrections, public.trash TO service_role;

DROP POLICY IF EXISTS "corrections_staff_read" ON public.bulletin_corrections;
CREATE POLICY "corrections_staff_read" ON public.bulletin_corrections FOR SELECT TO authenticated
USING (current_user_role() IN ('admin','teacher','surveillant'));

DROP POLICY IF EXISTS "corrections_admin_insert" ON public.bulletin_corrections;
CREATE POLICY "corrections_admin_insert" ON public.bulletin_corrections FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "trash_admin_read" ON public.trash;
CREATE POLICY "trash_admin_read" ON public.trash FOR SELECT TO authenticated
USING (current_user_role() = 'admin');

DROP POLICY IF EXISTS "trash_admin_insert" ON public.trash;
CREATE POLICY "trash_admin_insert" ON public.trash FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');

DROP POLICY IF EXISTS "trash_admin_delete" ON public.trash;
CREATE POLICY "trash_admin_delete" ON public.trash FOR DELETE TO authenticated
USING (current_user_role() = 'admin');

CREATE OR REPLACE FUNCTION public.restore_trash(p_trash_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_table text;
  v_row text;
  v_payload jsonb;
BEGIN
  SELECT table_name, row_id, payload INTO v_table, v_row, v_payload FROM public.trash WHERE id = p_trash_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF current_user_role() <> 'admin' THEN
    RAISE EXCEPTION 'Seule l administration peut restaurer.';
  END IF;
  IF v_table NOT IN ('subjects','class_subjects','announcements','grade_appreciations','evaluations') THEN
    RAISE EXCEPTION 'Table non restaurable : %', v_table;
  END IF;
  EXECUTE format(
    'INSERT INTO public.%I SELECT * FROM jsonb_populate_record(null::public.%I, $1) ON CONFLICT DO NOTHING',
    v_table, v_table
  ) USING v_payload;
  DELETE FROM public.trash WHERE id = p_trash_id;
  RETURN true;
END $$;

REVOKE EXECUTE ON FUNCTION public.restore_trash(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_trash(uuid) TO authenticated;