import { apiFetch, setAuthToken } from '@/lib/api';
import { isWebpAvatar } from '@/lib/avatars';
import type { Profile } from '@/types';

/** Mot de passe initial commun attribué automatiquement à chaque nouvel élève (en minuscules). */
export const DEFAULT_STUDENT_PASSWORD = 'csse2026';

let currentProfile: Profile | null = null;
const sessionListeners = new Set<(profile: Profile | null) => void>();

function setSessionProfile(profile: Profile | null): void {
  currentProfile = profile;
  for (const listener of sessionListeners) {
    listener(profile);
  }
}

export function getSessionProfile(): Profile | null {
  return currentProfile;
}

export function subscribeSession(listener: (profile: Profile | null) => void): () => void {
  sessionListeners.add(listener);
  listener(currentProfile);
  return () => {
    sessionListeners.delete(listener);
  };
}

export function normalizeIdentifier(identifiant: string): string {
  return identifiant.trim().toLowerCase().replace(/@csse-sada\.sn$/, '');
}

const PASSWORD_ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateUniquePassword(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => PASSWORD_ALPHABET[b % PASSWORD_ALPHABET.length]).join('');
}

export async function isIdentifierTaken(identifiant: string): Promise<boolean> {
  const cleanId = normalizeIdentifier(identifiant);
  if (!cleanId) return true;
  try {
    const res = await apiFetch<{ taken: boolean }>(`/api/admin/accounts/check/${encodeURIComponent(cleanId)}`);
    return res.taken;
  } catch {
    return false;
  }
}

export async function ensureInitialSchoolData(): Promise<void> {
  return;
}

export async function ensureDefaultAdminSeeded(): Promise<void> {
  return;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  try {
    const res = await apiFetch<{ profile: Profile | null }>(`/api/profiles/${encodeURIComponent(userId)}`);
    return res.profile;
  } catch {
    return null;
  }
}

export async function signIn(
  identifiant: string,
  password: string,
): Promise<{ profile: Profile | null; error: string | null }> {
  const cleanId = normalizeIdentifier(identifiant);
  if (!cleanId || !password || !/^[a-z0-9_-]{1,64}$/.test(cleanId)) {
    return { profile: null, error: 'Identifiant ou mot de passe incorrect.' };
  }

  try {
    const res = await apiFetch<{ profile: Profile; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifiant: cleanId, password }),
    });
    setAuthToken(res.token);
    setSessionProfile(res.profile);
    return { profile: res.profile, error: null };
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'Connexion impossible. Vérifiez votre accès réseau et réessayez.';
    return { profile: null, error: message };
  }
}

export async function createSchoolAccountInDb(params: {
  identifiant: string;
  password: string;
  role: 'student' | 'teacher';
  fullName: string;
  classId: string | null;
  track: 'ecole' | 'renforcement' | null;
  subject?: string | null;
}): Promise<void> {
  await apiFetch('/api/admin/accounts', {
    method: 'POST',
    body: JSON.stringify({
      identifiant: normalizeIdentifier(params.identifiant),
      password: params.password,
      role: params.role,
      fullName: params.fullName,
      classId: params.classId,
      track: params.track,
      subject: params.subject ?? null,
    }),
  });
}

export async function setAccountPassword(
  targetProfile: Pick<Profile, 'id' | 'role' | 'identifiant' | 'email'>,
  newPassword: string,
  options?: { actor?: 'admin' | 'self' },
): Promise<string | null> {
  const actor = options?.actor ?? 'admin';
  if (targetProfile.role === 'student' && actor !== 'self') {
    return 'Seul l’élève peut modifier son mot de passe.';
  }
  if (newPassword.length < 4) {
    return '4 caractères minimum.';
  }
  try {
    if (actor === 'self') {
      await apiFetch('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
    } else {
      await apiFetch(`/api/admin/accounts/${encodeURIComponent(targetProfile.id)}/password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
    }
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'Le mot de passe n’a pas pu être enregistré.';
  }
}

export async function getStudentPassword(
  studentId: string,
): Promise<{ password: string | null; error: string | null }> {
  const cleanId = normalizeIdentifier(studentId);
  if (!cleanId) {
    return { password: null, error: 'Identifiant élève invalide.' };
  }
  try {
    return await apiFetch<{ password: string | null; error: string | null }>(
      `/api/admin/accounts/${encodeURIComponent(cleanId)}/student-password`,
    );
  } catch (error) {
    return {
      password: null,
      error: error instanceof Error ? error.message : 'Impossible de charger le mot de passe pour le moment.',
    };
  }
}

export async function updateOwnFullName(userId: string, fullName: string): Promise<string | null> {
  try {
    await apiFetch('/api/auth/profile/name', {
      method: 'PATCH',
      body: JSON.stringify({ fullName }),
    });
    if (currentProfile && currentProfile.id === userId) {
      setSessionProfile({ ...currentProfile, full_name: fullName });
    }
    return null;
  } catch {
    return 'Le nom n’a pas pu être modifié. Réessayez.';
  }
}

export async function updateOwnAvatar(
  profile: Pick<Profile, 'id' | 'role'>,
  avatar: string,
): Promise<string | null> {
  if (!isWebpAvatar(avatar)) {
    return 'Importez une image valide (compressée en WebP).';
  }
  try {
    await apiFetch('/api/auth/profile/avatar', {
      method: 'PATCH',
      body: JSON.stringify({ avatar }),
    });
    if (currentProfile && currentProfile.id === profile.id) {
      setSessionProfile({ ...currentProfile, avatar });
    }
    return null;
  } catch {
    return 'Le logo n’a pas pu être enregistré. Réessayez.';
  }
}

export async function changePassword(newPassword: string): Promise<string | null> {
  if (!currentProfile) return 'Session expirée.';
  return setAccountPassword(currentProfile, newPassword, { actor: 'self' });
}

export async function signOut(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } catch {
    /* ignore logout errors */
  }
  setAuthToken(null);
  setSessionProfile(null);
}
