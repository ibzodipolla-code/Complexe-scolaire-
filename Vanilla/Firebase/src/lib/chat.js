import {
  addDoc,
  collection,
  db,
  deleteDoc,
  doc,
  getDocs,
  handleFirestoreError,
  limit,
  OperationType,
  orderBy,
  query,
  where,
} from './firebase.js';
import { removeSchoolFile } from './storage.js';

export const GENERAL = 'general';

const HISTORY_PREFIX = 'csse-staff-chat-v2';
const UNREAD_PREFIX = 'csse-staff-chat-unread';
const HIDDEN_PREFIX = 'csse-staff-chat-hidden';
const HISTORY_LIMIT = 500;

export function conversationKey(myId, otherId) {
  if (otherId === GENERAL) return GENERAL;
  return [myId, otherId].sort().join('::');
}

export function messageInConversation(myId, conv, msg) {
  if (conv === GENERAL) return msg.to === GENERAL;
  const [a, b] = conv.split('::');
  return (
    (msg.from === a && msg.to === b) ||
    (msg.from === b && msg.to === a)
  );
}

export function loadHistory(userId) {
  try {
    const raw = window.localStorage.getItem(`${HISTORY_PREFIX}-${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(userId, messages) {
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

export function loadUnread(userId) {
  try {
    const raw = window.localStorage.getItem(`${UNREAD_PREFIX}-${userId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveUnread(userId, state) {
  try {
    window.localStorage.setItem(`${UNREAD_PREFIX}-${userId}`, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function loadHiddenIds(userId) {
  try {
    const raw = window.localStorage.getItem(`${HIDDEN_PREFIX}-${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveHiddenIds(userId, ids) {
  try {
    window.localStorage.setItem(`${HIDDEN_PREFIX}-${userId}`, JSON.stringify(ids.slice(-1000)));
  } catch {
    /* ignore */
  }
}

export async function sendStaffMessage(msg) {
  const safeName = (String(msg.name ?? '').trim() || 'Utilisateur').slice(0, 120);
  const payload = {
    from: msg.from,
    name: safeName,
    to: String(msg.to ?? GENERAL).slice(0, 128),
    kind: msg.kind,
    at: Number.isFinite(msg.at) ? msg.at : Date.now(),
  };
  if (msg.text !== undefined) payload.text = String(msg.text).slice(0, 4000);
  if (msg.path !== undefined) {
    let normalizedPath = String(msg.path).trim();
    if (normalizedPath.startsWith('data:')) {
      const comma = normalizedPath.indexOf(',');
      if (comma > 0) {
        normalizedPath = normalizedPath.slice(0, comma).toLowerCase() + normalizedPath.slice(comma);
      }
    }
    payload.path = normalizedPath;
  }
  if (msg.mimeType !== undefined) payload.mimeType = String(msg.mimeType).slice(0, 100);
  if (msg.fileName !== undefined) payload.fileName = String(msg.fileName).slice(0, 255);
  if (msg.duration !== undefined && Number.isFinite(msg.duration)) payload.duration = msg.duration;

  try {
    const docRef = await addDoc(collection(db, 'staff_messages'), payload);
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'staff_messages');
  }
}

export async function deleteStaffMessage(messageId, path) {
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

export function formatClock(at) {
  return new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
}

export function formatDayLabel(at) {
  const date = new Date(at);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(date, today)) return 'Aujourd’hui';
  if (same(date, yesterday)) return 'Hier';
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(date);
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function fileLabel(msg) {
  const name = msg.fileName ?? 'Fichier';
  if (name.length <= 24) return name;
  return `${name.slice(0, 21)}…`;
}

export async function fetchStaff() {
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
          role: data.role,
          class_id: data.class_id ?? null,
          track: data.track ?? null,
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

export function newId() {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
