import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import type { Profile, Role } from '@/types';

import {
  MAIL_PRIORITIES,
  mailPriorityLabel,
  normalizePriority,
  splitPersonName,
  lastNameOf,
  sortRecipientsByLastName,
  type MailPriority,
  type MailRecipient,
  type MailRole,
} from './mailHelpers';

export {
  MAIL_PRIORITIES,
  mailPriorityLabel,
  splitPersonName,
  lastNameOf,
  sortRecipientsByLastName,
  type MailPriority,
  type MailRecipient,
  type MailRole,
};

export type MailMessage = {
  id: string;
  thread_id: string;
  from_id: string;
  from_name: string;
  from_role: MailRole;
  to_id: string;
  to_name: string;
  to_role: MailRole;
  subject: string;
  body: string;
  priority: MailPriority;
  read_by_recipient: boolean;
  deleted_by_sender: boolean;
  deleted_by_recipient: boolean;
  created_at: string;
};

export function isMailRole(role: Role): role is MailRole {
  return role === 'admin' || role === 'teacher' || role === 'student';
}

function toMailMessage(id: string, data: Record<string, unknown>): MailMessage {
  return {
    id,
    thread_id: String(data.thread_id ?? id),
    from_id: String(data.from_id ?? ''),
    from_name: String(data.from_name ?? ''),
    from_role: (data.from_role === 'admin' || data.from_role === 'teacher' ? data.from_role : 'student'),
    to_id: String(data.to_id ?? ''),
    to_name: String(data.to_name ?? ''),
    to_role: (data.to_role === 'admin' || data.to_role === 'teacher' ? data.to_role : 'student'),
    subject: String(data.subject ?? ''),
    body: String(data.body ?? ''),
    priority: normalizePriority(data.priority),
    read_by_recipient: data.read_by_recipient === true,
    deleted_by_sender: data.deleted_by_sender === true,
    deleted_by_recipient: data.deleted_by_recipient === true,
    created_at: timestampToIso(data.created_at),
  };
}

export function mailReceivedQuery(userId: string) {
  return query(collection(db, 'mail_messages'), where('to_id', '==', userId), limit(150));
}

export function mailSentQuery(userId: string) {
  return query(collection(db, 'mail_messages'), where('from_id', '==', userId), limit(150));
}

export async function sendMailMessage(params: {
  threadId?: string;
  from: Pick<Profile, 'id' | 'full_name' | 'role'>;
  to: Pick<MailRecipient, 'id' | 'full_name' | 'role'>;
  subject: string;
  body: string;
  priority?: MailPriority;
}): Promise<string> {
  const fromRole: MailRole = isMailRole(params.from.role) ? params.from.role : 'student';
  const toRole: MailRole = params.to.role;
  const threadId = (params.threadId?.trim() || newMailThreadId()).slice(0, 128);
  const subject = params.subject.trim().slice(0, 160);
  const body = params.body.trim().slice(0, 4000);
  const priority: MailPriority = normalizePriority(params.priority);

  if (!subject) throw new Error('Veuillez saisir un objet.');
  if (!body) throw new Error('Veuillez écrire un message.');

  try {
    const docRef = await addDoc(collection(db, 'mail_messages'), {
      thread_id: threadId,
      from_id: params.from.id,
      from_name: (params.from.full_name.trim() || 'Utilisateur').slice(0, 120),
      from_role: fromRole,
      to_id: params.to.id,
      to_name: (params.to.full_name.trim() || 'Destinataire').slice(0, 120),
      to_role: toRole,
      subject,
      body,
      priority,
      read_by_recipient: false,
      deleted_by_sender: false,
      deleted_by_recipient: false,
      created_at: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'mail_messages');
  }
}

export async function sendMailToRecipients(params: {
  from: Pick<Profile, 'id' | 'full_name' | 'role'>;
  recipients: Array<Pick<MailRecipient, 'id' | 'full_name' | 'role'>>;
  subject: string;
  body: string;
  priority?: MailPriority;
}): Promise<number> {
  if (params.recipients.length === 0) {
    throw new Error('Sélectionnez au moins un destinataire.');
  }
  const unique = new Map<string, Pick<MailRecipient, 'id' | 'full_name' | 'role'>>();
  for (const r of params.recipients) unique.set(r.id, r);
  const targets = [...unique.values()];
  await Promise.all(
    targets.map((to) =>
      sendMailMessage({
        from: params.from,
        to,
        subject: params.subject,
        body: params.body,
        priority: params.priority,
      }),
    ),
  );
  return targets.length;
}

export async function markMailRead(mailId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'mail_messages', mailId), {
      read_by_recipient: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mail_messages/${mailId}`);
  }
}

export async function softDeleteMail(mail: MailMessage, viewerId: string): Promise<void> {
  const isSender = mail.from_id === viewerId;
  const isRecipient = mail.to_id === viewerId;
  if (!isSender && !isRecipient) return;
  try {
    await updateDoc(doc(db, 'mail_messages', mail.id), {
      ...(isSender ? { deleted_by_sender: true } : {}),
      ...(isRecipient ? { deleted_by_recipient: true } : {}),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mail_messages/${mail.id}`);
  }
}

export function mapMailDocs(docs: Array<{ id: string; data: () => Record<string, unknown> }>): MailMessage[] {
  return docs
    .map((d) => toMailMessage(d.id, d.data()))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function fetchStudentMailRecipients(classId: string | null): Promise<MailRecipient[]> {
  try {
    const [adminSnap, assignmentsSnap] = await Promise.all([
      getDocs(query(collection(db, 'profiles'), where('role', '==', 'admin'), limit(5))),
      classId
        ? getDocs(query(collection(db, 'teacher_class_assignments'), where('class_id', '==', classId), limit(50)))
        : Promise.resolve(null),
    ]);

    const assignedTeacherIds = new Set<string>(
      assignmentsSnap ? assignmentsSnap.docs.map((d) => String(d.data().teacher_id ?? '')).filter(Boolean) : [],
    );

    const teacherSnap = assignedTeacherIds.size > 0
      ? await getDocs(query(collection(db, 'profiles'), where('role', '==', 'teacher'), limit(100)))
      : null;

    const recipients: MailRecipient[] = [];

    for (const d of adminSnap.docs) {
      if (d.id !== 'admin') continue;
      const data = d.data();
      recipients.push({
        id: d.id,
        full_name: String(data.full_name ?? 'Administration'),
        role: 'admin',
        detail: 'Administration',
        avatar: typeof data.avatar === 'string' ? data.avatar : null,
      });
    }

    if (teacherSnap) {
      const teachers: MailRecipient[] = [];
      for (const d of teacherSnap.docs) {
        if (!assignedTeacherIds.has(d.id)) continue;
        const data = d.data();
        teachers.push({
          id: d.id,
          full_name: String(data.full_name ?? 'Professeur'),
          role: 'teacher',
          detail: typeof data.subject === 'string' && data.subject.trim() ? data.subject.trim() : 'Professeur',
          avatar: typeof data.avatar === 'string' ? data.avatar : null,
        });
      }
      teachers.sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
      recipients.push(...teachers);
    }

    return recipients;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export function newMailThreadId(): string {
  const raw = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function mailRoleLabel(role: MailRole): string {
  if (role === 'admin') return 'Administration';
  if (role === 'teacher') return 'Professeur';
  return 'Élève';
}

export function formatMailDate(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(date);
  }
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(date);
}
