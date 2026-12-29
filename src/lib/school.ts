import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, FIRESTORE_EPOCH, getActiveUserId, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import type { ClassInfo, Profile, Subject } from '@/types';

/* ---------- Types du domaine ---------- */

export type GalleryItem = { id: string; title: string; image_url: string; position: number; active: boolean };
export type ContactChannel = {
  id: string;
  kind: 'telephone' | 'email' | 'adresse' | 'horaires' | 'autre' | string;
  label: string;
  value: string;
  position: number;
};
export type ContactRequest = { id: string; name: string; email: string; phone: string | null; message: string; created_at: string };
export type TrashEntry = {
  id: string;
  table_name: string;
  row_id: string;
  payload: Record<string, unknown>;
  deleted_by: string | null;
  deleted_at: string;
};


/* ---------- Lectures ---------- */

export async function fetchTeacherAssignments(teacherId: string): Promise<string[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'teacher_class_assignments'),
        where('teacher_id', '==', teacherId),
        limit(50),
      ),
    );
    return snap.docs.map((d) => String(d.data().class_id ?? '')).filter(Boolean);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'teacher_class_assignments');
  }
}

export async function fetchGalleryPublic(): Promise<GalleryItem[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'gallery_items'),
        where('active', '==', true),
        limit(100),
      ),
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          image_url: String(data.image_url ?? ''),
          position: Number(data.position ?? 0),
          active: data.active === true,
        };
      })
      .sort((a, b) => a.position - b.position);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'gallery_items');
  }
}

export async function fetchGalleryAdmin(): Promise<GalleryItem[]> {
  try {
    const snap = await getDocs(query(collection(db, 'gallery_items'), where('position', '>=', 0), limit(100)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title ?? ''),
          image_url: String(data.image_url ?? ''),
          position: Number(data.position ?? 0),
          active: data.active === true,
        };
      })
      .sort((a, b) => a.position - b.position);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'gallery_items');
  }
}

export async function fetchContactChannels(): Promise<ContactChannel[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'contact_channels'), where('position', '>=', 0), limit(100)),
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          kind: String(data.kind ?? 'autre'),
          label: String(data.label ?? ''),
          value: String(data.value ?? ''),
          position: Number(data.position ?? 0),
        };
      })
      .sort((a, b) => a.position - b.position);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'contact_channels');
  }
}

export async function fetchContactRequests(): Promise<ContactRequest[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'contact_requests'),
        where('created_at', '>=', FIRESTORE_EPOCH),
        orderBy('created_at', 'desc'),
        limit(100),
      ),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        email: String(data.email ?? ''),
        phone: (data.phone as string | null) ?? null,
        message: String(data.message ?? ''),
        created_at: timestampToIso(data.created_at),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'contact_requests');
  }
}

export async function fetchTrash(): Promise<TrashEntry[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'trash'),
        where('deleted_at', '>=', FIRESTORE_EPOCH),
        orderBy('deleted_at', 'desc'),
        limit(100),
      ),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        table_name: String(data.table_name ?? ''),
        row_id: String(data.row_id ?? ''),
        payload: (data.payload as Record<string, unknown>) ?? {},
        deleted_by: (data.deleted_by as string | null) ?? null,
        deleted_at: timestampToIso(data.deleted_at),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'trash');
  }
}

export async function fetchProfilesOfStudents(classIds: string[] | null): Promise<Profile[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'profiles'), where('role', '==', 'student'), limit(200)),
    );
    const rows = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        full_name: String(data.full_name ?? ''),
        email: String(data.email ?? ''),
        identifiant: typeof data.identifiant === 'string' ? data.identifiant : undefined,
        role: 'student' as const,
        class_id: (data.class_id as string | null) ?? null,
        track: (data.track as Profile['track']) ?? null,
        can_add_reinforcement: data.can_add_reinforcement === true,
        avatar: typeof data.avatar === 'string' ? data.avatar : null,
      };
    });
    const filtered = classIds ? rows.filter((r) => r.class_id && classIds.includes(r.class_id)) : rows;
    return filtered.sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}



/* ---------- Écritures ---------- */

export async function deleteWithTrash(
  table: 'announcements' | 'gallery_items' | 'contact_channels',
  rowId: string,
): Promise<string | null> {
  try {
    const rowRef = doc(db, table, rowId);
    const snap = await getDoc(rowRef);
    if (!snap.exists()) return 'L’élément n’a pas été trouvé.';
    const data = snap.data() as Record<string, unknown>;
    const sanitizedPayload: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(data)) {
      if (k === 'created_at' || k === 'updated_at') {
        sanitizedPayload[k] = timestampToIso(v);
      } else {
        sanitizedPayload[k] = v;
      }
    }
    await addDoc(collection(db, 'trash'), {
      table_name: table,
      row_id: rowId,
      payload: sanitizedPayload,
      deleted_by: getActiveUserId(),
      deleted_at: serverTimestamp(),
    });
    await deleteDoc(rowRef);
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${table}/${rowId}`);
  }
}

export async function restoreFromTrash(entry: TrashEntry): Promise<string | null> {
  const allowedTables = new Set(['announcements', 'gallery_items', 'contact_channels']);
  if (!allowedTables.has(entry.table_name)) {
    return 'Ce type d’élément ne peut pas être restauré.';
  }
  try {
    const payload = { ...entry.payload };
    delete payload.created_at;
    delete payload.updated_at;
    await setDoc(doc(db, entry.table_name, entry.row_id), {
      ...payload,
      created_at: serverTimestamp(),
    });
    await deleteDoc(doc(db, 'trash', entry.id));
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${entry.table_name}/${entry.row_id}`);
  }
}

