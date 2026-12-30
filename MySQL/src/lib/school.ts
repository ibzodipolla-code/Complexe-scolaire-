import { apiFetch } from '@/lib/api';
import type { MailRecipient } from '@/lib/mail';
import type {
  Announcement,
  ClassInfo,
  CourseItem,
  EvaluationItem,
  EvaluationType,
  Exercise,
  PracticeExercise,
  Profile,
  StudentRequest,
  Subject,
  Submission,
  VideoItem,
} from '@/types';

/* ---------- Types du domaine ---------- */

export type GalleryItem = { id: string; title: string; image_url: string; position: number; active: boolean };
export type ContactChannel = {
  id: string;
  kind: 'telephone' | 'email' | 'adresse' | 'horaires' | 'autre' | string;
  label: string;
  value: string;
  position: number;
};
export type ContactRequest = { id: string; name: string; email: string; phone: string | null; message: string; created_at: string };
export type TrashEntry = {
  id: string;
  table_name: string;
  row_id: string;
  payload: Record<string, unknown>;
  deleted_by: string | null;
  deleted_at: string;
};

export type AdminWorkspaceData = {
  students: Profile[];
  teachers: Profile[];
  classes: ClassInfo[];
  subjects: Subject[];
  announcements: Announcement[];
  requests: StudentRequest[];
};

export type TeacherWorkspaceData = {
  classes: ClassInfo[];
  myClassIds: string[];
  students: Profile[];
  courses: CourseItem[];
  practiceExercises: PracticeExercise[];
  exercises: Exercise[];
  evaluations: EvaluationItem[];
  submissions: Submission[];
  videos: VideoItem[];
  announcements: Announcement[];
};

export type StudentWorkspaceData = {
  courses: CourseItem[];
  practiceExercises: PracticeExercise[];
  exercises: Exercise[];
  submissions: Submission[];
  videos: VideoItem[];
  announcements: Announcement[];
  mailRecipients: MailRecipient[];
};

/* ---------- Lectures publiques & partagées ---------- */

export async function fetchGalleryPublic(): Promise<GalleryItem[]> {
  const res = await apiFetch<{ items: GalleryItem[] }>('/api/public/gallery');
  return res.items;
}

export async function fetchContactChannels(): Promise<ContactChannel[]> {
  const res = await apiFetch<{ channels: ContactChannel[] }>('/api/public/contact-channels');
  return res.channels;
}

export async function submitContactRequest(params: {
  name: string;
  email: string;
  phone: string | null;
  message: string;
}): Promise<void> {
  await apiFetch('/api/public/contact-requests', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function fetchTeacherAssignments(teacherId: string): Promise<string[]> {
  const res = await apiFetch<{ classIds: string[] }>(`/api/teachers/${encodeURIComponent(teacherId)}/assignments`);
  return res.classIds;
}

export async function fetchProfilesOfStudents(classIds: string[] | null): Promise<Profile[]> {
  const qs = classIds && classIds.length > 0 ? `?classIds=${encodeURIComponent(classIds.join(','))}` : '';
  const res = await apiFetch<{ students: Profile[] }>(`/api/students${qs}`);
  return res.students.sort((a, b) => a.full_name.localeCompare(b.full_name, 'fr'));
}

/* ---------- Administration ---------- */

export async function fetchAdminWorkspace(): Promise<AdminWorkspaceData> {
  return apiFetch<AdminWorkspaceData>('/api/admin/workspace');
}

export async function fetchGalleryAdmin(): Promise<GalleryItem[]> {
  const res = await apiFetch<{ items: GalleryItem[] }>('/api/admin/gallery');
  return res.items;
}

export async function saveGalleryItem(params: {
  id?: string;
  title: string;
  image_url: string;
  position: number;
}): Promise<void> {
  if (params.id) {
    await apiFetch(`/api/admin/gallery/${encodeURIComponent(params.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: params.title, image_url: params.image_url, position: params.position }),
    });
  } else {
    await apiFetch('/api/admin/gallery', {
      method: 'POST',
      body: JSON.stringify({ title: params.title, image_url: params.image_url, position: params.position }),
    });
  }
}

export async function toggleGalleryItemActive(id: string, active: boolean): Promise<void> {
  await apiFetch(`/api/admin/gallery/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ active }),
  });
}

