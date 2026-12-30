import { supabase } from '@/lib/supabase';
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

export function subscribeMailbox(
  userId: string,
  onData: (received: MailMessage[], sent: MailMessage[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  let active = true;
  const pull = async (): Promise<void> => {
    const [recRes, sntRes] = await Promise.all([
      supabase
        .from('mail_messages')
        .select('*')
        .eq('to_id', userId)
        .eq('deleted_by_recipient', false)
        .order('created_at', { ascending: false }),
      supabase
        .from('mail_messages')
        .select('*')
        .eq('from_id', userId)
        .eq('deleted_by_sender', false)
        .order('created_at', { ascending: false }),
    ]);
    if (recRes.error || sntRes.error) {
      onError?.(recRes.error ?? sntRes.error);
      return;
    }
    if (active) {
      onData((recRes.data ?? []) as MailMessage[], (sntRes.data ?? []) as MailMessage[]);
    }
  };

  void pull();

  const channel = supabase
    .channel(`mail-sync-${userId}-${Math.random().toString(36).slice(2, 6)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'mail_messages' }, () => {
      void pull();
    })
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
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
  if (!isMailRole(params.from.role)) throw new Error('Rôle non autorisé.');

  const id = crypto.randomUUID();
  const { error } = await supabase.from('mail_messages').insert({
    id,
    thread_id: params.threadId?.trim() || newMailThreadId(),
    from_id: params.from.id,
    from_name: params.from.full_name,
    from_role: params.from.role,
    to_id: params.to.id,
    to_name: params.to.full_name,
    to_role: params.to.role,
    subject,
    body,
    priority,
  });
  if (error) throw new Error(error.message);
  return id;
}

export async function sendMailToRecipients(params: {
  from: Pick<Profile, 'id' | 'full_name' | 'role'>;
  recipients: Array<Pick<MailRecipient, 'id' | 'full_name' | 'role'>>;
  subject: string;
  body: string;
  priority?: MailPriority;
}): Promise<number> {
  if (params.recipients.length === 0) throw new Error('Sélectionnez au moins un destinataire.');
  if (!isMailRole(params.from.role)) throw new Error('Rôle non autorisé.');
  const subject = params.subject.trim().slice(0, 160);
  const body = params.body.trim().slice(0, 4000);
  const priority: MailPriority = normalizePriority(params.priority);

  const unique = new Map<string, Pick<MailRecipient, 'id' | 'full_name' | 'role'>>();
  for (const r of params.recipients) unique.set(r.id, r);
  const rows = [...unique.values()].map((to) => ({
    id: crypto.randomUUID(),
    thread_id: newMailThreadId(),
    from_id: params.from.id,
    from_name: params.from.full_name,
    from_role: params.from.role as MailRole,
    to_id: to.id,
    to_name: to.full_name,
    to_role: to.role,
    subject,
    body,
    priority,
  }));

  const { error } = await supabase.from('mail_messages').insert(rows);
  if (error) throw new Error(error.message);
  return rows.length;
}

export async function markMailRead(mailId: string): Promise<void> {
  await supabase.from('mail_messages').update({ read_by_recipient: true }).eq('id', mailId);
}

export async function softDeleteMail(mail: MailMessage, viewerId: string): Promise<void> {
  if (mail.from_id === viewerId) {
    await supabase.from('mail_messages').update({ deleted_by_sender: true }).eq('id', mail.id);
  }
  if (mail.to_id === viewerId) {
    await supabase.from('mail_messages').update({ deleted_by_recipient: true }).eq('id', mail.id);
  }
}

export async function fetchStudentMailRecipients(classId: string | null): Promise<MailRecipient[]> {
  const { data: admins } = await supabase.from('profiles').select('*').eq('role', 'admin');
  let teacherIds: string[] = [];
  if (classId) {
    const { data: assigns } = await supabase
      .from('teacher_class_assignments')
      .select('teacher_id')
      .eq('class_id', classId);
    teacherIds = (assigns ?? []).map((a: Record<string, unknown>) => String(a.teacher_id));
  }
  const { data: teachers } =
    teacherIds.length > 0
      ? await supabase.from('profiles').select('*').eq('role', 'teacher').in('id', teacherIds)
      : { data: [] };

  const seen = new Set<string>();
  const recipients: MailRecipient[] = [];
  for (const raw of [...(admins ?? []), ...(teachers ?? [])]) {
    const p = raw as Profile;
    if (seen.has(p.id)) continue;
    seen.add(p.id);
    recipients.push({
      id: p.id,
      full_name: p.full_name,
      role: p.role === 'admin' ? 'admin' : 'teacher',
      detail: p.role === 'admin' ? 'Administration' : (p.subject?.trim() || 'Professeur'),
      identifiant: p.identifiant,
      avatar: p.avatar ?? null,
    });
  }
  return recipients;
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
