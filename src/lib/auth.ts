import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, setActiveSessionContext } from '@/lib/firebase';
import { isValidCatalogAvatarForRole, isWebpAvatar, pickRandomCatalogAvatar } from '@/lib/avatars';
import { purgeObsoleteAccounts } from '@/lib/school';
import type { Profile } from '@/types';

const DEFAULT_CLASSES = [
  { id: 'seconde-s', name: 'Seconde S', level: 2 },
  { id: 'premiere-s1', name: 'Première S1', level: 1 },
  { id: 'premiere-s2', name: 'Première S2', level: 1 },
  { id: 'terminale-s1', name: 'Terminale S1', level: 0 },
  { id: 'terminale-s2', name: 'Terminale S2', level: 0 },
];

const INITIAL_ADMIN_SALT = 'c7ddedcc138b3d0f2f2835557d9d6e52';
const INITIAL_ADMIN_HASH = 'fb9e93d9be6b2a1a31f10b8a781284bf7feaefbc2594708579a4164daa0bbe89';

/** Mot de passe initial commun attribué automatiquement à chaque nouvel élève (en minuscules). */
export const DEFAULT_STUDENT_PASSWORD = 'csse2026';

/* ---------- Session en mémoire ---------- */

let currentProfile: Profile | null = null;
const sessionListeners = new Set<(profile: Profile | null) => void>();

