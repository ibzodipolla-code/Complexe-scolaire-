/*
# Contenu public éditable : galerie et contact

- gallery_items : images de la galerie publique (titre, image_url, position, active).
- contact_channels : moyens de contact publics (kind, label, value, position).
- RLS : lecture pour tous (anon inclus, la vitrine est publique) ;
  écriture admin uniquement ; service_role complet.
*/

CREATE TABLE IF NOT EXISTS public.gallery_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL DEFAULT '',
  image_url text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.contact_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL DEFAULT 'autre' CHECK (kind IN ('telephone','email','adresse','horaires','autre')),
  label text NOT NULL,
  value text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_channels ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.gallery_items, public.contact_channels TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.gallery_items, public.contact_channels TO authenticated;
GRANT ALL ON public.gallery_items, public.contact_channels TO service_role;

DROP POLICY IF EXISTS "public_read_gallery" ON public.gallery_items;
CREATE POLICY "public_read_gallery" ON public.gallery_items FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "admin_write_gallery" ON public.gallery_items;
CREATE POLICY "admin_write_gallery" ON public.gallery_items FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');
CREATE POLICY "admin_update_gallery" ON public.gallery_items FOR UPDATE TO authenticated
USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');
CREATE POLICY "admin_delete_gallery" ON public.gallery_items FOR DELETE TO authenticated
USING (current_user_role() = 'admin');

DROP POLICY IF EXISTS "public_read_contacts" ON public.contact_channels;
CREATE POLICY "public_read_contacts" ON public.contact_channels FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "admin_write_contacts" ON public.contact_channels;
CREATE POLICY "admin_write_contacts" ON public.contact_channels FOR INSERT TO authenticated
WITH CHECK (current_user_role() = 'admin');
CREATE POLICY "admin_update_contacts" ON public.contact_channels FOR UPDATE TO authenticated
USING (current_user_role() = 'admin') WITH CHECK (current_user_role() = 'admin');
CREATE POLICY "admin_delete_contacts" ON public.contact_channels FOR DELETE TO authenticated
USING (current_user_role() = 'admin');