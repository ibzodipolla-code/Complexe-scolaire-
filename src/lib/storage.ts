import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import { blobToDataUrl, compressChatImageToWebp } from '@/lib/imageWebp';
import { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName } from './urlSafety';

export { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName };

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_FIRESTORE_DOC_BYTES = 550 * 1024;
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
const DOC_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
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
      const docRef = await addDoc(collection(db, 'school_media'), {
        data_url: compressed.dataUrl,
        mime_type: compressed.mimeType,
        file_name: safeFileName(file.name),
        category,
        owner_id: ownerId,
        created_at: serverTimestamp(),
      });
      const mediaPath = `${MEDIA_PREFIX}${docRef.id}`;
      mediaCache.set(mediaPath, compressed.dataUrl);
      return { path: mediaPath, error: null };
    } catch {
      return { path: null, error: 'L’image n’a pas pu être enregistrée. Essayez une image plus légère.' };
    }
  }

  if (MEDIA_CATEGORIES.has(category) && DOC_TYPES.has(file.type) && file.size <= MAX_FIRESTORE_DOC_BYTES) {
    try {
      const dataUrl = await blobToDataUrl(file);
      if (dataUrl.length <= 790_000) {
        const docRef = await addDoc(collection(db, 'school_media'), {
          data_url: dataUrl,
          mime_type: file.type,
          file_name: safeFileName(file.name),
          category,
          owner_id: ownerId,
          created_at: serverTimestamp(),
        });
        const mediaPath = `${MEDIA_PREFIX}${docRef.id}`;
        mediaCache.set(mediaPath, dataUrl);
        return { path: mediaPath, error: null };
      }
    } catch {
      return { path: null, error: 'Le document n’a pas pu être enregistré.' };
    }
  }

  const path = `${category}/${ownerId}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
  try {
    const fileRef = ref(storage, path);
    await uploadBytes(fileRef, file, { contentType: file.type });
    return { path, error: null };
  } catch {
    return {
      path: null,
      error: DOC_TYPES.has(file.type)
        ? 'Stockage cloud indisponible pour un fichier supérieur à 550 Ko. Ajoutez un lien URL (Google Drive, etc.) ou compressez le PDF.'
        : 'Le fichier n’a pas pu être envoyé (vérifiez Firebase Storage ou utilisez un lien URL).',
    };
  }
}

export async function removeSchoolFile(path: string): Promise<void> {
  if (!path || path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) return;
  if (path.startsWith(MEDIA_PREFIX)) {
    mediaCache.delete(path);
    try {
      await deleteDoc(doc(db, 'school_media', path.slice(MEDIA_PREFIX.length)));
    } catch {
      /* ignore missing object */
    }
    return;
  }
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
    return { path: null, error: 'Le fichier dépasse 50 Mo.' };
  }
  const path = `staff/${ownerId}/${crypto.randomUUID()}/${safeFileName(fileName)}`;
  try {
    const fileRef = ref(storage, path);
    const uploadPromise = uploadBytes(fileRef, file, { contentType: file.type || 'application/octet-stream' });
    const timeoutPromise = new Promise<never>((_, reject) =>
      window.setTimeout(() => reject(new Error('storage-timeout')), 8000),
    );
    await Promise.race([uploadPromise, timeoutPromise]);
    return { path, error: null };
  } catch {
    return { path: null, error: 'Stockage cloud indisponible.' };
  }
}


export async function createSchoolFileUrl(path: string): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return isSafeMediaUrl(path) ? path : null;
  }
  if (path.startsWith(MEDIA_PREFIX)) {
    const cached = mediaCache.get(path);
    if (cached) return isSafeMediaUrl(cached) ? cached : null;
    try {
      const snap = await getDoc(doc(db, 'school_media', path.slice(MEDIA_PREFIX.length)));
      if (!snap.exists()) return null;
      const dataUrl = snap.data().data_url;
      if (typeof dataUrl !== 'string' || !dataUrl || !isSafeMediaUrl(dataUrl)) return null;
      mediaCache.set(path, dataUrl);
      return dataUrl;
    } catch {
      return null;
    }
  }
  try {
    const downloadUrl = await getDownloadURL(ref(storage, path));
    return isSafeMediaUrl(downloadUrl) ? downloadUrl : null;
  } catch {
    return null;
  }
}
