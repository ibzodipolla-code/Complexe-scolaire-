import crypto from 'node:crypto';

export const INITIAL_ADMIN_SALT = 'c7ddedcc138b3d0f2f2835557d9d6e52';
export const INITIAL_ADMIN_HASH = 'fb9e93d9be6b2a1a31f10b8a781284bf7feaefbc2594708579a4164daa0bbe89';
export const DEFAULT_STUDENT_PASSWORD = 'csse2026';

export function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function hashPassword(password: string, salt: string): string {
  const base = Buffer.from(`${salt}:${password}`, 'utf8');
  let digest = crypto.createHash('sha256').update(base).digest();
  for (let i = 0; i < 1500; i++) {
    digest = crypto.createHash('sha256').update(Buffer.concat([digest, base])).digest();
  }
  return digest.toString('hex');
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const actualHash = hashPassword(password, salt);
  const a = Buffer.from(actualHash, 'utf8');
  const b = Buffer.from(expectedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function normalizeIdentifier(identifiant: string): string {
  return identifiant.trim().toLowerCase().replace(/@csse-sada\.sn$/, '');
}

export function pickRandomCatalogAvatar(role: 'admin' | 'teacher' | 'student'): string {
  const slot = String((crypto.randomBytes(1)[0] % 16) + 1).padStart(2, '0');
  return `catalog:${role}:${slot}`;
}
