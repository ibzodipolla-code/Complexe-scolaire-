import type { Profile, Role } from '@/types';

export type CatalogRole = 'admin' | 'teacher' | 'student';

export const LOGO_SLOTS = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
  '13',
  '14',
  '15',
  '16',
] as const;

export type LogoSlot = (typeof LOGO_SLOTS)[number];

export function normalizeCatalogRole(role: Role): CatalogRole {
  if (role === 'admin') return 'admin';
  if (role === 'teacher') return 'teacher';
  return 'student';
}

const CATALOG_IDS: Record<CatalogRole, readonly string[]> = {
  admin: LOGO_SLOTS.map((slot) => `catalog:admin:${slot}`),
  teacher: LOGO_SLOTS.map((slot) => `catalog:teacher:${slot}`),
  student: LOGO_SLOTS.map((slot) => `catalog:student:${slot}`),
};

const VALID_ID_PATTERN = /^catalog:(admin|teacher|student):(0[1-9]|1[0-6])$/;

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function isWebpAvatar(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.startsWith('data:image/webp;base64,');
}

export function isValidCatalogAvatarForRole(value: string | null | undefined, role: Role): boolean {
  if (!value) return false;
  const match = VALID_ID_PATTERN.exec(value);
  if (!match) return false;
  return match[1] === normalizeCatalogRole(role);
}

export function pickRandomCatalogAvatar(role: Role): string {
  const candidates = CATALOG_IDS[normalizeCatalogRole(role)];
  const bytes = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
    return candidates[bytes[0] % candidates.length];
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function resolveAvatarValue(profile: Pick<Profile, 'id' | 'role' | 'avatar'>): string {
  if (isWebpAvatar(profile.avatar) || isValidCatalogAvatarForRole(profile.avatar, profile.role)) {
    return profile.avatar as string;
  }
  const candidates = CATALOG_IDS[normalizeCatalogRole(profile.role)];
  const idx = hashSeed(profile.id || 'default') % candidates.length;
  return candidates[idx];
}

export function getAvatarImageSrc(profile: Pick<Profile, 'id' | 'role' | 'avatar'>): string {
  const resolved = resolveAvatarValue(profile);
  if (isWebpAvatar(resolved)) {
    return resolved;
  }
  const match = VALID_ID_PATTERN.exec(resolved);
  if (match) {
    return `/logos/${match[1]}/${match[2]}.webp`;
  }
  const catalogRole = normalizeCatalogRole(profile.role);
  const idx = hashSeed(profile.id || 'default') % LOGO_SLOTS.length;
  return `/logos/${catalogRole}/${LOGO_SLOTS[idx]}.webp`;
}

export function getFallbackLogoSrc(role: Role, fallbackId: string): string {
  const catalogRole = normalizeCatalogRole(role);
  const idx = hashSeed(fallbackId || 'default') % LOGO_SLOTS.length;
  return `/logos/${catalogRole}/${LOGO_SLOTS[idx]}.webp`;
}
