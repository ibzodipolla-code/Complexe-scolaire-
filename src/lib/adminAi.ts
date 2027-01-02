import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, timestampToIso } from '@/lib/firebase';
import {
  createClassInDb,
  createSubjectInDb,
  deleteClassFromDb,
  deleteSubjectInDb,
  saveClassSubjects,
} from '@/lib/school';
import { createSchoolAccountInDb, DEFAULT_STUDENT_PASSWORD, generateUniquePassword, isIdentifierTaken } from '@/lib/auth';
import type { AiDocCategory } from '@/lib/aiDocs';
import { identifierOf, type ClassInfo, type ClassSubjectsMap, type Profile, type Subject } from '@/types';

export type AiActionType =
  | 'create_class'
  | 'delete_class'
  | 'create_subject'
  | 'delete_subject'
  | 'set_class_subjects'
  | 'create_student'
  | 'create_teacher'
  | 'assign_teacher_class'
  | 'create_announcement';

export type AiProposedAction = {
  type: AiActionType;
  summary: string;
  warning?: string;
  class_name?: string;
  subject_name?: string;
  subjects?: string[];
  full_name?: string;
  track?: 'ecole' | 'renforcement' | '';
  teacher_name?: string;
  title?: string;
  body?: string;
  status?: 'pending' | 'executed' | 'rejected' | 'error';
  result_note?: string;
};

export type AiDocSummary = {
  id: string;
  title: string;
  subtitle?: string;
  category: AiDocCategory;
  class_name?: string;
  subject?: string;
};

export type AiChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  at: string;
  proposed_action?: AiProposedAction | null;
  document_ref?: AiDocSummary | null;
};

export type AdminAiThread = {
  id: string;
  owner_id: string;
  title: string;
  messages: AiChatMessage[];
  created_at: string;
  updated_at: string;
};

export type AdminAiDocument = {
  id: string;
  owner_id: string;
  thread_id: string | null;
  title: string;
  subtitle: string;
  category: AiDocCategory;
  class_name: string;
  subject: string;
  content_markdown: string;
  created_at: string;
  updated_at: string;
};

export type AiAgentSchoolContext = {
  classes: string[];
  subjects: string[];
  classSubjects: Record<string, string[]>;
  teachers: string[];
  studentCount: number;
  teacherCount: number;
  announcementTitles: string[];
};

export type AiAgentServerResponse = {
  reply: string;
  proposed_action: Omit<AiProposedAction, 'status' | 'result_note'> | null;
  document: {
    title: string;
    subtitle: string;
    category: AiDocCategory;
    class_name: string;
    subject: string;
    content_markdown: string;
  } | null;
};

function normalizeLookup(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
}

function serializeMessagesForFirestore(messages: AiChatMessage[]): Array<Record<string, unknown>> {
  return messages.slice(-60).map((m) => {
    const out: Record<string, unknown> = {
      id: m.id,
      role: m.role,
      content: m.content.slice(0, 8000),
      at: m.at,
    };
    if (m.proposed_action) {
      out.proposed_action = {
        type: m.proposed_action.type,
        summary: m.proposed_action.summary.slice(0, 300),
        warning: (m.proposed_action.warning ?? '').slice(0, 300),
        class_name: (m.proposed_action.class_name ?? '').slice(0, 80),
        subject_name: (m.proposed_action.subject_name ?? '').slice(0, 80),
        subjects: (m.proposed_action.subjects ?? []).slice(0, 40),
        full_name: (m.proposed_action.full_name ?? '').slice(0, 120),
        track: m.proposed_action.track ?? '',
        teacher_name: (m.proposed_action.teacher_name ?? '').slice(0, 120),
        title: (m.proposed_action.title ?? '').slice(0, 200),
        body: (m.proposed_action.body ?? '').slice(0, 5000),
        status: m.proposed_action.status ?? 'pending',
        result_note: (m.proposed_action.result_note ?? '').slice(0, 300),
      };
    }
    if (m.document_ref) {
      out.document_ref = {
        id: m.document_ref.id,
        title: m.document_ref.title.slice(0, 200),
        subtitle: (m.document_ref.subtitle ?? '').slice(0, 240),
        category: m.document_ref.category,
        class_name: (m.document_ref.class_name ?? '').slice(0, 80),
        subject: (m.document_ref.subject ?? '').slice(0, 80),
      };
    }
    return out;
  });
}

