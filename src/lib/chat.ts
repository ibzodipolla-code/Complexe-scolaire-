import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { removeSchoolFile } from '@/lib/storage';
import type { Profile } from '@/types';

/* ---------- Types ---------- */

export type ChatKind = 'text' | 'file' | 'voice';

export type ChatMessage = {
  id: string;
  from: string;
  name: string;
  to: string; // 'general' ou l'identifiant du destinataire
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

/* ---------- Conversations ---------- */

export function conversationKey(myId: string, otherId: string): string {
  if (otherId === GENERAL) return GENERAL;
  return [myId, otherId].sort().join('::');
}

export function messageInConversation(myId: string, conv: string, msg: ChatMessage): boolean {
  if (conv === GENERAL) return msg.to === GENERAL;
  const [a, b] = conv.split('::');
  return (
    (msg.from === a && msg.to === b) ||
    (msg.from === b && msg.to === a)
  );
}

/* ---------- Historique local ---------- */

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
    /* ignore quota errors */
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

const HIDDEN_PREFIX = 'csse-staff-chat-hidden';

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

/* ---------- Persistance Firestore ---------- */

export async function sendStaffMessage(msg: Omit<ChatMessage, 'id'>): Promise<string> {
  const safeName = (msg.name.trim() || 'Utilisateur').slice(0, 120);
  const payload: Record<string, unknown> = {
    from: msg.from,
    name: safeName,
    to: msg.to.slice(0, 128),
    kind: msg.kind,
    at: Number.isFinite(msg.at) ? msg.at : Date.now(),
  };
  if (msg.text !== undefined) payload.text = msg.text.slice(0, 4000);
  if (msg.path !== undefined) {
    let normalizedPath = msg.path.trim();
    if (normalizedPath.startsWith('data:')) {
      const comma = normalizedPath.indexOf(',');
      if (comma > 0) {
        normalizedPath = normalizedPath.slice(0, comma).toLowerCase() + normalizedPath.slice(comma);
      }
    }
    payload.path = normalizedPath;
  }
  if (msg.mimeType !== undefined) payload.mimeType = msg.mimeType.slice(0, 100);
  if (msg.fileName !== undefined) payload.fileName = msg.fileName.slice(0, 255);
  if (msg.duration !== undefined && Number.isFinite(msg.duration)) payload.duration = msg.duration;

  try {
    const docRef = await addDoc(collection(db, 'staff_messages'), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'staff_messages');
  }
}

export async function deleteStaffMessage(messageId: string, path?: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'staff_messages', messageId));
    if (path) {
      await removeSchoolFile(path).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `staff_messages/${messageId}`);
  }
}

export function staffMessagesQuery() {
  return query(collection(db, 'staff_messages'), where('at', '>=', 0), orderBy('at', 'desc'), limit(150));
}

/* ---------- Outils ---------- */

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
  try {
    const snap = await getDocs(
      query(collection(db, 'profiles'), where('role', 'in', ['teacher', 'admin']), limit(100)),
    );
    return snap.docs
      .filter((d) => {
        const data = d.data();
        if (data.role === 'admin' && d.id !== 'admin') return false;
        return true;
      })
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          full_name: String(data.full_name ?? ''),
          email: String(data.email ?? ''),
          identifiant: d.id === 'admin' ? 'admin' : typeof data.identifiant === 'string' ? data.identifiant : undefined,
          role: data.role as Profile['role'],
          class_id: (data.class_id as string | null) ?? null,
          track: (data.track as Profile['track']) ?? null,
          can_add_reinforcement: data.can_add_reinforcement === true,
          avatar: typeof data.avatar === 'string' ? data.avatar : null,
          subject: typeof data.subject === 'string' ? data.subject : null,
        };
      })
      .sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'profiles');
  }
}

export function newId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
