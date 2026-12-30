import { apiFetch, apiFetchBlob, getAuthToken } from '@/lib/api';
import { blobToDataUrl, compressChatImageToWebp } from '@/lib/imageWebp';
import { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName } from './urlSafety';

export { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName };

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

async function uploadBinaryToServer(
  body: Blob | ArrayBuffer,
  mimeType: string,
  fileName: string,
  category: string,
): Promise<{ path: string | null; error: string | null }> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  headers.set('Content-Type', mimeType || 'application/octet-stream');
  headers.set('X-File-Name', encodeURIComponent(safeFileName(fileName)));
  headers.set('X-Category', category);

  const response = await fetch('/api/files/upload', {
    method: 'POST',
    headers,
    body,
  });
  if (!response.ok) {
    let errMsg = 'Le fichier n’a pas pu être envoyé.';
    try {
      const parsed = (await response.json()) as { error?: string };
      if (parsed.error) errMsg = parsed.error;
    } catch {
      /* ignore parse error */
    }
    return { path: null, error: errMsg };
  }
  const data = (await response.json()) as { path: string };
  return { path: data.path, error: null };
}

export async function uploadSchoolFile(
  file: File,
  category: SchoolFileCategory,
  ownerId: string,
): Promise<{ path: string | null; error: string | null }> {
  void ownerId;
  if (!ALLOWED_TYPES.has(file.type)) return { path: null, error: 'Ce type de fichier n’est pas accepté.' };
  if (file.size > MAX_FILE_SIZE) return { path: null, error: 'Le fichier ne doit pas dépasser 50 Mo.' };

  if (MEDIA_CATEGORIES.has(category) && file.type.startsWith('image/')) {
    try {
      const compressed = await compressChatImageToWebp(file);
      const res = await apiFetch<{ path: string }>('/api/files/upload-media', {
        method: 'POST',
        body: JSON.stringify({
          data_url: compressed.dataUrl,
          mime_type: compressed.mimeType,
          file_name: safeFileName(file.name),
          category,
        }),
      });
      mediaCache.set(res.path, compressed.dataUrl);
      return { path: res.path, error: null };
    } catch {
      return { path: null, error: 'L’image n’a pas pu être enregistrée. Essayez une image plus légère.' };
    }
  }

  try {
    return await uploadBinaryToServer(file, file.type, file.name, category);
  } catch {
    return { path: null, error: 'Le fichier n’a pas pu être envoyé.' };
  }
}

export async function removeSchoolFile(path: string): Promise<void> {
  if (!path || path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return;
  const id = path.startsWith(MEDIA_PREFIX) ? path.slice(MEDIA_PREFIX.length) : path;
  mediaCache.delete(path);
  try {
    await apiFetch(`/api/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    /* ignore missing object */
  }
}

export async function uploadStaffAttachment(
  file: File | Blob,
  ownerId: string,
  fileName: string,
): Promise<{ path: string | null; error: string | null }> {
  void ownerId;
  if (file instanceof File && file.size > MAX_FILE_SIZE) {
    return { path: null, error: 'Le fichier dépasse 50 Mo.' };
  }
  try {
    return await uploadBinaryToServer(file, file.type || 'application/octet-stream', fileName, 'staff');
  } catch {
    return { path: null, error: 'Stockage indisponible.' };
  }
}

export async function createSchoolFileUrl(path: string): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return isSafeMediaUrl(path) ? path : null;
  }
  const cached = mediaCache.get(path);
  if (cached) return isSafeMediaUrl(cached) ? cached : null;

  const id = path.startsWith(MEDIA_PREFIX) ? path.slice(MEDIA_PREFIX.length) : path;
  try {
    const result = await apiFetchBlob(`/api/files/${encodeURIComponent(id)}`);
    if (!result) return null;
    if (result.blob.size <= 1_500_000) {
      const dataUrl = await blobToDataUrl(result.blob);
      if (isSafeMediaUrl(dataUrl)) {
        mediaCache.set(path, dataUrl);
        return dataUrl;
      }
    }
    const objectUrl = URL.createObjectURL(result.blob);
    mediaCache.set(path, objectUrl);
    return isSafeMediaUrl(objectUrl) ? objectUrl : null;
  } catch {
    return null;
  }
}
