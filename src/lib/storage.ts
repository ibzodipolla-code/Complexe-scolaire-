import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp } from 'firebase/firestore';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, storage } from '@/lib/firebase';
import {
  compressBlobForStorage,
  decodeDataUrlBytes,
  decompressBytesGzip,
  encodeDataUrl,
} from '@/lib/compression';
import { compressChatImageToWebp } from '@/lib/imageWebp';
import { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName } from './urlSafety';

export { isSafeDataMediaUrl, isSafeHttpUrl, isSafeMediaUrl, sanitizeDownloadName };

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_FIRESTORE_DATA_URL_LENGTH = 790_000;
const AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/x-wav',
  'audio/aac',
  'audio/x-m4a',
  'audio/opus',
]);
const ALLOWED_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'image/bmp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ...AUDIO_TYPES,
]);

const MEDIA_PREFIX = 'media:';
const mediaCache = new Map<string, string>();
const MEDIA_CATEGORIES = new Set<SchoolFileCategory>([
  'exercises',
  'submissions',
  'courses',
  'practice_exercises',
  'evaluations',
  'gallery',
  'staff',
]);
const DOC_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

export type SchoolFileCategory =
  | 'exercises'
  | 'submissions'
  | 'courses'
  | 'practice_exercises'
  | 'evaluations'
  | 'gallery'
  | 'staff';

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '-').slice(-100);
}

export function inferMimeType(file: File | Blob, fileName?: string): string {
  if (file.type) {
    const base = file.type.split(';')[0]?.trim().toLowerCase();
    if (base) return base;
  }
  const lower = (fileName ?? (file instanceof File ? file.name : '')).toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.avif')) return 'image/avif';
  if (lower.endsWith('.bmp')) return 'image/bmp';
  if (lower.endsWith('.webm')) return 'audio/webm';
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.ogg')) return 'audio/ogg';
  if (lower.endsWith('.opus')) return 'audio/opus';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.aac')) return 'audio/aac';
  return '';
}

