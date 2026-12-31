/**
 * Base de données PostgreSQL pour Vanilla PostgreSQL
 */

const STORAGE_KEY = 'csse_vanilla_postgres_db_v1';
const SESSION_KEY = 'csse_vanilla_postgres_session_v1';

const initialDb = {
  users: [
    { id: 'u1', email: 'dir@csse-sada.sn', role: 'admin', fullName: 'Mme Ndiaye (Direction - PostgreSQL)', avatar: '/logos/admin/01.webp' },
    { id: 'u2', email: 'prof.diallo@csse-sada.sn', role: 'teacher', fullName: 'M. Diallo (Maths)', avatar: '/logos/teacher/01.webp' },
    { id: 'u3', email: 'eleve.fall@csse-sada.sn', role: 'student', fullName: 'Aissatou Fall (3e A)', avatar: '/logos/student/01.webp' }
  ],
  announcements: [{ id: 'a1', title: 'Rentrée PostgreSQL', content: 'Base de données PostgreSQL connectée.', date: '2026-01-05', author: 'Direction' }],
  grades: [{ id: 'g1', studentId: 'u3', studentName: 'Aissatou Fall', subject: 'Mathématiques', grade: 17, max: 20, coefficient: 3, term: 'Trimestre 1', feedback: 'Très bon niveau.' }],
  attendance: [{ id: 'att1', studentId: 'u3', studentName: 'Aissatou Fall', date: '2026-01-02', status: 'present', justification: '' }],
  messages: [{ id: 'm1', fromId: 'u2', fromName: 'M. Diallo', toId: 'u3', toName: 'Aissatou Fall', content: 'Bienvenue sur PostgreSQL.', date: new Date().toISOString() }],
  documents: [{ id: 'doc1', title: 'Règlement PostgreSQL', type: 'PDF', date: '2025-09-01', size: '1.2 Mo', url: '#' }],
  submissions: [{ id: 'sub1', studentId: 'u3', studentName: 'Aissatou Fall', title: 'DM1', subject: 'Mathématiques', date: '2026-01-03', status: 'Corrigé', aiScore: 4, feedback: 'Parfait.' }]
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(initialDb));
      return initialDb;
    }
    return JSON.parse(raw);
  } catch {
    return initialDb;
  }
}

function saveState(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (err) {
    console.error('Failed to save state', err);
  }
}

let sessionListeners = [];

export function subscribeSession(callback) {
  sessionListeners.push(callback);
  callback(getCurrentUser());
  return () => {
    sessionListeners = sessionListeners.filter(cb => cb !== callback);
  };
}

export function getCurrentUser() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function signIn(email, password) {
  const db = loadState();
  const user = db.users.find(u => u.email.toLowerCase() === email.toLowerCase());
  if (!user) throw new Error('Utilisateur introuvable.');
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
  for (const cb of sessionListeners) cb(user);
  return user;
}

export async function signOut() {
  localStorage.removeItem(SESSION_KEY);
  for (const cb of sessionListeners) cb(null);
}

export function getDbData() { return loadState(); }
export function mutateDb(updater) {
  const db = loadState();
  updater(db);
  saveState(db);
  return db;
}