export async function purgeTrashEntry(entry: TrashEntry): Promise<string | null> {
  try {
    await deleteDoc(doc(db, 'trash', entry.id));
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `trash/${entry.id}`);
  }
}

export async function deleteSchoolAccount(targetId: string): Promise<string | null> {
  if (!targetId || targetId === 'admin') {
    return 'Ce compte ne peut pas être supprimé.';
  }
  try {
    const assignSnap = await getDocs(
      query(collection(db, 'teacher_class_assignments'), where('teacher_id', '==', targetId), limit(50)),
    );
    const batch = writeBatch(db);
    for (const d of assignSnap.docs) {
      batch.delete(d.ref);
    }
    batch.delete(doc(db, 'profiles', targetId));
    batch.delete(doc(db, 'auth_credentials', targetId));
    await batch.commit();
    return null;
  } catch {
    return 'Le compte n’a pas pu être supprimé.';
  }
}

export async function purgeObsoleteAccounts(): Promise<string[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'profiles'), where('role', 'in', ['admin', 'teacher', 'student']), limit(300)),
    );
    const removedIds: string[] = [];
    for (const d of snap.docs) {
      const data = d.data();
      const raw = `${d.id} ${String(data.email ?? '')} ${String(data.identifiant ?? '')} ${String(data.full_name ?? '')}`.toLowerCase();
      const fullName = String(data.full_name ?? '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
      const isStrayAdmin = data.role === 'admin' && d.id !== 'admin';
      const isObsoleteUser = raw.includes('ibzodipolla');
      const isRetiredTeacher = data.role === 'teacher' && fullName === 'mod diop';
      if (isStrayAdmin || isObsoleteUser || isRetiredTeacher) {
        await deleteSchoolAccount(d.id);
        removedIds.push(d.id);
      }
    }
    const legacyCred = await getDoc(doc(db, 'auth_credentials', 'ibzodipolla'));
    if (legacyCred.exists()) {
      await deleteDoc(legacyCred.ref);
    }
    return removedIds;
  } catch {
    return [];
  }
}

export const purgeRetiredTeacherProfiles = purgeObsoleteAccounts;

export async function fetchSubjects(): Promise<Subject[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'subjects'), where('created_at', '>=', FIRESTORE_EPOCH), limit(100)),
    );
    return snap.docs
      .map((d) => ({
        id: d.id,
        name: String(d.data().name ?? ''),
      }))
      .filter((s) => s.name.trim().length > 0)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'subjects');
  }
}

export async function createSubjectInDb(name: string): Promise<Subject> {
  const cleanName = name.trim().replace(/\s+/g, ' ');
  const existingSubjects = await fetchSubjects();
  const duplicate = existingSubjects.find(
    (item) => item.name.trim().toLowerCase() === cleanName.toLowerCase(),
  );
  if (duplicate) return duplicate;

  const slugBase = cleanName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = slugBase || `matiere-${Date.now()}`;
  const docRef = doc(db, 'subjects', id);
  const existing = await getDoc(docRef);
  const finalId = existing.exists() ? `${id}-${Date.now().toString().slice(-4)}` : id;
  await setDoc(doc(db, 'subjects', finalId), {
    name: cleanName,
    created_at: serverTimestamp(),
  });
  return { id: finalId, name: cleanName };
}

export async function createClassInDb(name: string, level: number): Promise<ClassInfo> {
  const cleanName = name.trim();
  const slugBase = cleanName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = slugBase || `classe-${Date.now()}`;
  const docRef = doc(db, 'classes', id);
  const existing = await getDoc(docRef);
  const finalId = existing.exists() ? `${id}-${Date.now().toString().slice(-4)}` : id;
  await setDoc(doc(db, 'classes', finalId), {
    name: cleanName,
    level,
    created_at: serverTimestamp(),
  });
  return { id: finalId, name: cleanName, level };
}

export async function deleteClassFromDb(classId: string): Promise<void> {
  const assignSnap = await getDocs(
    query(collection(db, 'teacher_class_assignments'), where('class_id', '==', classId), limit(50)),
  );
  const batch = writeBatch(db);
  for (const d of assignSnap.docs) {
    batch.delete(d.ref);
  }
  batch.delete(doc(db, 'classes', classId));
  await batch.commit();
}
