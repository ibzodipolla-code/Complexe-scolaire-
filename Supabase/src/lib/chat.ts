import { removeSchoolFile } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types';

export type ChatKind = 'text' | 'file' | 'voice';

export type ChatMessage = {
  id: string;
  from: string;
  name: string;
  to: string;
  kind: ChatKind;
  text?: string;
  path?: string;
  mimeType?: string;
  fileName?: string;
  duration?: number;
  at: number;
};

export const GENERAL = 'general';

const HISTORY_PREFIX = 'csse-staff-chat-v2';
const UNREAD_PREFIX = 'csse-staff-chat-unread';
const HISTORY_LIMIT = 500;
const HIDDEN_PREFIX = 'csse-staff-chat-hidden';

export function conversationKey(myId: string, otherId: string): string {
  if (otherId === GENERAL) return GENERAL;
  return [myId, otherId].sort().join('::');
}

export function messageInConversation(myId: string, conv: string, msg: ChatMessage): boolean {
  if (conv === GENERAL) return msg.to === GENERAL;
  const [a, b] = conv.split('::');
  return (msg.from === a && msg.to === b) || (msg.from === b && msg.to === a);
}

export function loadHistory(userId: string): ChatMessage[] {
  try {
    const raw = window.localStorage.getItem(`${HISTORY_PREFIX}-${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ChatMessage[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(userId: string, messages: ChatMessage[]): void {
  const trimmed = messages.slice(-HISTORY_LIMIT).map((msg) => {
    if (msg.path && msg.path.startsWith('data:') && msg.path.length > 8_000) {
      return { ...msg, path: undefined };
    }
    return msg;
  });
  try {
    window.localStorage.setItem(`${HISTORY_PREFIX}-${userId}`, JSON.stringify(trimmed));
  } catch {
    /* ignore */
  }
}

export function loadUnread(userId: string): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(`${UNREAD_PREFIX}-${userId}`);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function saveUnread(userId: string, state: Record<string, number>): void {
  try {
    window.localStorage.setItem(`${UNREAD_PREFIX}-${userId}`, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function loadHiddenIds(userId: string): string[] {
  try {
    const raw = window.localStorage.getItem(`${HIDDEN_PREFIX}-${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveHiddenIds(userId: string, ids: string[]): void {
  try {
    window.localStorage.setItem(`${HIDDEN_PREFIX}-${userId}`, JSON.stringify(ids.slice(-1000)));
  } catch {
    /* ignore */
  }
}

function mapRow(r: Record<string, unknown>): ChatMessage {
  return {
    id: String(r.id),
    from: String(r.sender_id),
    name: String(r.sender_name),
    to: String(r.recipient),
    kind: String(r.kind) as ChatKind,
    text: r.text ? String(r.text) : undefined,
    path: r.path ? String(r.path) : undefined,
    mimeType: r.mime_type ? String(r.mime_type) : undefined,
    fileName: r.file_name ? String(r.file_name) : undefined,
    duration: r.duration !== null && r.duration !== undefined ? Number(r.duration) : undefined,
    at: Number(r.sent_at),
  };
}

export async function sendStaffMessage(msg: Omit<ChatMessage, 'id'>): Promise<string> {
  const id = newId();
  const safeName = (msg.name.trim() || 'Utilisateur').slice(0, 120);
  const { error } = await supabase.from('staff_messages').insert({
    id,
    sender_id: msg.from,
    sender_name: safeName,
    recipient: msg.to.slice(0, 128),
    kind: msg.kind,
    text: msg.text !== undefined ? msg.text.slice(0, 4000) : null,
    path: msg.path ?? null,
    mime_type: msg.mimeType ? msg.mimeType.slice(0, 100) : null,
    file_name: msg.fileName ? msg.fileName.slice(0, 255) : null,
    duration: msg.duration !== undefined && Number.isFinite(msg.duration) ? msg.duration : null,
    sent_at: Number.isFinite(msg.at) ? Math.trunc(msg.at) : Date.now(),
  });
  if (error) throw new Error(error.message);
  return id;
}

export async function deleteStaffMessage(messageId: string, path?: string): Promise<void> {
  await supabase.from('staff_messages').delete().eq('id', messageId);
  if (path) await removeSchoolFile(path).catch(() => undefined);
}

export function subscribeStaffMessages(
  onMessages: (rows: ChatMessage[]) => void,
  onError?: (err: unknown) => void,
): () => void {
  let active = true;
  const pull = async (): Promise<void> => {
    const { data, error } = await supabase.from('staff_messages').select('*').order('sent_at', { ascending: true });
    if (error) {
      onError?.(error);
      return;
    }
    if (active && data) {
      onMessages(data.map((r: Record<string, unknown>) => mapRow(r)));
    }
  };

  void pull();

  const channel = supabase
    .channel(`staff-messages-${Math.random().toString(36).slice(2, 8)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'staff_messages' }, () => {
      void pull();
    })
    .subscribe();

  return () => {
    active = false;
    void supabase.removeChannel(channel);
  };
}

export function formatClock(at: number): string {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
}

export function formatDayLabel(at: number): string {
  const date = new Date(at);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  const same = (a: Date, b: Date): boolean => a.toDateString() === b.toDateString();
  if (same(date, today)) return 'Aujourd’hui';
  if (same(date, yesterday)) return 'Hier';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(date);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function fileLabel(msg: ChatMessage): string {
  const name = msg.fileName ?? 'Fichier';
  if (name.length <= 24) return name;
  return `${name.slice(0, 21)}…`;
}

export async function fetchStaff(): Promise<Profile[]> {
  const { data } = await supabase
    .from('profiles')
    .select('id, full_name, email, identifiant, role, class_id, track, can_add_reinforcement, avatar, subject')
    .in('role', ['admin', 'teacher', 'surveillant'])
    .order('full_name', { ascending: true });
  return (data ?? []) as Profile[];
}

export function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
