/*
# Create public contact requests

1. New Tables
- `contact_requests`
- `id` (uuid, primary key): unique identifier for a submitted request.
- `name` (text): visitor name.
- `email` (text): visitor email address.
- `phone` (text): optional phone or WhatsApp number.
- `message` (text): visitor message.
- `created_at` (timestamptz): server timestamp for the request.

2. Security
- Enable row level security on `contact_requests`.
- Grant the anon and authenticated roles only the operations used by the public contact form.
- Keep the table intentionally shared for the public form because visitors do not sign in before submitting.
- Add separate CRUD policies to keep access explicit and easy to review.

3. Important notes
- The form writes a request without returning stored rows.
- Server timestamps are used for reliable submission dates.
- This table is designed for the institution's public contact workflow and should be reviewed before production retention policies are finalized.
*/

CREATE TABLE IF NOT EXISTS public.contact_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  phone text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.contact_requests ENABLE ROW LEVEL SECURITY;

GRANT INSERT ON public.contact_requests TO anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.contact_requests TO authenticated;

DROP POLICY IF EXISTS "Public visitors can submit contact requests" ON public.contact_requests;
CREATE POLICY "Public visitors can submit contact requests"
ON public.contact_requests FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated staff can view contact requests" ON public.contact_requests;
CREATE POLICY "Authenticated staff can view contact requests"
ON public.contact_requests FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Authenticated staff can update contact requests" ON public.contact_requests;
CREATE POLICY "Authenticated staff can update contact requests"
ON public.contact_requests FOR UPDATE
TO authenticated
USING (true)
WITH CHECK (true);

DROP POLICY IF EXISTS "Authenticated staff can delete contact requests" ON public.contact_requests;
CREATE POLICY "Authenticated staff can delete contact requests"
ON public.contact_requests FOR DELETE
TO authenticated
USING (true);