function mapThreadDoc(id: string, data: Record<string, unknown>): AdminAiThread {
  const rawMsgs = Array.isArray(data.messages) ? data.messages : [];
  const messages: AiChatMessage[] = rawMsgs
    .filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
    .map((m, idx) => {
      const actionRaw = m.proposed_action && typeof m.proposed_action === 'object'
        ? (m.proposed_action as Record<string, unknown>)
        : null;
      const docRaw = m.document_ref && typeof m.document_ref === 'object'
        ? (m.document_ref as Record<string, unknown>)
        : null;
      return {
        id: String(m.id ?? `m-${idx}`),
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content ?? ''),
        at: String(m.at ?? ''),
        proposed_action: actionRaw
          ? {
              type: String(actionRaw.type ?? 'create_announcement') as AiActionType,
              summary: String(actionRaw.summary ?? ''),
              warning: typeof actionRaw.warning === 'string' ? actionRaw.warning : '',
              class_name: typeof actionRaw.class_name === 'string' ? actionRaw.class_name : '',
              subject_name: typeof actionRaw.subject_name === 'string' ? actionRaw.subject_name : '',
              subjects: Array.isArray(actionRaw.subjects) ? actionRaw.subjects.map(String) : [],
              full_name: typeof actionRaw.full_name === 'string' ? actionRaw.full_name : '',
              track: actionRaw.track === 'renforcement' ? 'renforcement' : actionRaw.track === 'ecole' ? 'ecole' : '',
              teacher_name: typeof actionRaw.teacher_name === 'string' ? actionRaw.teacher_name : '',
              title: typeof actionRaw.title === 'string' ? actionRaw.title : '',
              body: typeof actionRaw.body === 'string' ? actionRaw.body : '',
              status:
                actionRaw.status === 'executed' || actionRaw.status === 'rejected' || actionRaw.status === 'error'
                  ? actionRaw.status
                  : 'pending',
              result_note: typeof actionRaw.result_note === 'string' ? actionRaw.result_note : '',
            }
          : null,
        document_ref: docRaw
          ? {
              id: String(docRaw.id ?? ''),
              title: String(docRaw.title ?? 'Document'),
              subtitle: typeof docRaw.subtitle === 'string' ? docRaw.subtitle : '',
              category: (typeof docRaw.category === 'string' ? docRaw.category : 'autre') as AiDocCategory,
              class_name: typeof docRaw.class_name === 'string' ? docRaw.class_name : '',
              subject: typeof docRaw.subject === 'string' ? docRaw.subject : '',
            }
          : null,
      };
    });

  return {
    id,
    owner_id: String(data.owner_id ?? 'admin'),
    title: String(data.title ?? 'Discussion'),
    messages,
    created_at: timestampToIso(data.created_at),
    updated_at: timestampToIso(data.updated_at),
  };
}

function mapDocumentDoc(id: string, data: Record<string, unknown>): AdminAiDocument {
  return {
    id,
    owner_id: String(data.owner_id ?? 'admin'),
    thread_id: typeof data.thread_id === 'string' ? data.thread_id : null,
    title: String(data.title ?? 'Document'),
    subtitle: typeof data.subtitle === 'string' ? data.subtitle : '',
    category: (typeof data.category === 'string' ? data.category : 'autre') as AiDocCategory,
    class_name: typeof data.class_name === 'string' ? data.class_name : '',
    subject: typeof data.subject === 'string' ? data.subject : '',
    content_markdown: String(data.content_markdown ?? ''),
    created_at: timestampToIso(data.created_at),
    updated_at: timestampToIso(data.updated_at),
  };
}

const LOCAL_THREADS_KEY = 'csse_admin_ai_threads_v1';
const LOCAL_DOCS_KEY = 'csse_admin_ai_docs_v1';

function readLocalList<T>(key: string): T[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocalList<T>(key: string, items: T[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    /* ignore storage quota errors */
  }
}

export async function fetchAdminAiThreads(): Promise<AdminAiThread[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'admin_ai_threads'), where('owner_id', '==', 'admin'), limit(50)),
    );
    const list = snap.docs
      .map((d) => mapThreadDoc(d.id, d.data()))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    writeLocalList(LOCAL_THREADS_KEY, list);
    return list;
  } catch {
    return readLocalList<AdminAiThread>(LOCAL_THREADS_KEY)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }
}