export async function uploadSchoolFile(
  file: File,
  category: SchoolFileCategory,
  ownerId: string,
): Promise<{ path: string | null; error: string | null }> {
  const mimeType = inferMimeType(file, file.name);
  if (!ALLOWED_TYPES.has(mimeType)) {
    return { path: null, error: 'Ce type de fichier n’est pas accepté.' };
  }
  if (file.size > MAX_FILE_SIZE) {
    return { path: null, error: 'Le fichier ne doit pas dépasser 50 Mo.' };
  }

  if (MEDIA_CATEGORIES.has(category) && mimeType.startsWith('image/')) {
    try {
      const compressed = await compressChatImageToWebp(file);
      const docRef = await addDoc(collection(db, 'school_media'), {
        data_url: compressed.dataUrl,
        mime_type: compressed.mimeType,
        file_name: safeFileName(file.name),
        category,
        owner_id: ownerId,
        encoding: 'identity',
        created_at: serverTimestamp(),
      });
      const mediaPath = `${MEDIA_PREFIX}${docRef.id}`;
      mediaCache.set(mediaPath, compressed.dataUrl);
      return { path: mediaPath, error: null };
    } catch {
      return { path: null, error: 'L’image n’a pas pu être enregistrée. Essayez une image plus légère.' };
    }
  }

  if (MEDIA_CATEGORIES.has(category) && DOC_TYPES.has(mimeType)) {
    let packed: Awaited<ReturnType<typeof compressBlobForStorage>> | null = null;
    try {
      packed = await compressBlobForStorage(file);
      const storedMime = packed.encoding === 'gzip' ? 'application/gzip' : mimeType;
      const storedDataUrl = encodeDataUrl(packed.storedBytes, storedMime);
      if (storedDataUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
        const docRef = await addDoc(collection(db, 'school_media'), {
          data_url: storedDataUrl,
          mime_type: mimeType,
          file_name: safeFileName(file.name),
          category,
          owner_id: ownerId,
          encoding: packed.encoding,
          created_at: serverTimestamp(),
        });
        const mediaPath = `${MEDIA_PREFIX}${docRef.id}`;
        const rawDataUrl =
          packed.encoding === 'gzip'
            ? encodeDataUrl(packed.rawBytes, mimeType)
            : storedDataUrl;
        mediaCache.set(mediaPath, rawDataUrl);
        return { path: mediaPath, error: null };
      }
    } catch {
      return { path: null, error: 'Le document n’a pas pu être enregistré.' };
    }

    const path = `${category}/${ownerId}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
    try {
      const fileRef = ref(storage, path);
      await uploadBytes(fileRef, packed.storedBytes, {
        contentType: mimeType,
        ...(packed.encoding === 'gzip' ? { contentEncoding: 'gzip' } : {}),
      });
      return { path, error: null };
    } catch {
      return {
        path: null,
        error: 'Le fichier dépasse la taille autorisée sans stockage cloud. Ajoutez un lien URL (Google Drive, etc.).',
      };
    }
  }

  if (MEDIA_CATEGORIES.has(category) && AUDIO_TYPES.has(mimeType)) {
    try {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      const dataUrl = encodeDataUrl(rawBytes, mimeType);
      if (dataUrl.length <= MAX_FIRESTORE_DATA_URL_LENGTH) {
        const docRef = await addDoc(collection(db, 'school_media'), {
          data_url: dataUrl,
          mime_type: mimeType,
          file_name: safeFileName(file.name),
          category,
          owner_id: ownerId,
          encoding: 'identity',
          created_at: serverTimestamp(),
        });
        const mediaPath = `${MEDIA_PREFIX}${docRef.id}`;
        mediaCache.set(mediaPath, dataUrl);
        return { path: mediaPath, error: null };
      }
    } catch {
      /* fall through to Firebase Storage fallback */
    }
  }

  const packed = await compressBlobForStorage(file);
  const path = `${category}/${ownerId}/${crypto.randomUUID()}/${safeFileName(file.name)}`;
  try {
    const fileRef = ref(storage, path);
    await uploadBytes(fileRef, packed.storedBytes, {
      contentType: mimeType,
      ...(packed.encoding === 'gzip' ? { contentEncoding: 'gzip' } : {}),
    });
    return { path, error: null };
  } catch {
    return {
      path: null,
      error: 'Le fichier n’a pas pu être envoyé (vérifiez Firebase Storage ou utilisez un lien URL).',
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
  const mimeType = inferMimeType(file, fileName);
  const normalizedFile =
    file instanceof File ? file : new File([file], fileName, { type: mimeType });
  if (ALLOWED_TYPES.has(mimeType)) {
    return uploadSchoolFile(normalizedFile, 'staff', ownerId);
  }
  return { path: null, error: 'Ce type de fichier n’est pas accepté.' };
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
      const data = snap.data();
      const dataUrl = data.data_url;
      const mimeType = typeof data.mime_type === 'string' ? data.mime_type : '';
      const encoding = data.encoding === 'gzip' ? 'gzip' : 'identity';
      if (typeof dataUrl !== 'string' || !dataUrl) return null;

      if (encoding === 'gzip' && dataUrl.startsWith('data:application/gzip;base64,')) {
        if (!DOC_TYPES.has(mimeType)) return null;
        const gzBytes = decodeDataUrlBytes(dataUrl);
        const restoredBytes = await decompressBytesGzip(gzBytes);
        const restoredUrl = encodeDataUrl(restoredBytes, mimeType);
        if (!isSafeMediaUrl(restoredUrl)) return null;
        mediaCache.set(path, restoredUrl);
        return restoredUrl;
      }

      if (!isSafeMediaUrl(dataUrl)) return null;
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

export async function isGalleryMediaRef(value: string): Promise<boolean> {
  return value.startsWith(MEDIA_PREFIX);
}

export function isMediaOrHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^media:[a-zA-Z0-9_-]+$/.test(trimmed)) return true;
  return isSafeHttpUrl(trimmed);
}
