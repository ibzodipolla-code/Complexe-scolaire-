import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');

const SAFE_ID_RE = /^[a-zA-Z0-9._-]+$/;

export async function ensureUploadsDir(): Promise<void> {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
}

export function sanitizeStorageName(name: string): string {
  const clean = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '-').slice(-80);
  return clean || 'fichier';
}

export function resolveUploadPath(storageKey: string): string {
  if (!storageKey || !SAFE_ID_RE.test(storageKey) || storageKey.includes('..')) {
    throw new Error('Chemin de fichier invalide.');
  }
  const resolved = path.resolve(UPLOADS_DIR, storageKey);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Chemin de fichier hors périmètre.');
  }
  return resolved;
}

export async function saveBinaryFile(
  buffer: Buffer,
  fileName: string,
  category: string,
): Promise<{ storageKey: string }> {
  await ensureUploadsDir();
  const safeCat = category.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'files';
  const safeName = sanitizeStorageName(fileName);
  const storageKey = `${safeCat}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}_${safeName}`;
  const target = resolveUploadPath(storageKey);
  await fs.writeFile(target, buffer);
  return { storageKey };
}

export async function readBinaryFile(storageKey: string): Promise<Buffer | null> {
  try {
    const target = resolveUploadPath(storageKey);
    return await fs.readFile(target);
  } catch {
    return null;
  }
}

export async function deleteBinaryFile(storageKey: string): Promise<void> {
  try {
    const target = resolveUploadPath(storageKey);
    await fs.unlink(target);
  } catch {
    /* ignore missing file */
  }
}
