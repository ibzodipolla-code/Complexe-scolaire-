/*
# Surveillant role, student proposals and reinforcement authorization

1. Plain-English explanation
- Adds a new staff category "surveillant" (supervisor): like a teacher, but focused on managing students.
- Surveillants can PROPOSE new "école" students; the administrator must accept each proposal before the account is created.
- Teachers can no longer create students by themselves. An administrator may authorize a teacher
  to propose "renforcement" students; each proposal still requires administrator confirmation.
- New table `student_requests` stores the proposals with their status.

2. Modified tables
- `profiles`: role check now allows 'surveillant'; new column `can_add_reinforcement` (boolean, default false).
- Staff read policy extended to surveillants (they can read the students list).

3. New tables
- `student_requests`
  - `id` (uuid, primary key)
  - `proposed_by` (uuid, references profiles)
  - `full_name` (text)
  - `class_id` (uuid, references classes)
  - `track` (text: 'ecole' or 'renforcement')
  - `status` (text: 'pending' | 'approved' | 'rejected')
  - `created_at` (timestamptz)

4. Security
- RLS on student_requests: staff can insert their own proposals (surveillant: école only;
  teacher: only if authorized flag), read their own; admin reads all and deletes (approve/reject).
- Column privileges: regular accounts can no longer update profiles columns (the authorization flag
  is changed through a SECURITY DEFINER function `set_reinforcement_authorization`, admin-only).
- Grants scoped to authenticated roles that need them, plus service_role.

5. Important notes
- Re-runnable: IF EXISTS / DROP POLICY IF EXISTS used throughout.
*/

DO $$ BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role IN ('student','teacher','admin','surveillant'));
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'can_add_reinforcement'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN can_add_reinforcement boolean NOT NULL DEFAULT false;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.student_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposed_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  track text NOT NULL DEFAULT 'ecole' CHECK (track IN ('ecole','renforcement')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.student_requests ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON public.student_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.student_requests TO service_role;

DROP POLICY IF EXISTS "student_requests_read" ON public.student_requests;
CREATE POLICY "student_requests_read" ON public.student_requests FOR SELECT TO authenticated
USING (
  public.current_user_role() = 'admin'
  OR proposed_by = auth.uid()
);

DROP POLICY IF EXISTS "student_requests_staff_insert" ON public.student_requests;
CREATE POLICY "student_requests_staff_insert" ON public.student_requests FOR INSERT TO authenticated
WITH CHECK (
  proposed_by = auth.uid()
  AND (
    (
      public.current_user_role() = 'surveillant'
      AND track = 'ecole'
    )
    OR (
      public.current_user_role() = 'teacher'
      AND EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = auth.uid() AND p.can_add_reinforcement
      )
    )
  )
);

DROP POLICY IF EXISTS "student_requests_admin_delete" ON public.student_requests;
CREATE POLICY "student_requests_admin_delete" ON public.student_requests FOR DELETE TO authenticated
USING (public.current_user_role() = 'admin');

-- Admin-only toggle for the teacher authorization flag
CREATE OR REPLACE FUNCTION public.set_reinforcement_authorization(p_teacher uuid, p_allowed boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_teacher AND role = 'teacher'
  ) THEN
    RAISE EXCEPTION 'Invalid teacher';
  END IF;
  UPDATE public.profiles SET can_add_reinforcement = p_allowed WHERE id = p_teacher;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_reinforcement_authorization(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_reinforcement_authorization(uuid, boolean) TO authenticated;

-- Regular accounts can no longer write profile columns directly
REVOKE UPDATE ON public.profiles FROM authenticated;
GRANT UPDATE (full_name) ON public.profiles TO authenticated;

-- Surveillants are staff: they can read the student list like teachers
DROP POLICY IF EXISTS "profiles_staff_read_all" ON public.profiles;
CREATE POLICY "profiles_staff_read_all" ON public.profiles FOR SELECT TO authenticated
USING (public.current_user_role() IN ('teacher', 'admin', 'surveillant'));
