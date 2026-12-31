import {
  addDoc,
  collection,
  db,
  doc,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  query,
  serverTimestamp,
  timestampToIso,
  updateDoc,
  where,
} from './firebase.js';
import {
  MAIL_PRIORITIES,
  mailPriorityLabel,
  normalizePriority,
  splitPersonName,
  lastNameOf,
  sortRecipientsByLastName,
} from './mailHelpers.js';

export {
  MAIL_PRIORITIES,
  mailPriorityLabel,
  splitPersonName,
  lastNameOf,
  sortRecipientsByLastName,
};

export function isMailRole(role) {
  return role === 'admin' || role === 'teacher' || role === 'student';
}

function toMailMessage(id, data) {
  return {
    id,
    thread_id: String(data.thread_id ?? id),
    from_id: String(data.from_id ?? ''),
    from_name: String(data.from_name ?? ''),
    from_role: data.from_role === 'admin' || data.from_role === 'teacher' ? data.from_role : 'student',
    to_id: String(data.to_id ?? ''),
    to_name: String(data.to_name ?? ''),
    to_role: data.to_role === 'admin' || data.to_role === 'teacher' ? data.to_role : 'student',
    subject: String(data.subject ?? ''),
    body: String(data.body ?? ''),
    priority: normalizePriority(data.priority),
    read_by_recipient: data.read_by_recipient === true,
    deleted_by_sender: data.deleted_by_sender === true,
    deleted_by_recipient: data.deleted_by_recipient === true,
    created_at: timestampToIso(data.created_at),
  };
}

export function mailReceivedQuery(userId) {
  return query(collection(db, 'mail_messages'), where('to_id', '==', userId), limit(150));
}

export function mailSentQuery(userId) {
  return query(collection(db, 'mail_messages'), where('from_id', '==', userId), limit(150));
}

export async function sendMailMessage(params) {
  const fromRole = isMailRole(params.from.role) ? params.from.role : 'student';
  const toRole = params.to.role;
  const threadId = (params.threadId?.trim() || newMailThreadId()).slice(0, 128);
  const subject = String(params.subject ?? '').trim().slice(0, 160);
  const body = String(params.body ?? '').trim().slice(0, 4000);
  const priority = normalizePriority(params.priority);

  if (!subject) throw new Error('Veuillez saisir un objet.');
  if (!body) throw new Error('Veuillez écrire un message.');

  try {
    const docRef = await addDoc(collection(db, 'mail_messages'), {
      thread_id: threadId,
      from_id: params.from.id,
      from_name: (String(params.from.full_name ?? '').trim() || 'Utilisateur').slice(0, 120),
      from_role: fromRole,
      to_id: params.to.id,
      to_name: (String(params.to.full_name ?? '').trim() || 'Destinataire').slice(0, 120),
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

export async function sendMailToRecipients(params) {
  if (!params.recipients || params.recipients.length === 0) {
    throw new Error('Sélectionnez au moins un destinataire.');
  }
  const unique = new Map();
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

export async function markMailRead(mailId) {
  try {
    await updateDoc(doc(db, 'mail_messages', mailId), {
      read_by_recipient: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `mail_messages/${mailId}`);
  }
}

export async function softDeleteMail(mail, viewerId) {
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

export function mapMailDocs(docs) {
  return docs
    .map((d) => toMailMessage(d.id, d.data()))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function fetchStudentMailRecipients(classId) {
  try {
    const [adminSnap, assignmentsSnap] = await Promise.all([
      getDocs(query(collection(db, 'profiles'), where('role', '==', 'admin'), limit(5))),
      classId
        ? getDocs(query(collection(db, 'teacher_class_assignments'), where('class_id', '==', classId), limit(50)))
        : Promise.resolve(null),
    ]);

    const assignedTeacherIds = new Set(
      assignmentsSnap ? assignmentsSnap.docs.map((d) => String(d.data().teacher_id ?? '')).filter(Boolean) : [],
    );

    const teacherSnap = assignedTeacherIds.size > 0
      ? await getDocs(query(collection(db, 'profiles'), where('role', '==', 'teacher'), limit(100)))
      : null;

    const recipients = [];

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
      const teachers = [];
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

export function newMailThreadId() {
  const raw = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function mailRoleLabel(role) {
  if (role === 'admin') return 'Administration';
  if (role === 'teacher') return 'Professeur';
  return 'Élève';
}

export function formatMailDate(iso) {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(date);
  }
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(date);
}

export async function fetchMailStatsForUser(profile) {
  if (!profile?.id) return { received: 0, sent: 0, unread: 0 };
  try {
    const [recSnap, sentSnap] = await Promise.all([
      getDocs(mailReceivedQuery(profile.id)),
      getDocs(mailSentQuery(profile.id)),
    ]);
    const rec = mapMailDocs(recSnap.docs).filter((m) => !m.deleted_by_recipient);
    const sent = mapMailDocs(sentSnap.docs).filter((m) => !m.deleted_by_sender);
    return {
      received: rec.length,
      sent: sent.length,
      unread: rec.filter((m) => !m.read_by_recipient).length,
    };
  } catch {
    return { received: 0, sent: 0, unread: 0 };
  }
}

