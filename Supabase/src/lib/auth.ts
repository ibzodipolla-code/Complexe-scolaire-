import { isWebpAvatar, pickRandomCatalogAvatar } from '@/lib/avatars';
import { isSupabaseConfigured, setSupabaseSessionToken, supabase } from '@/lib/supabase';
import type { Profile } from '@/types';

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
  const { data, error } = await supabase.rpc('csse_is_identifier_taken', {
    p_identifiant: cleanId,
  });
  if (error) return false;
  return Boolean(data);
}

export async function ensureInitialSchoolData(): Promise<void> {
  return;
}

export async function ensureDefaultAdminSeeded(): Promise<void> {
  return;
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, email, identifiant, role, class_id, track, can_add_reinforcement, avatar, subject')
    .eq('id', userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as Profile;
}

export async function signIn(
  identifiant: string,
  password: string,
): Promise<{ profile: Profile | null; error: string | null }> {
  if (!isSupabaseConfigured()) {
    return {
      profile: null,
      error: 'Configurez VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans .env.',
    };
  }
  const cleanId = normalizeIdentifier(identifiant);
  if (!cleanId || !password || !/^[a-z0-9_-]{1,64}$/.test(cleanId)) {
    return { profile: null, error: 'Identifiant ou mot de passe incorrect.' };
  }

  const { data, error } = await supabase.rpc('csse_login', {
    p_identifiant: cleanId,
    p_password: password,
  });

  if (error) {
    return { profile: null, error: 'Connexion impossible. Vérifiez Supabase et réessayez.' };
  }

  const payload = data as { token?: string; profile?: Profile; error?: string } | null;
  if (!payload || payload.error || !payload.token || !payload.profile) {
    return { profile: null, error: payload?.error ?? 'Identifiant ou mot de passe incorrect.' };
  }

  setSupabaseSessionToken(payload.token);
  setSessionProfile(payload.profile);
  return { profile: payload.profile, error: null };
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
  const { error } = await supabase.rpc('csse_create_account', {
    p_identifiant: normalizeIdentifier(params.identifiant),
    p_password: params.password,
    p_role: params.role,
    p_full_name: params.fullName,
    p_class_id: params.role === 'student' ? params.classId : null,
    p_track: params.role === 'student' ? params.track : null,
    p_subject: params.role === 'teacher' ? (params.subject ?? null) : null,
    p_avatar: pickRandomCatalogAvatar(params.role),
  });
  if (error) throw new Error(error.message);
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
  const { error } =
    actor === 'self'
      ? await supabase.rpc('csse_update_own_password', { p_new_password: newPassword })
      : await supabase.rpc('csse_set_password', {
          p_target_id: targetProfile.id,
          p_new_password: newPassword,
        });
  return error ? error.message || 'Le mot de passe n’a pas pu être enregistré.' : null;
}

export async function getStudentPassword(
  studentId: string,
): Promise<{ password: string | null; error: string | null }> {
  const cleanId = normalizeIdentifier(studentId);
  if (!cleanId) return { password: null, error: 'Identifiant élève invalide.' };
  const { data, error } = await supabase.rpc('csse_get_student_password', {
    p_student_id: cleanId,
  });
  if (error) return { password: null, error: 'Impossible de charger le mot de passe.' };
  return { password: typeof data === 'string' ? data : null, error: null };
}

export async function updateOwnFullName(userId: string, fullName: string): Promise<string | null> {
  const { error } = await supabase
    .from('profiles')
    .update({ full_name: fullName, updated_at: new Date().toISOString() })
    .eq('id', userId);
  if (error) return 'Le nom n’a pas pu être modifié. Réessayez.';
  if (currentProfile && currentProfile.id === userId) {
    setSessionProfile({ ...currentProfile, full_name: fullName });
  }
  return null;
}

export async function updateOwnAvatar(
  profile: Pick<Profile, 'id' | 'role'>,
  avatar: string,
): Promise<string | null> {
  if (!isWebpAvatar(avatar)) {
    return 'Importez une image valide (compressée en WebP).';
  }
  const { error } = await supabase
    .from('profiles')
    .update({ avatar, updated_at: new Date().toISOString() })
    .eq('id', profile.id);
  if (error) return 'Le logo n’a pas pu être enregistré. Réessayez.';
  if (currentProfile && currentProfile.id === profile.id) {
    setSessionProfile({ ...currentProfile, avatar });
  }
  return null;
}

export async function changePassword(newPassword: string): Promise<string | null> {
  if (!currentProfile) return 'Session expirée.';
  return setAccountPassword(currentProfile, newPassword, { actor: 'self' });
}

export async function signOut(): Promise<void> {
  try {
    await supabase.rpc('csse_logout');
  } catch {
    /* ignore */
  }
  setSupabaseSessionToken(null);
  setSessionProfile(null);
}