export async function saveAdminAiThread(params: {
  id?: string;
  title: string;
  messages: AiChatMessage[];
  isNew?: boolean;
}): Promise<string> {
  const threadId = params.id || generateId('thr');
  const title = params.title.trim().replace(/\s+/g, ' ').slice(0, 160) || 'Discussion';
  const payload = serializeMessagesForFirestore(params.messages);
  const nowIso = new Date().toISOString();
  const localList = readLocalList<AdminAiThread>(LOCAL_THREADS_KEY);
  const existing = localList.find((t) => t.id === threadId);
  const nextLocal: AdminAiThread = {
    id: threadId,
    owner_id: 'admin',
    title: existing?.title || title,
    messages: params.messages.slice(-60),
    created_at: existing?.created_at || nowIso,
    updated_at: nowIso,
  };
  writeLocalList(LOCAL_THREADS_KEY, [nextLocal, ...localList.filter((t) => t.id !== threadId)].slice(0, 50));

  try {
    const ref = doc(db, 'admin_ai_threads', threadId);
    if (params.isNew || !params.id) {
      await setDoc(ref, {
        owner_id: 'admin',
        title,
        messages: payload,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          owner_id: 'admin',
          title,
          messages: payload,
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch {
    /* conservé localement sans erreur visible */
  }
  return threadId;
}

export async function deleteAdminAiThread(threadId: string): Promise<void> {
  writeLocalList(
    LOCAL_THREADS_KEY,
    readLocalList<AdminAiThread>(LOCAL_THREADS_KEY).filter((t) => t.id !== threadId),
  );
  try {
    await deleteDoc(doc(db, 'admin_ai_threads', threadId));
  } catch {
    /* supprimé localement sans erreur visible */
  }
}

export async function fetchAdminAiDocuments(): Promise<AdminAiDocument[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'admin_ai_documents'), where('owner_id', '==', 'admin'), limit(60)),
    );
    const list = snap.docs
      .map((d) => mapDocumentDoc(d.id, d.data()))
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    writeLocalList(LOCAL_DOCS_KEY, list);
    return list;
  } catch {
    return readLocalList<AdminAiDocument>(LOCAL_DOCS_KEY)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }
}

export async function saveAdminAiDocument(params: {
  id?: string;
  threadId: string | null;
  title: string;
  subtitle?: string;
  category: AiDocCategory;
  class_name?: string;
  subject?: string;
  content_markdown: string;
  isNew?: boolean;
}): Promise<AdminAiDocument> {
  const docId = params.id || generateId('doc');
  const title = params.title.trim().slice(0, 200) || 'Document';
  const subtitle = (params.subtitle ?? '').trim().slice(0, 240);
  const className = (params.class_name ?? '').trim().slice(0, 80);
  const subject = (params.subject ?? '').trim().slice(0, 80);
  const content = params.content_markdown.trim().slice(0, 40_000);
  const nowIso = new Date().toISOString();

  const savedDoc: AdminAiDocument = {
    id: docId,
    owner_id: 'admin',
    thread_id: params.threadId || null,
    title,
    subtitle,
    category: params.category,
    class_name: className,
    subject,
    content_markdown: content,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const localDocs = readLocalList<AdminAiDocument>(LOCAL_DOCS_KEY);
  const existing = localDocs.find((d) => d.id === docId);
  if (existing) savedDoc.created_at = existing.created_at;
  writeLocalList(LOCAL_DOCS_KEY, [savedDoc, ...localDocs.filter((d) => d.id !== docId)].slice(0, 60));

  try {
    const ref = doc(db, 'admin_ai_documents', docId);
    if (params.isNew || !params.id) {
      await setDoc(ref, {
        owner_id: 'admin',
        thread_id: params.threadId || null,
        title,
        subtitle: subtitle || null,
        category: params.category,
        class_name: className || null,
        subject: subject || null,
        content_markdown: content,
        created_at: serverTimestamp(),
        updated_at: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          owner_id: 'admin',
          thread_id: params.threadId || null,
          title,
          subtitle: subtitle || null,
          category: params.category,
          class_name: className || null,
          subject: subject || null,
          content_markdown: content,
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch {
    /* conservé localement sans erreur visible */
  }
  return savedDoc;
}

export async function deleteAdminAiDocument(docId: string): Promise<void> {
  writeLocalList(
    LOCAL_DOCS_KEY,
    readLocalList<AdminAiDocument>(LOCAL_DOCS_KEY).filter((d) => d.id !== docId),
  );
  try {
    await deleteDoc(doc(db, 'admin_ai_documents', docId));
  } catch {
    /* supprimé localement sans erreur visible */
  }
}

export type AiReasoningMode = 'medium' | 'max';

export async function callAdminAiAgent(params: {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  schoolContext: AiAgentSchoolContext;
  reasoning?: AiReasoningMode;
}): Promise<AiAgentServerResponse> {
  const response = await fetch('/api/ai/admin-agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      role: 'admin',
      reasoning: params.reasoning === 'max' ? 'max' : 'medium',
      messages: params.messages.slice(-14),
      schoolContext: params.schoolContext,
    }),
  });

  const payload = (await response.json().catch(() => null)) as
    | (AiAgentServerResponse & { error?: string })
    | null;

  if (!response.ok || !payload) {
    throw new Error(payload?.error || 'Impossible de joindre l’assistant IA. Réessayez.');
  }

  return payload;
}

function nextSeq(profiles: Profile[], prefix: 'ETU' | 'ENS'): number {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let maxSeq = profiles.length;
  for (const item of profiles) {
    const raw = (item.identifiant ?? identifierOf(item.email)).trim().toUpperCase();
    const match = pattern.exec(raw);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value) && value > maxSeq) maxSeq = value;
    }
  }
  return maxSeq + 1;
}