export async function fetchContactRequests(): Promise<ContactRequest[]> {
  const res = await apiFetch<{ requests: ContactRequest[] }>('/api/admin/contact-requests');
  return res.requests;
}

export async function saveContactChannel(params: {
  id?: string;
  kind: string;
  label: string;
  value: string;
  position: number;
}): Promise<void> {
  if (params.id) {
    await apiFetch(`/api/admin/contact-channels/${encodeURIComponent(params.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ kind: params.kind, label: params.label, value: params.value, position: params.position }),
    });
  } else {
    await apiFetch('/api/admin/contact-channels', {
      method: 'POST',
      body: JSON.stringify({ kind: params.kind, label: params.label, value: params.value, position: params.position }),
    });
  }
}

export async function deleteContactRequest(id: string): Promise<void> {
  await apiFetch(`/api/admin/contact-requests/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function fetchTrash(): Promise<TrashEntry[]> {
  const res = await apiFetch<{ entries: TrashEntry[] }>('/api/admin/trash');
  return res.entries;
}

export async function deleteWithTrash(
  table: 'announcements' | 'gallery_items' | 'contact_channels',
  rowId: string,
): Promise<string | null> {
  try {
    await apiFetch('/api/admin/trash/archive', {
      method: 'POST',
      body: JSON.stringify({ table, rowId }),
    });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'L’élément n’a pas été trouvé.';
  }
}

export async function restoreFromTrash(entry: TrashEntry): Promise<string | null> {
  try {
    await apiFetch(`/api/admin/trash/${encodeURIComponent(entry.id)}/restore`, { method: 'POST' });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'Ce type d’élément ne peut pas être restauré.';
  }
}

export async function purgeTrashEntry(entry: TrashEntry): Promise<string | null> {
  try {
    await apiFetch(`/api/admin/trash/${encodeURIComponent(entry.id)}`, { method: 'DELETE' });
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'Suppression impossible.';
  }
}

export async function deleteSchoolAccount(targetId: string): Promise<string | null> {
  if (!targetId || targetId === 'admin') return 'Ce compte ne peut pas être supprimé.';
  try {
    await apiFetch(`/api/admin/accounts/${encodeURIComponent(targetId)}`, { method: 'DELETE' });
    return null;
  } catch {
    return 'Le compte n’a pas pu être supprimé.';
  }
}

export async function purgeObsoleteAccounts(): Promise<string[]> {
  return [];
}

export const purgeRetiredTeacherProfiles = purgeObsoleteAccounts;

export async function fetchSubjects(): Promise<Subject[]> {
  const res = await apiFetch<{ subjects: Subject[] }>('/api/subjects');
  return res.subjects;
}

export async function createSubjectInDb(name: string): Promise<Subject> {
  const res = await apiFetch<{ subject: Subject }>('/api/admin/subjects', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
  return res.subject;
}

export async function createClassInDb(name: string, level: number): Promise<ClassInfo> {
  const res = await apiFetch<{ classInfo: ClassInfo }>('/api/admin/classes', {
    method: 'POST',
    body: JSON.stringify({ name, level }),
  });
  return res.classInfo;
}

export async function deleteClassFromDb(classId: string): Promise<void> {
  await apiFetch(`/api/admin/classes/${encodeURIComponent(classId)}`, { method: 'DELETE' });
}

export async function deleteStudentRequest(requestId: string): Promise<void> {
  await apiFetch(`/api/admin/student-requests/${encodeURIComponent(requestId)}`, { method: 'DELETE' });
}

export async function updateTeacherReinforcement(teacherId: string, enabled: boolean): Promise<void> {
  await apiFetch(`/api/admin/profiles/${encodeURIComponent(teacherId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ can_add_reinforcement: enabled }),
  });
}

export async function updateTeacherSubject(teacherId: string, subject: string | null): Promise<void> {
  await apiFetch(`/api/admin/profiles/${encodeURIComponent(teacherId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ subject }),
  });
}

export async function updateStudentPlacement(
  studentId: string,
  classId: string,
  track: 'ecole' | 'renforcement',
): Promise<void> {
  await apiFetch(`/api/admin/profiles/${encodeURIComponent(studentId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ class_id: classId, track }),
  });
}

export async function renameSchoolProfile(profileId: string, fullName: string): Promise<void> {
  await apiFetch(`/api/admin/profiles/${encodeURIComponent(profileId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ full_name: fullName }),
  });
}

export async function saveTeacherAssignments(teacherId: string, classIds: string[]): Promise<void> {
  await apiFetch(`/api/admin/teachers/${encodeURIComponent(teacherId)}/assignments`, {
    method: 'PUT',
    body: JSON.stringify({ classIds }),
  });
}

export async function createAnnouncement(params: { title: string; body: string }): Promise<Announcement> {
  const res = await apiFetch<{ announcement: Announcement }>('/api/announcements', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.announcement;
}

export async function deleteAnnouncement(id: string): Promise<void> {
  await apiFetch(`/api/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/* ---------- Espace Professeur ---------- */

export async function fetchTeacherWorkspace(): Promise<TeacherWorkspaceData> {
  return apiFetch<TeacherWorkspaceData>('/api/teacher/workspace');
}

export async function createCourseOrPractice(
  kind: 'courses' | 'practice_exercises',
  params: {
    class_id: string;
    subject: string | null;
    title: string;
    description: string | null;
    attachment_url: string | null;
    attachment_name: string | null;
  },
): Promise<CourseItem | PracticeExercise> {
  const res = await apiFetch<{ item: CourseItem }>(`/api/teacher/${kind}`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.item;
}

export async function deleteCourseOrPractice(kind: 'courses' | 'practice_exercises', id: string): Promise<void> {
  await apiFetch(`/api/teacher/${kind}/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function createEvaluationItem(params: {
  class_id: string;
  subject: string | null;
  eval_type: EvaluationType;
  title: string;
  description: string | null;
  planned_at: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
}): Promise<EvaluationItem> {
  const res = await apiFetch<{ item: EvaluationItem }>('/api/teacher/evaluations', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.item;
}

export async function deleteEvaluationItem(id: string): Promise<void> {
  await apiFetch(`/api/teacher/evaluations/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function createExerciseItem(params: {
  class_id: string;
  title: string;
  instruction: string;
  due_at: string;
  attachment_url: string | null;
}): Promise<Exercise> {
  const res = await apiFetch<{ item: Exercise }>('/api/teacher/exercises', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.item;
}

export async function deleteExerciseItem(id: string): Promise<void> {
  await apiFetch(`/api/teacher/exercises/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function createVideoItem(params: {
  class_id: string | null;
  title: string;
  description: string | null;
  url: string;
}): Promise<VideoItem> {
  const res = await apiFetch<{ item: VideoItem }>('/api/teacher/videos', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.item;
}

export async function deleteVideoItem(id: string): Promise<void> {
  await apiFetch(`/api/teacher/videos/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function gradeSubmission(id: string, feedback: string | null): Promise<void> {
  await apiFetch(`/api/teacher/submissions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ feedback }),
  });
}

/* ---------- Espace Élève ---------- */

export async function fetchStudentWorkspace(): Promise<StudentWorkspaceData> {
  return apiFetch<StudentWorkspaceData>('/api/student/workspace');
}

export async function submitStudentHomework(params: {
  exercise_id: string;
  note: string | null;
  attachment_url: string | null;
}): Promise<Submission> {
  const res = await apiFetch<{ item: Submission }>('/api/student/submissions', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.item;
}
