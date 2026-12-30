import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  DEFAULT_STUDENT_PASSWORD,
  INITIAL_ADMIN_HASH,
  INITIAL_ADMIN_SALT,
  pickRandomCatalogAvatar,
} from './password.ts';

export interface DbProfile {
  id: string;
  full_name: string;
  email: string;
  identifiant: string;
  role: 'admin' | 'teacher' | 'student' | 'surveillant';
  class_id: string | null;
  track: 'ecole' | 'renforcement' | null;
  can_add_reinforcement: boolean;
  avatar: string | null;
  subject: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbCredential {
  id: string;
  uid: string;
  identifiant: string;
  salt: string;
  hash: string;
  role: 'admin' | 'teacher' | 'student' | 'surveillant';
  student_password?: string | null;
  updated_at: string;
}

export interface DbClass {
  id: string;
  name: string;
  level: number;
}

export interface DbSubject {
  id: string;
  name: string;
  created_at: string;
}

export interface DbTeacherAssignment {
  id: string;
  teacher_id: string;
  class_id: string;
  created_at: string;
}

export interface DbCourse {
  id: string;
  class_id: string;
  teacher_id: string;
  subject: string | null;
  title: string;
  description: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
}

export interface DbEvaluation {
  id: string;
  class_id: string;
  teacher_id: string;
  subject: string | null;
  eval_type: 'devoir' | 'controle' | 'composition' | 'examen';
  title: string;
  description: string | null;
  planned_at: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
}

export interface DbExercise {
  id: string;
  class_id: string;
  teacher_id: string;
  title: string;
  instruction: string;
  due_at: string;
  attachment_url: string | null;
  created_at: string;
}

export interface DbSubmission {
  id: string;
  exercise_id: string;
  student_id: string;
  note: string | null;
  attachment_url: string | null;
  status: 'submitted' | 'graded';
  grade: number | null;
  feedback: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbVideo {
  id: string;
  teacher_id: string;
  class_id: string | null;
  title: string;
  description: string | null;
  url: string;
  created_at: string;
}

export interface DbAnnouncement {
  id: string;
  author_id: string;
  title: string;
  body: string;
  created_at: string;
}

export interface DbStudentRequest {
  id: string;
  proposed_by: string;
  full_name: string;
  class_id: string;
  track: 'ecole' | 'renforcement';
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface DbGalleryItem {
  id: string;
  title: string;
  image_url: string;
  position: number;
  active: boolean;
  created_at: string;
}

export interface DbContactChannel {
  id: string;
  kind: string;
  label: string;
  value: string;
  position: number;
  created_at: string;
}

export interface DbContactRequest {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  created_at: string;
}

export interface DbTrashEntry {
  id: string;
  table_name: string;
  row_id: string;
  payload: Record<string, unknown>;
  deleted_by: string | null;
  deleted_at: string;
}

export interface DbStaffMessage {
  id: string;
  from: string;
  name: string;
  to: string;
  kind: 'text' | 'file' | 'voice';
  text?: string;
  path?: string;
  mimeType?: string;
  fileName?: string;
  duration?: number;
  at: number;
}

export interface DbMailMessage {
  id: string;
  thread_id: string;
  from_id: string;
  from_name: string;
  from_role: 'admin' | 'teacher' | 'student';
  to_id: string;
  to_name: string;
  to_role: 'admin' | 'teacher' | 'student';
  subject: string;
  body: string;
  priority: 'normal' | 'important' | 'urgent' | 'info' | 'rappel';
  read_by_recipient: boolean;
  deleted_by_sender: boolean;
  deleted_by_recipient: boolean;
  created_at: string;
}

export interface DbUserSettings {
  user_id: string;
  theme: 'light' | 'dark';
  accent: 'green' | 'blue' | 'slate';
  font_scale: number;
  email_announcements: boolean;
  email_grades: boolean;
  signature: string | null;
  announcement_limit: number | null;
}

export interface DbAppSettings {
  id: string;
  max_note_length: number;
  max_announcement_length: number;
  contact_email: string | null;
}

export interface DbStoredFile {
  id: string;
  kind: 'upload' | 'media';
  storage_key?: string;
  data_url?: string;
  mime_type: string;
  file_name: string;
  category: string;
  owner_id: string;
  created_at: string;
}

export interface LocalDatabaseSchema {
  profiles: DbProfile[];
  auth_credentials: DbCredential[];
  classes: DbClass[];
  subjects: DbSubject[];
  teacher_class_assignments: DbTeacherAssignment[];
  courses: DbCourse[];
  practice_exercises: DbCourse[];
  evaluations: DbEvaluation[];
  exercises: DbExercise[];
  submissions: DbSubmission[];
  videos: DbVideo[];
  announcements: DbAnnouncement[];
  student_requests: DbStudentRequest[];
  gallery_items: DbGalleryItem[];
  contact_channels: DbContactChannel[];
  contact_requests: DbContactRequest[];
  trash: DbTrashEntry[];
  staff_messages: DbStaffMessage[];
  mail_messages: DbMailMessage[];
  user_settings: DbUserSettings[];
  app_settings: DbAppSettings;
  stored_files: DbStoredFile[];
}

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
export const DB_FILE_PATH = path.resolve(DATA_DIR, 'csse_sada_db.json');

const DEFAULT_CLASSES: DbClass[] = [
  { id: 'seconde-s', name: 'Seconde S', level: 2 },
  { id: 'premiere-s1', name: 'Première S1', level: 1 },
  { id: 'premiere-s2', name: 'Première S2', level: 1 },
  { id: 'terminale-s1', name: 'Terminale S1', level: 0 },
  { id: 'terminale-s2', name: 'Terminale S2', level: 0 },
];

function createEmptyDb(): LocalDatabaseSchema {
  const now = new Date().toISOString();
  return {
    profiles: [
      {
        id: 'admin',
        full_name: 'Administration CSSE-SADA',
        email: 'admin@csse-sada.sn',
        identifiant: 'admin',
        role: 'admin',
        class_id: null,
        track: null,
        can_add_reinforcement: true,
        avatar: pickRandomCatalogAvatar('admin'),
        subject: null,
        created_at: now,
        updated_at: now,
      },
    ],
    auth_credentials: [
      {
        id: 'admin',
        uid: 'admin',
        identifiant: 'admin',
        salt: INITIAL_ADMIN_SALT,
        hash: INITIAL_ADMIN_HASH,
        role: 'admin',
        updated_at: now,
      },
    ],
    classes: DEFAULT_CLASSES.map((c) => ({ ...c })),
    subjects: [],
    teacher_class_assignments: [],
    courses: [],
    practice_exercises: [],
    evaluations: [],
    exercises: [],
    submissions: [],
    videos: [],
    announcements: [],
    student_requests: [],
    gallery_items: [],
    contact_channels: [],
    contact_requests: [],
    trash: [],
    staff_messages: [],
    mail_messages: [],
    user_settings: [],
    app_settings: {
      id: '1',
      max_note_length: 500,
      max_announcement_length: 2000,
      contact_email: null,
    },
    stored_files: [],
  };
}

let cachedDb: LocalDatabaseSchema | null = null;
let writeQueue: Promise<void> = Promise.resolve();

export async function getDb(): Promise<LocalDatabaseSchema> {
  if (cachedDb) return cachedDb;
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const raw = await fs.readFile(DB_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalDatabaseSchema>;
    const base = createEmptyDb();
    cachedDb = {
      ...base,
      ...parsed,
      app_settings: parsed.app_settings ?? base.app_settings,
    };
    if (!cachedDb.auth_credentials.some((c) => c.id === 'admin')) {
      cachedDb.auth_credentials.push(base.auth_credentials[0]);
      cachedDb.profiles.push(base.profiles[0]);
      await persistDb(cachedDb);
    }
    if (cachedDb.classes.length === 0) {
      cachedDb.classes = DEFAULT_CLASSES.map((c) => ({ ...c }));
      await persistDb(cachedDb);
    }
  } catch {
    cachedDb = createEmptyDb();
    await persistDb(cachedDb);
  }
  return cachedDb;
}

export async function persistDb(db: LocalDatabaseSchema): Promise<void> {
  cachedDb = db;
  writeQueue = writeQueue.then(async () => {
    await fs.mkdir(DATA_DIR, { recursive: true });
    const tmpPath = `${DB_FILE_PATH}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
    await fs.rename(tmpPath, DB_FILE_PATH);
  });
  await writeQueue;
}

export async function mutateDb<T>(fn: (db: LocalDatabaseSchema) => T | Promise<T>): Promise<T> {
  const db = await getDb();
  const result = await fn(db);
  await persistDb(db);
  return result;
}

export function newRecordId(): string {
  return crypto.randomUUID();
}

export function getDefaultStudentPassword(): string {
  return DEFAULT_STUDENT_PASSWORD;
}
