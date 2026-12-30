import { apiFetch } from '@/lib/api';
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

const mailSyncListeners = new Set<() => void>();
function triggerMailSync(): void {
  for (const listener of mailSyncListeners) {
    listener();
  }
}

export function isMailRole(role: Role): role is MailRole {
  return role === 'admin' || role === 'teacher' || role === 'student';
}

export function subscribeMailbox(
  userId: string,
  onData: (received: MailMessage[], sent: MailMessage[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  void userId;
  let active = true;
  const pull = async (): Promise<void> => {
    try {
      const res = await apiFetch<{ received: MailMessage[]; sent: MailMessage[] }>('/api/mail');
      if (active) {
        onData(
          res.received.sort((a, b) => b.created_at.localeCompare(a.created_at)),
          res.sent.sort((a, b) => b.created_at.localeCompare(a.created_at)),
        );
      }
    } catch (err) {
      onError?.(err);
    }
  };
  void pull();
  const timer = window.setInterval(() => {
    void pull();
  }, 2500);
  const onSync = (): void => {
    void pull();
  };
  mailSyncListeners.add(onSync);
  return () => {
    active = false;
    window.clearInterval(timer);
    mailSyncListeners.delete(onSync);
  };
}

export async function sendMailMessage(params: {
  threadId?: string;
  from: Pick<Profile, 'id' | 'full_name' | 'role'>;
  to: Pick<MailRecipient, 'id' | 'full_name' | 'role'>;
  subject: string;
  body: string;
  priority?: MailPriority;
}): Promise<string> {
  const subject = params.subject.trim().slice(0, 160);
  const body = params.body.trim().slice(0, 4000);
  const priority: MailPriority = normalizePriority(params.priority);

  if (!subject) throw new Error('Veuillez saisir un objet.');
  if (!body) throw new Error('Veuillez écrire un message.');

  const res = await apiFetch<{ id: string }>('/api/mail', {
    method: 'POST',
    body: JSON.stringify({
      threadId: params.threadId?.trim() || newMailThreadId(),
      toId: params.to.id,
      subject,
      body,
      priority,
    }),
  });
  triggerMailSync();
  return res.id;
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
  const uniqueIds = [...new Set(params.recipients.map((r) => r.id))];
  const res = await apiFetch<{ sentCount: number }>('/api/mail/batch', {
    method: 'POST',
    body: JSON.stringify({
      recipientIds: uniqueIds,
      subject: params.subject.trim().slice(0, 160),
      body: params.body.trim().slice(0, 4000),
      priority: normalizePriority(params.priority),
    }),
  });
  triggerMailSync();
  return res.sentCount;
}

export async function markMailRead(mailId: string): Promise<void> {
  await apiFetch(`/api/mail/${encodeURIComponent(mailId)}/read`, { method: 'PATCH' });
  triggerMailSync();
}

export async function softDeleteMail(mail: MailMessage, viewerId: string): Promise<void> {
  if (mail.from_id !== viewerId && mail.to_id !== viewerId) return;
  await apiFetch(`/api/mail/${encodeURIComponent(mail.id)}`, { method: 'DELETE' });
  triggerMailSync();
}

export async function fetchStudentMailRecipients(classId: string | null): Promise<MailRecipient[]> {
  void classId;
  const res = await apiFetch<{ recipients: MailRecipient[] }>('/api/mail/student-recipients');
  return res.recipients;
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
