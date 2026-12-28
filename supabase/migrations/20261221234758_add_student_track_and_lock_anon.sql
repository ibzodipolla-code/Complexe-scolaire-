/*
# Add track (École / Renforcement) to student profiles

1. Plain-English explanation
- When the administration creates a student account, it first chooses the track: "École" (regular school path) or "Renforcement" (support classes).
- The track is stored next to the class so lists and dashboards can show it.
2. Modified tables
- `profiles`: new nullable column `track` (text, 'ecole' or 'renforcement', null for teachers/admins and existing rows).
3. Security
- No policy change. Existing table-level grants already cover the new column; anonymous users keep no special access.
- Hardening: revokes every privilege the anonymous role had on the private business tables (profiles, exercises, submissions, videos, announcements, user_settings, app_settings). Signed-in users keep full access through their policies, and the public site only needs anonymous INSERT on contact_requests and SELECT on classes, which are re-granted explicitly.
4. Notes
- ADD COLUMN is non-destructive; existing rows keep NULL track.
- Re-runnable: IF NOT EXISTS via DO block; REVOKE/GRANT are idempotent.
*/

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'track'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN track text CHECK (track IN ('ecole', 'renforcement'));
  END IF;
END $$;

REVOKE ALL ON public.profiles FROM anon;
REVOKE ALL ON public.exercises FROM anon;
REVOKE ALL ON public.submissions FROM anon;
REVOKE ALL ON public.videos FROM anon;
REVOKE ALL ON public.announcements FROM anon;
REVOKE ALL ON public.user_settings FROM anon;
REVOKE ALL ON public.app_settings FROM anon;

GRANT INSERT ON public.contact_requests TO anon;
GRANT SELECT ON public.classes TO anon;