import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, FIRESTORE_EPOCH, getActiveUserId, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import type { ClassInfo, CourseProgram, Profile, ProgramItem, Subject } from '@/types';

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


export type TeacherAssignment = {
  id: string;
  teacher_id: string;
  class_id: string;
  track: 'ecole' | 'renforcement';
  hasExplicitTrack: boolean;
};

/* ---------- Lectures ---------- */

export function subscribeClasses(
  onData: (classes: ClassInfo[]) => void,
  onError?: (error: unknown) => void,
): () => void {
  const q = query(collection(db, 'classes'), where('level', '>=', 0), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => ({
          id: d.id,
          name: String(d.data().name ?? ''),
          level: Number(d.data().level ?? 0),
        }))
        .filter((c) => c.name.trim().length > 0)
        .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr'));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

export async function fetchTeacherAssignmentDetails(teacherId: string): Promise<TeacherAssignment[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'teacher_class_assignments'),
        where('teacher_id', '==', teacherId),
        limit(100),
      ),
    );
    return snap.docs
      .map((d) => {
        const data = d.data();
        const rawTrack = data.track;
        const hasExplicitTrack = rawTrack === 'ecole' || rawTrack === 'renforcement';
        return {
          id: d.id,
          teacher_id: String(data.teacher_id ?? teacherId),
          class_id: String(data.class_id ?? ''),
          track: (rawTrack === 'renforcement' ? 'renforcement' : 'ecole') as 'ecole' | 'renforcement',
          hasExplicitTrack,
        };
      })
      .filter((item) => Boolean(item.class_id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'teacher_class_assignments');
  }
}

export async function fetchTeacherAssignments(teacherId: string): Promise<string[]> {
  const details = await fetchTeacherAssignmentDetails(teacherId);
  return [...new Set(details.map((item) => item.class_id))];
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
      const isStrayAdmin = data.role === 'admin' && d.id !== 'admin';
      if (isStrayAdmin) {
        await deleteSchoolAccount(d.id);
        removedIds.push(d.id);
      }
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

export function inferClassSortLevel(name: string): number {
  const n = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/^(6\b|6e|6eme|sixieme)/.test(n)) return 6;
  if (/^(5\b|5e|5eme|cinquieme)/.test(n)) return 5;
  if (/^(4\b|4e|4eme|quatrieme)/.test(n)) return 4;
  if (/^(3\b|3e|3eme|troisieme)/.test(n)) return 3;
  if (/^(2nd|2nde|seconde)/.test(n)) return 2;
  if (/^(1re|1ere|premiere)/.test(n)) return 1;
  return 0;
}

export async function createClassInDb(name: string, level?: number): Promise<ClassInfo> {
  const cleanName = name.trim().replace(/\s+/g, ' ');
  const resolvedLevel = typeof level === 'number' && Number.isFinite(level) && level >= 0
    ? level
    : inferClassSortLevel(cleanName);
  const existingSnap = await getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(50)));
  const duplicate = existingSnap.docs.find(
    (d) => String(d.data().name ?? '').trim().toLowerCase() === cleanName.toLowerCase(),
  );
  if (duplicate) {
    throw new Error('Une classe portant ce nom existe déjà.');
  }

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
    level: resolvedLevel,
    created_at: serverTimestamp(),
  });
  return { id: finalId, name: cleanName, level: resolvedLevel };
}

export async function deleteClassFromDb(classId: string): Promise<void> {
  const studentsSnap = await getDocs(
    query(collection(db, 'profiles'), where('role', '==', 'student'), limit(250)),
  );
  const assignRefs = [];
  try {
    const assignSnap = await getDocs(
      query(collection(db, 'teacher_class_assignments'), where('class_id', '==', classId), limit(100)),
    );
    for (const d of assignSnap.docs) assignRefs.push(d.ref);
  } catch {
    const teachersSnap = await getDocs(
      query(collection(db, 'profiles'), where('role', '==', 'teacher'), limit(200)),
    );
    const teacherIds = teachersSnap.docs.map((d) => d.id);
    for (let i = 0; i < teacherIds.length; i += 10) {
      const chunk = teacherIds.slice(i, i + 10);
      const chunkSnap = await getDocs(
        query(collection(db, 'teacher_class_assignments'), where('teacher_id', 'in', chunk), limit(100)),
      );
      for (const d of chunkSnap.docs) {
        if (d.data().class_id === classId) assignRefs.push(d.ref);
      }
    }
  }
  const batch = writeBatch(db);
  for (const ref of assignRefs) {
    batch.delete(ref);
  }
  for (const s of studentsSnap.docs) {
    if (s.data().class_id === classId) {
      batch.update(s.ref, { class_id: null, updated_at: serverTimestamp() });
    }
  }
  batch.delete(doc(db, 'classes', classId));
  await batch.commit();
  await deleteDoc(doc(db, 'class_subjects', classId)).catch(() => undefined);
}