/**
 * Executes an AI-proposed administrative task.
 * MUST ONLY be called after explicit admin confirmation AND verifyAdminPassword() succeeds.
 */
export async function executeAiProposedAction(params: {
  action: AiProposedAction;
  adminId: string;
  classes: ClassInfo[];
  subjects: Subject[];
  classSubjectsMap: ClassSubjectsMap;
  students: Profile[];
  teachers: Profile[];
}): Promise<string> {
  const { action, adminId, classes, subjects, classSubjectsMap, students, teachers } = params;

  switch (action.type) {
    case 'create_class': {
      const cleanName = (action.class_name ?? '').trim();
      if (cleanName.length < 2) throw new Error('Nom de classe manquant ou trop court.');
      if (classes.some((c) => normalizeLookup(c.name) === normalizeLookup(cleanName))) {
        throw new Error(`La classe « ${cleanName} » existe déjà.`);
      }
      await createClassInDb(cleanName);
      return `Classe « ${cleanName} » créée avec succès.`;
    }

    case 'delete_class': {
      const targetName = normalizeLookup(action.class_name ?? '');
      const cls = classes.find((c) => normalizeLookup(c.name) === targetName);
      if (!cls) throw new Error(`Classe « ${action.class_name ?? ''} » introuvable.`);
      await deleteClassFromDb(cls.id);
      return `Classe « ${cls.name} » supprimée.`;
    }

    case 'create_subject': {
      const cleanName = (action.subject_name ?? '').trim();
      if (cleanName.length < 2) throw new Error('Nom de matière manquant ou trop court.');
      if (subjects.some((s) => normalizeLookup(s.name) === normalizeLookup(cleanName))) {
        throw new Error(`La matière « ${cleanName} » existe déjà.`);
      }
      await createSubjectInDb(cleanName);
      return `Matière « ${cleanName} » ajoutée.`;
    }

    case 'delete_subject': {
      const targetName = normalizeLookup(action.subject_name ?? '');
      const subj = subjects.find((s) => normalizeLookup(s.name) === targetName);
      if (!subj) throw new Error(`Matière « ${action.subject_name ?? ''} » introuvable.`);
      await deleteSubjectInDb(subj.id, subj.name);
      return `Matière « ${subj.name} » supprimée.`;
    }

    case 'set_class_subjects': {
      const targetName = normalizeLookup(action.class_name ?? '');
      const cls = classes.find((c) => normalizeLookup(c.name) === targetName);
      if (!cls) throw new Error(`Classe « ${action.class_name ?? ''} » introuvable.`);
      const requested = (action.subjects ?? []).map((s) => s.trim()).filter(Boolean);
      const valid = requested.length > 0 ? requested : (classSubjectsMap[cls.id] ?? []);
      const saved = await saveClassSubjects(cls.id, valid);
      return `Matières de « ${cls.name} » mises à jour (${saved.length}).`;
    }

    case 'create_student': {
      const fullName = (action.full_name ?? '').trim();
      if (fullName.length < 2) throw new Error('Nom complet de l’élève manquant.');
      const cls = action.class_name
        ? classes.find((c) => normalizeLookup(c.name) === normalizeLookup(action.class_name ?? ''))
        : null;
      if (!cls) throw new Error(`Classe « ${action.class_name ?? ''} » introuvable pour cet élève.`);
      let seq = nextSeq(students, 'ETU');
      let identifiant = `ETU-${String(seq).padStart(4, '0')}`;
      for (let i = 0; i < 50; i++) {
        if (!(await isIdentifierTaken(identifiant))) break;
        seq += 1;
        identifiant = `ETU-${String(seq).padStart(4, '0')}`;
      }
      await createSchoolAccountInDb({
        identifiant,
        password: DEFAULT_STUDENT_PASSWORD,
        role: 'student',
        fullName,
        classId: cls.id,
        track: action.track === 'renforcement' ? 'renforcement' : 'ecole',
        subject: null,
      });
      return `Élève « ${fullName} » créé (identifiant ${identifiant}, mot de passe initial ${DEFAULT_STUDENT_PASSWORD}).`;
    }

    case 'create_teacher': {
      const fullName = (action.full_name ?? '').trim();
      if (fullName.length < 2) throw new Error('Nom complet du professeur manquant.');
      let seq = nextSeq(teachers, 'ENS');
      let identifiant = `ENS-${String(seq).padStart(4, '0')}`;
      for (let i = 0; i < 50; i++) {
        if (!(await isIdentifierTaken(identifiant))) break;
        seq += 1;
        identifiant = `ENS-${String(seq).padStart(4, '0')}`;
      }
      const password = generateUniquePassword();
      await createSchoolAccountInDb({
        identifiant,
        password,
        role: 'teacher',
        fullName,
        classId: null,
        track: null,
        subject: action.subject_name?.trim() || null,
      });
      return `Professeur « ${fullName} » créé (identifiant ${identifiant}, mot de passe ${password}).`;
    }

    case 'assign_teacher_class': {
      const tName = normalizeLookup(action.teacher_name ?? action.full_name ?? '');
      const teacher = teachers.find((t) => normalizeLookup(t.full_name).includes(tName) && tName.length > 0);
      if (!teacher) throw new Error(`Professeur « ${action.teacher_name ?? ''} » introuvable.`);
      const cls = classes.find((c) => normalizeLookup(c.name) === normalizeLookup(action.class_name ?? ''));
      if (!cls) throw new Error(`Classe « ${action.class_name ?? ''} » introuvable.`);
      const track = action.track === 'renforcement' ? 'renforcement' : 'ecole';
      const existingSnap = await getDocs(
        query(
          collection(db, 'teacher_class_assignments'),
          where('teacher_id', '==', teacher.id),
          limit(100),
        ),
      );
      const alreadyExists = existingSnap.docs.some((d) => {
        const data = d.data();
        return data.class_id === cls.id && (data.track ?? 'ecole') === track;
      });
      if (!alreadyExists) {
        await addDoc(collection(db, 'teacher_class_assignments'), {
          teacher_id: teacher.id,
          class_id: cls.id,
          track,
          created_at: serverTimestamp(),
        });
      }
      return `${teacher.full_name} affilié(e) à ${cls.name} (${track === 'renforcement' ? 'Avancé' : 'Cours'}).`;
    }

    case 'create_announcement': {
      const title = (action.title ?? '').trim().slice(0, 200);
      const body = (action.body ?? '').trim().slice(0, 10000);
      if (!title || !body) throw new Error('Titre ou contenu de l’annonce manquant.');
      await addDoc(collection(db, 'announcements'), {
        author_id: adminId,
        title,
        body,
        created_at: serverTimestamp(),
      });
      return `Annonce « ${title} » publiée.`;
    }

    default:
      throw new Error('Action non prise en charge.');
  }
}
