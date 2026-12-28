import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '@/lib/firebase';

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

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-100);
}

export async function uploadSchoolFile(
  file: File,
  category: 'exercises' | 'videos' | 'submissions',
  ownerId: string,
): Promise<{ path: string | null; error: string | null }> {
  if (!ALLOWED_TYPES.has(file.type)) return { path: null, error: 'Ce type de fichier n’est pas accepté.' };
  if (file.size > MAX_FILE_SIZE) return { path: null, error: 'Le fichier ne doit pas dépasser 50 Mo.' };

  const path = `${category}/${ownerId}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
  try {
    const fileRef = ref(storage, path);
    await uploadBytes(fileRef, file, { contentType: file.type });
    return { path, error: null };
  } catch {
    return { path: null, error: 'Le fichier n’a pas pu être envoyé (vérifiez Firebase Storage ou utilisez un lien URL).' };
  }
}

export async function removeSchoolFile(path: string): Promise<void> {
  if (!path || path.startsWith('http://') || path.startsWith('https://')) return;
  try {
    await deleteObject(ref(storage, path));
  } catch {
    /* ignore missing object */
  }
}

export async function uploadStaffAttachment(
  file: File | Blob,
  ownerId: string,
  fileName: string,
): Promise<{ path: string | null; error: string | null }> {
  if (file instanceof File && file.size > MAX_FILE_SIZE) {
    return { path: null, error: 'Le fichier ne doit pas dépasser 50 Mo.' };
  }
  const path = `staff/${ownerId}/${crypto.randomUUID()}/${safeFileName(fileName)}`;
  try {
    const fileRef = ref(storage, path);
    await uploadBytes(fileRef, file, { contentType: file.type || 'application/octet-stream' });
    return { path, error: null };
  } catch {
    return { path: null, error: 'Le fichier n’a pas pu être envoyé.' };
  }
}

export async function createSchoolFileUrl(path: string): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  try {
    return await getDownloadURL(ref(storage, path));
  } catch {
    return null;
  }
}
