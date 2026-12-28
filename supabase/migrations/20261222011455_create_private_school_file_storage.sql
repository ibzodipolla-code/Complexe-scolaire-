/*
# Create private school file storage

1. Plain-English explanation
- Creates one private storage bucket for school documents and MP4 lessons.
- Exercise PDFs/images, teacher videos and student work are stored as private objects, not public URLs.
- The application creates short-lived links only after the signed-in user has passed the storage rules.
2. Storage
- Bucket `school-files`: private, maximum file size 50 MB.
- Accepted types: PDF, PNG, JPEG, WEBP, common Word documents, and MP4 video.
- Object paths are namespaced by feature and account id:
  - `exercises/<teacher-id>/<file-id>/<filename>`
  - `videos/<teacher-id>/<file-id>/<filename>`
  - `submissions/<student-id>/<file-id>/<filename>`
3. Security
- Anonymous users have no access to the bucket or its objects.
- Teachers can upload, read and delete their own exercise/video files.
- Students can upload, read and delete their own submission files.
- Students can read exercise files assigned to their class and videos assigned to their class or to all classes.
- Teachers and administrators can read school files needed for correction and management.
- No public bucket URL is created.
4. Important notes
- Existing database columns keep their names for compatibility, but now store private storage paths rather than web URLs.
- Existing records with old external URLs are not modified.
- Re-runnable: bucket insert uses ON CONFLICT and every policy is dropped before recreation.
*/

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'school-files',
  'school-files',
  false,
  52428800,
  ARRAY[
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'video/mp4'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "school_files_insert_teacher_materials" ON storage.objects;
CREATE POLICY "school_files_insert_teacher_materials"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'school-files'
  AND (
    (storage.foldername(name))[1] IN ('exercises', 'videos')
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND public.current_user_role() IN ('teacher', 'admin')
    OR
    (storage.foldername(name))[1] = 'submissions'
    AND (storage.foldername(name))[2] = auth.uid()::text
    AND public.current_user_role() = 'student'
  )
);

DROP POLICY IF EXISTS "school_files_read_authorized" ON storage.objects;
CREATE POLICY "school_files_read_authorized"
ON storage.objects FOR SELECT TO authenticated
USING (
  bucket_id = 'school-files'
  AND (
    (storage.foldername(name))[2] = auth.uid()::text
    OR public.current_user_role() IN ('teacher', 'admin')
    OR (
      (storage.foldername(name))[1] = 'exercises'
      AND EXISTS (
        SELECT 1 FROM public.exercises e
        WHERE e.id::text = (storage.foldername(name))[3]
        AND e.class_id = public.current_user_class_id()
      )
    )
    OR (
      (storage.foldername(name))[1] = 'videos'
      AND EXISTS (
        SELECT 1 FROM public.videos v
        WHERE v.id::text = (storage.foldername(name))[3]
        AND (v.class_id IS NULL OR v.class_id = public.current_user_class_id())
      )
    )
  )
);

DROP POLICY IF EXISTS "school_files_delete_owner" ON storage.objects;
CREATE POLICY "school_files_delete_owner"
ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id = 'school-files'
  AND (
    (storage.foldername(name))[2] = auth.uid()::text
    OR public.current_user_role() = 'admin'
  )
);

DROP POLICY IF EXISTS "school_files_update_owner" ON storage.objects;
CREATE POLICY "school_files_update_owner"
ON storage.objects FOR UPDATE TO authenticated
USING (
  bucket_id = 'school-files'
  AND (storage.foldername(name))[2] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'school-files'
  AND (storage.foldername(name))[2] = auth.uid()::text
);