function setSessionProfile(profile: Profile | null): void {
  currentProfile = profile;
  setActiveSessionContext(profile?.id ?? null, profile?.identifiant ?? null);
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

/* ---------- Hachage de mot de passe (SHA-256 itéré avec sel) ---------- */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Bytes(input: Uint8Array): Uint8Array {
  const bitLen = input.length * 8;
  const paddedLen = Math.ceil((input.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(input);
  padded[input.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number): number => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

function hashPassword(password: string, salt: string): string {
  const encoder = new TextEncoder();
  const base = encoder.encode(`${salt}:${password}`);
  let digest = sha256Bytes(base);
  for (let i = 0; i < 1500; i++) {
    const next = new Uint8Array(digest.length + base.length);
    next.set(digest, 0);
    next.set(base, digest.length);
    digest = sha256Bytes(next);
  }
  return bytesToHex(digest);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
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
  const [credSnap, profileSnap] = await Promise.all([
    getDoc(doc(db, 'auth_credentials', cleanId)),
    getDoc(doc(db, 'profiles', cleanId)),
  ]);
  return credSnap.exists() || profileSnap.exists();
}

/* ---------- Données initiales de l'école ---------- */

export async function ensureInitialSchoolData(): Promise<void> {
  try {
    const appSettingsRef = doc(db, 'app_settings', '1');
    const appSettingsSnap = await getDoc(appSettingsRef);
    const classesSnap = await getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(1)));
    if (classesSnap.empty && !appSettingsSnap.exists()) {
      await Promise.all(
        DEFAULT_CLASSES.map((cls) =>
          setDoc(doc(db, 'classes', cls.id), {
            name: cls.name,
            level: cls.level,
            created_at: serverTimestamp(),
          }),
        ),
      );
    }
    if (!appSettingsSnap.exists()) {
      await setDoc(appSettingsRef, {
        max_note_length: 500,
        max_announcement_length: 2000,
        contact_email: null,
        updated_at: serverTimestamp(),
      });
    }
    await purgeObsoleteAccounts();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'classes');
  }
}

export async function ensureDefaultAdminSeeded(): Promise<void> {
  const credRef = doc(db, 'auth_credentials', 'admin');
  const credSnap = await getDoc(credRef);
  if (!credSnap.exists()) {
    await setDoc(credRef, {
      id: 'admin',
      identifiant: 'admin',
      role: 'admin',
      password_salt: INITIAL_ADMIN_SALT,
      password_hash: INITIAL_ADMIN_HASH,
      updated_at: serverTimestamp(),
    });
  } else if (credSnap.data().identifiant !== 'admin') {
    await updateDoc(credRef, {
      identifiant: 'admin',
      updated_at: serverTimestamp(),
    });
  }

  const profileRef = doc(db, 'profiles', 'admin');
  const profileSnap = await getDoc(profileRef);
  if (!profileSnap.exists()) {
    await setDoc(profileRef, {
      id: 'admin',
      full_name: 'Administration',
      email: 'admin@csse-sada.sn',
      identifiant: 'admin',
      role: 'admin',
      class_id: null,
      track: null,
      can_add_reinforcement: false,
      avatar: pickRandomCatalogAvatar('admin'),
      created_at: serverTimestamp(),
    });
  } else if (profileSnap.data().identifiant !== 'admin') {
    await updateDoc(profileRef, {
      identifiant: 'admin',
      updated_at: serverTimestamp(),
    });
  }

  const metaRef = doc(db, 'school_meta', 'bootstrapped');
  const metaSnap = await getDoc(metaRef);
  if (!metaSnap.exists()) {
    await setDoc(metaRef, {
      admin_uid: 'admin',
      created_at: serverTimestamp(),
    });
  }
}

export async function getProfile(userId: string): Promise<Profile | null> {
  const path = `profiles/${userId}`;
  try {
    const snap = await getDoc(doc(db, 'profiles', userId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    return {
      id: snap.id,
      full_name: String(data.full_name ?? ''),
      email: String(data.email ?? ''),
      identifiant: snap.id === 'admin' ? 'admin' : typeof data.identifiant === 'string' ? data.identifiant : undefined,
      role: data.role as Profile['role'],
      class_id: (data.class_id as string | null) ?? null,
      track: (data.track as Profile['track']) ?? null,
      can_add_reinforcement: data.can_add_reinforcement === true,
      avatar: typeof data.avatar === 'string' ? data.avatar : null,
      subject: typeof data.subject === 'string' ? data.subject : null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function signIn(identifiant: string, password: string): Promise<{ profile: Profile | null; error: string | null }> {
  const cleanId = normalizeIdentifier(identifiant);
  if (!cleanId || !password || !/^[a-z0-9_-]{1,64}$/.test(cleanId)) {
    return { profile: null, error: 'Identifiant ou mot de passe incorrect.' };
  }

  try {
    if (cleanId === 'admin') {
      await ensureDefaultAdminSeeded();
    }

    const credSnap = await getDoc(doc(db, 'auth_credentials', cleanId));
    if (!credSnap.exists()) {
      return { profile: null, error: 'Identifiant ou mot de passe incorrect.' };
    }

    const cred = credSnap.data() as Record<string, unknown>;
    const salt = String(cred.password_salt ?? '');
    const storedHash = String(cred.password_hash ?? '');
    if (!salt || !storedHash || !constantTimeEqual(hashPassword(password, salt), storedHash)) {
      return { profile: null, error: 'Identifiant ou mot de passe incorrect.' };
    }

    let profile = await getProfile(cleanId);
    if (!profile) {
      return { profile: null, error: 'Profil introuvable. Contactez l’administration.' };
    }

    if (!isWebpAvatar(profile.avatar) && !isValidCatalogAvatarForRole(profile.avatar, profile.role)) {
      const assignedAvatar = pickRandomCatalogAvatar(profile.role);
      try {
        await updateDoc(doc(db, 'profiles', profile.id), {
          avatar: assignedAvatar,
          updated_at: serverTimestamp(),
        });
        profile = { ...profile, avatar: assignedAvatar };
      } catch {
        profile = { ...profile, avatar: assignedAvatar };
      }
    }

    setSessionProfile(profile);
    if (profile.role === 'admin') {
      await ensureInitialSchoolData();
    }
    return { profile, error: null };
  } catch {
    return { profile: null, error: 'Connexion impossible. Vérifiez votre accès réseau et réessayez.' };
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
  const cleanId = normalizeIdentifier(params.identifiant);
  if (await isIdentifierTaken(cleanId)) {
    throw new Error('Cet identifiant existe déjà.');
  }
  const effectivePassword = params.role === 'student' ? DEFAULT_STUDENT_PASSWORD : params.password;
  const upperId = cleanId.toUpperCase();
  const salt = generateSalt();
  const hash = hashPassword(effectivePassword, salt);
  const initialAvatar = pickRandomCatalogAvatar(params.role);

  const batch = writeBatch(db);
  batch.set(doc(db, 'profiles', cleanId), {
    id: cleanId,
    full_name: params.fullName,
    email: `${cleanId}@csse-sada.sn`,
    identifiant: upperId,
    role: params.role,
    class_id: params.role === 'student' ? params.classId : null,
    track: params.role === 'student' ? params.track : null,
    can_add_reinforcement: false,
    avatar: initialAvatar,
    subject: params.role === 'teacher' ? (params.subject?.trim() || null) : null,
    created_at: serverTimestamp(),
  });
  batch.set(doc(db, 'auth_credentials', cleanId), {
    id: cleanId,
    identifiant: upperId,
    role: params.role,
    password_salt: salt,
    password_hash: hash,
    ...(params.role === 'student' ? { display_password: effectivePassword } : {}),
    updated_at: serverTimestamp(),
  });
  await batch.commit();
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
  const cleanId = targetProfile.id.trim().toLowerCase();
  const upperId = (targetProfile.identifiant ?? targetProfile.email.split('@')[0] ?? cleanId).toUpperCase();
  const salt = generateSalt();
  const hash = hashPassword(newPassword, salt);
  const displayField = targetProfile.role === 'student' ? { display_password: newPassword } : {};

  try {
    const credRef = doc(db, 'auth_credentials', cleanId);
    const snap = await getDoc(credRef);
    if (snap.exists()) {
      await updateDoc(credRef, {
        password_salt: salt,
        password_hash: hash,
        ...displayField,
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(credRef, {
        id: cleanId,
        identifiant: upperId,
        role: targetProfile.role === 'surveillant' ? 'student' : targetProfile.role,
        password_salt: salt,
        password_hash: hash,
        ...displayField,
        updated_at: serverTimestamp(),
      });
    }
    return null;
  } catch {
    return 'Le mot de passe n’a pas pu être enregistré.';
  }
}

export async function getStudentPassword(studentId: string): Promise<{ password: string | null; error: string | null }> {
  const cleanId = normalizeIdentifier(studentId);
  if (!cleanId) {
    return { password: null, error: 'Identifiant élève invalide.' };
  }
  try {
    const snap = await getDoc(doc(db, 'auth_credentials', cleanId));
    if (!snap.exists()) {
      return { password: null, error: 'Aucun identifiant trouvé pour cet élève.' };
    }
    const data = snap.data() as Record<string, unknown>;
    if (data.role !== 'student') {
      return { password: null, error: 'Action réservée aux comptes élèves.' };
    }
    if (typeof data.display_password === 'string' && data.display_password.length > 0) {
      return { password: data.display_password, error: null };
    }
    const salt = String(data.password_salt ?? '');
    const storedHash = String(data.password_hash ?? '');
    if (salt && storedHash && constantTimeEqual(hashPassword(DEFAULT_STUDENT_PASSWORD, salt), storedHash)) {
      return { password: DEFAULT_STUDENT_PASSWORD, error: null };
    }
    return { password: null, error: null };
  } catch {
    return { password: null, error: 'Impossible de charger le mot de passe pour le moment.' };
  }
}

export async function updateOwnFullName(userId: string, fullName: string): Promise<string | null> {
  try {
    await updateDoc(doc(db, 'profiles', userId), {
      full_name: fullName,
      updated_at: serverTimestamp(),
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
    await updateDoc(doc(db, 'profiles', profile.id), {
      avatar,
      updated_at: serverTimestamp(),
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

export async function verifyAdminPassword(password: string): Promise<{ ok: boolean; error: string | null }> {
  if (!currentProfile || currentProfile.role !== 'admin') {
    return { ok: false, error: 'Action réservée à l’administration.' };
  }
  if (!password) {
    return { ok: false, error: 'Saisissez votre code administrateur.' };
  }
  try {
    const credSnap = await getDoc(doc(db, 'auth_credentials', 'admin'));
    if (!credSnap.exists()) {
      return { ok: false, error: 'Compte administrateur introuvable.' };
    }
    const cred = credSnap.data() as Record<string, unknown>;
    const salt = String(cred.password_salt ?? '');
    const storedHash = String(cred.password_hash ?? '');
    if (!salt || !storedHash || !constantTimeEqual(hashPassword(password, salt), storedHash)) {
      return { ok: false, error: 'Code administrateur incorrect.' };
    }
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: 'Vérification impossible. Réessayez.' };
  }
}

export async function signOut(): Promise<void> {
  setSessionProfile(null);
}
