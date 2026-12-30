import { compressChatImageToWebp } from '@/lib/imageWebp';
import { supabase } from '@/lib/supabase';
import { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName } from './urlSafety';

export { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName };

const BUCKET = 'school-files';
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'video/mp4',
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
]);

const MEDIA_PREFIX = 'media:';
const mediaCache = new Map<string, string>();
const MEDIA_CATEGORIES = new Set<SchoolFileCategory>([
  'exercises',
  'submissions',
  'courses',
  'practice_exercises',
  'evaluations',
]);

export type SchoolFileCategory =
  | 'exercises'
  | 'videos'
  | 'submissions'
  | 'courses'
  | 'practice_exercises'
  | 'evaluations';

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-100);
}

export async function uploadSchoolFile(
  file: File,
  category: SchoolFileCategory,
  ownerId: string,
): Promise<{ path: string | null; error: string | null }> {
  if (!ALLOWED_TYPES.has(file.type)) return { path: null, error: 'Ce type de fichier n’est pas accepté.' };
  if (file.size > MAX_FILE_SIZE) return { path: null, error: 'Le fichier ne doit pas dépasser 50 Mo.' };

  if (MEDIA_CATEGORIES.has(category) && file.type.startsWith('image/')) {
    try {
      const compressed = await compressChatImageToWebp(file);
      const id = crypto.randomUUID();
      const { error } = await supabase.from('school_media').insert({
        id,
        data_url: compressed.dataUrl,
        mime_type: compressed.mimeType,
        file_name: safeFileName(file.name),
        category,
        owner_id: ownerId,
      });
      if (error) return { path: null, error: 'L’image n’a pas pu être enregistrée.' };
      const path = `${MEDIA_PREFIX}${id}`;
      mediaCache.set(path, compressed.dataUrl);
      return { path, error: null };
    } catch {
      return { path: null, error: 'L’image n’a pas pu être enregistrée. Essayez une image plus légère.' };
    }
  }

  const key = `${category}/${ownerId}/${Date.now()}-${safeFileName(file.name)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(key, file, {
    contentType: file.type,
    upsert: false,
  });
  if (error) {
    return { path: null, error: 'Le fichier n’a pas pu être envoyé sur Supabase Storage.' };
  }
  return { path: key, error: null };
}

export async function removeSchoolFile(path: string): Promise<void> {
  if (!path || path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return;
  if (path.startsWith(MEDIA_PREFIX)) {
    const id = path.slice(MEDIA_PREFIX.length);
    mediaCache.delete(path);
    await supabase.from('school_media').delete().eq('id', id);
    return;
  }
  await supabase.storage.from(BUCKET).remove([path]);
}

export async function uploadStaffAttachment(
  file: File | Blob,
  ownerId: string,
  fileName: string,
): Promise<{ path: string | null; error: string | null }> {
  if (file instanceof File && file.size > MAX_FILE_SIZE) {
    return { path: null, error: 'Le fichier dépasse 50 Mo.' };
  }
  const key = `staff/${ownerId}/${Date.now()}-${safeFileName(fileName)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(key, file, {
    contentType: file.type || 'application/octet-stream',
    upsert: false,
  });
  if (error) return { path: null, error: 'Stockage indisponible.' };
  return { path: key, error: null };
}

export async function createSchoolFileUrl(path: string): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return isSafeMediaUrl(path) ? path : null;
  }
  if (path.startsWith(MEDIA_PREFIX)) {
    const cached = mediaCache.get(path);
    if (cached) return isSafeMediaUrl(cached) ? cached : null;
    const id = path.slice(MEDIA_PREFIX.length);
    const { data, error } = await supabase.from('school_media').select('data_url').eq('id', id).maybeSingle();
    if (error || !data?.data_url) return null;
    const url = String(data.data_url);
    if (!isSafeMediaUrl(url)) return null;
    mediaCache.set(path, url);
    return url;
  }

  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return isSafeMediaUrl(data.signedUrl) ? data.signedUrl : null;
}