export async function deleteSubjectInDb(subjectId: string, subjectName?: string): Promise<void> {
  await deleteDoc(doc(db, 'subjects', subjectId));
  if (!subjectName) return;
  try {
    const classSubSnap = await getDocs(
      query(collection(db, 'class_subjects'), where('class_id', '>=', ''), limit(100)),
    );
    const updates = classSubSnap.docs
      .filter((d) => {
        const list = Array.isArray(d.data().subjects) ? d.data().subjects : [];
        return list.includes(subjectName);
      })
      .map((d) => {
        const next = (d.data().subjects as unknown[])
          .map((s) => String(s ?? '').trim())
          .filter((s) => s && s !== subjectName);
        return setDoc(d.ref, {
          class_id: String(d.data().class_id ?? d.id),
          subjects: next,
          updated_at: serverTimestamp(),
        });
      });
    if (updates.length > 0) await Promise.all(updates);
  } catch {
    /* Non-blocking cleanup if no class_subjects matched */
  }
}

export async function fetchAllClassSubjects(): Promise<Record<string, string[]>> {
  try {
    const snap = await getDocs(
      query(collection(db, 'class_subjects'), where('class_id', '>=', ''), limit(100)),
    );
    const map: Record<string, string[]> = {};
    for (const d of snap.docs) {
      const data = d.data();
      const cid = String(data.class_id ?? d.id);
      const list = Array.isArray(data.subjects)
        ? data.subjects.map((s) => String(s ?? '').trim()).filter(Boolean)
        : [];
      map[cid] = [...new Set(list)].sort((a, b) => a.localeCompare(b, 'fr'));
    }
    return map;
  } catch {
    return {};
  }
}

export async function fetchClassSubjects(classId: string): Promise<string[]> {
  if (!classId) return [];
  try {
    const snap = await getDoc(doc(db, 'class_subjects', classId));
    if (!snap.exists()) return [];
    const data = snap.data();
    const list = Array.isArray(data.subjects)
      ? data.subjects.map((s) => String(s ?? '').trim()).filter(Boolean)
      : [];
    return [...new Set(list)].sort((a, b) => a.localeCompare(b, 'fr'));
  } catch {
    return [];
  }
}

export async function saveClassSubjects(classId: string, subjects: string[]): Promise<string[]> {
  const cleaned = [...new Set(subjects.map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean))]
    .slice(0, 40)
    .sort((a, b) => a.localeCompare(b, 'fr'));
  await setDoc(doc(db, 'class_subjects', classId), {
    class_id: classId,
    subjects: cleaned,
    updated_at: serverTimestamp(),
  });
  return cleaned;
}

function slugPart(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function courseProgramDocId(classId: string, subject: string): string {
  const subj = slugPart(subject) || 'matiere';
  const cid = slugPart(classId) || 'classe';
  return `${cid}__${subj}`.slice(0, 120);
}

function mapCourseProgramDoc(id: string, data: Record<string, unknown>): CourseProgram {
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items: ProgramItem[] = rawItems
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .map((entry, idx) => ({
      id: String(entry.id ?? `ch-${idx + 1}`),
      title: String(entry.title ?? '').trim(),
      notes: typeof entry.notes === 'string' && entry.notes.trim() ? entry.notes.trim() : null,
      done: entry.done === true,
    }))
    .filter((item) => item.title.length > 0);
  return {
    id,
    class_id: String(data.class_id ?? ''),
    subject: String(data.subject ?? ''),
    items,
    updated_by: String(data.updated_by ?? ''),
    updated_at: timestampToIso(data.updated_at),
  };
}

export async function fetchCourseProgramsForClasses(classIds: string[] | null): Promise<CourseProgram[]> {
  try {
    if (classIds && classIds.length === 0) return [];
    const results: CourseProgram[] = [];
    if (classIds) {
      for (let i = 0; i < classIds.length; i += 10) {
        const chunk = classIds.slice(i, i + 10);
        const snap = await getDocs(
          query(collection(db, 'course_programs'), where('class_id', 'in', chunk), limit(200)),
        );
        for (const d of snap.docs) {
          results.push(mapCourseProgramDoc(d.id, d.data()));
        }
      }
    } else {
      const snap = await getDocs(
        query(collection(db, 'course_programs'), where('class_id', '>=', ''), limit(200)),
      );
      for (const d of snap.docs) {
        results.push(mapCourseProgramDoc(d.id, d.data()));
      }
    }
    return results.sort((a, b) => a.subject.localeCompare(b.subject, 'fr'));
  } catch {
    return [];
  }
}

export async function saveCourseProgram(params: {
  classId: string;
  subject: string;
  items: ProgramItem[];
  updatedBy: string;
}): Promise<CourseProgram> {
  const cleanSubject = params.subject.trim().replace(/\s+/g, ' ').slice(0, 80);
  const docId = courseProgramDocId(params.classId, cleanSubject);
  const cleanItems = params.items
    .map((item, idx) => ({
      id: item.id || `ch-${idx + 1}`,
      title: item.title.trim().slice(0, 200),
      notes: item.notes?.trim() ? item.notes.trim().slice(0, 600) : null,
      done: Boolean(item.done),
    }))
    .filter((item) => item.title.length > 0)
    .slice(0, 80);

  await setDoc(doc(db, 'course_programs', docId), {
    class_id: params.classId,
    subject: cleanSubject,
    items: cleanItems,
    updated_by: params.updatedBy,
    updated_at: serverTimestamp(),
  });

  return {
    id: docId,
    class_id: params.classId,
    subject: cleanSubject,
    items: cleanItems,
    updated_by: params.updatedBy,
    updated_at: new Date().toISOString(),
  };
}
