import { getSessionProfile } from '@/lib/auth';
import { fetchStudentMailRecipients, type MailRecipient } from '@/lib/mail';
import { supabase } from '@/lib/supabase';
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
  const { data } = await supabase
    .from('gallery_items')
    .select('id, title, image_url, position, active')
    .eq('active', true)
    .order('position', { ascending: true });
  return (data ?? []) as GalleryItem[];
}

export async function fetchContactChannels(): Promise<ContactChannel[]> {
  const { data } = await supabase
    .from('contact_channels')
    .select('id, kind, label, value, position')
    .order('position', { ascending: true });
  return (data ?? []) as ContactChannel[];
}

export async function submitContactRequest(params: {
  name: string;
  email: string;
  phone: string | null;
  message: string;
}): Promise<void> {
  const { error } = await supabase.from('contact_requests').insert({
    id: crypto.randomUUID(),
    ...params,
  });
  if (error) throw new Error(error.message);
}

export async function fetchTeacherAssignments(teacherId: string): Promise<string[]> {
  const { data } = await supabase
    .from('teacher_class_assignments')
    .select('class_id')
    .eq('teacher_id', teacherId);
  return (data ?? []).map((r: Record<string, unknown>) => String(r.class_id));
}

export async function fetchProfilesOfStudents(classIds: string[] | null): Promise<Profile[]> {
  let req = supabase.from('profiles').select('*').eq('role', 'student');
  if (classIds && classIds.length > 0) {
    req = req.in('class_id', classIds);
  }
  const { data } = await req.order('full_name', { ascending: true });
  return (data ?? []) as Profile[];
}

/* ---------- Administration ---------- */

export async function fetchAdminWorkspace(): Promise<AdminWorkspaceData> {
  const [stRes, tcRes, clRes, sbRes, anRes, rqRes] = await Promise.all([
    supabase.from('profiles').select('*').eq('role', 'student').order('full_name', { ascending: true }),
    supabase.from('profiles').select('*').eq('role', 'teacher').order('full_name', { ascending: true }),
    supabase.from('classes').select('id, name, level').order('level', { ascending: false }),
    supabase.from('subjects').select('id, name').order('name', { ascending: true }),
    supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(100),
    supabase.from('student_requests').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
  ]);
  return {
    students: (stRes.data ?? []) as Profile[],
    teachers: (tcRes.data ?? []) as Profile[],
    classes: (clRes.data ?? []) as ClassInfo[],
    subjects: (sbRes.data ?? []) as Subject[],
    announcements: (anRes.data ?? []) as Announcement[],
    requests: (rqRes.data ?? []) as StudentRequest[],
  };
}

export async function fetchGalleryAdmin(): Promise<GalleryItem[]> {
  const { data } = await supabase
    .from('gallery_items')
    .select('id, title, image_url, position, active')
    .order('position', { ascending: true });
  return (data ?? []) as GalleryItem[];
}

export async function saveGalleryItem(params: {
  id?: string;
  title: string;
  image_url: string;
  position: number;
}): Promise<void> {
  if (params.id) {
    const { error } = await supabase
      .from('gallery_items')
      .update({ title: params.title, image_url: params.image_url, position: params.position })
      .eq('id', params.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('gallery_items').insert({
      id: crypto.randomUUID(),
      title: params.title,
      image_url: params.image_url,
      position: params.position,
      active: true,
    });
    if (error) throw new Error(error.message);
  }
}

export async function toggleGalleryItemActive(id: string, active: boolean): Promise<void> {
  const { error } = await supabase.from('gallery_items').update({ active }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchContactRequests(): Promise<ContactRequest[]> {
  const { data } = await supabase.from('contact_requests').select('*').order('created_at', { ascending: false });
  return (data ?? []) as ContactRequest[];
}

export async function saveContactChannel(params: {
  id?: string;
  kind: string;
  label: string;
  value: string;
  position: number;
}): Promise<void> {
  if (params.id) {
    const { error } = await supabase
      .from('contact_channels')
      .update({ kind: params.kind, label: params.label, value: params.value, position: params.position })
      .eq('id', params.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase.from('contact_channels').insert({
      id: crypto.randomUUID(),
      kind: params.kind,
      label: params.label,
      value: params.value,
      position: params.position,
    });
    if (error) throw new Error(error.message);
  }
}

export async function deleteContactRequest(id: string): Promise<void> {
  const { error } = await supabase.from('contact_requests').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function fetchTrash(): Promise<TrashEntry[]> {
  const { data } = await supabase.from('trash').select('*').order('deleted_at', { ascending: false });
  return (data ?? []) as TrashEntry[];
}

export async function deleteWithTrash(
  table: 'announcements' | 'gallery_items' | 'contact_channels',
  rowId: string,
): Promise<string | null> {
  const { error } = await supabase.rpc('csse_archive_to_trash', { p_table: table, p_row_id: rowId });
  return error ? error.message : null;
}

export async function restoreFromTrash(entry: TrashEntry): Promise<string | null> {
  const { error } = await supabase.rpc('csse_restore_from_trash', { p_trash_id: entry.id });
  return error ? error.message : null;
}

export async function purgeTrashEntry(entry: TrashEntry): Promise<string | null> {
  const { error } = await supabase.from('trash').delete().eq('id', entry.id);
  return error ? error.message : null;
}

export async function deleteSchoolAccount(targetId: string): Promise<string | null> {
  if (!targetId || targetId === 'admin') return 'Ce compte ne peut pas être supprimé.';
  const { error } = await supabase.rpc('csse_delete_account', { p_target_id: targetId });
  return error ? 'Le compte n’a pas pu être supprimé.' : null;
}

export async function purgeObsoleteAccounts(): Promise<string[]> {
  return [];
}

export const purgeRetiredTeacherProfiles = purgeObsoleteAccounts;

export async function fetchSubjects(): Promise<Subject[]> {
  const { data } = await supabase.from('subjects').select('id, name').order('name', { ascending: true });
  return (data ?? []) as Subject[];
}

export async function createSubjectInDb(name: string): Promise<Subject> {
  const cleanName = name.trim().replace(/\s+/g, ' ');
  const slug =
    cleanName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `matiere-${Date.now()}`;

  const { data: existing } = await supabase.from('subjects').select('id, name').eq('id', slug).maybeSingle();
  if (existing) return existing as Subject;

  const { error } = await supabase.from('subjects').insert({ id: slug, name: cleanName });
  if (error) throw new Error(error.message);
  return { id: slug, name: cleanName };
}

export async function createClassInDb(name: string, level: number): Promise<ClassInfo> {
  const cleanName = name.trim().replace(/\s+/g, ' ');
  const slug = cleanName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = `${slug || 'classe'}-${Math.random().toString(36).slice(2, 6)}`;
  const { error } = await supabase.from('classes').insert({ id, name: cleanName, level });
  if (error) throw new Error(error.message);
  return { id, name: cleanName, level };
}

export async function deleteClassFromDb(classId: string): Promise<void> {
  const { error } = await supabase.from('classes').delete().eq('id', classId);
  if (error) throw new Error(error.message);
}

export async function deleteStudentRequest(requestId: string): Promise<void> {
  const { error } = await supabase.from('student_requests').delete().eq('id', requestId);
  if (error) throw new Error(error.message);
}

export async function updateTeacherReinforcement(teacherId: string, enabled: boolean): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ can_add_reinforcement: enabled, updated_at: new Date().toISOString() })
    .eq('id', teacherId);
  if (error) throw new Error(error.message);
}

export async function updateTeacherSubject(teacherId: string, subject: string | null): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ subject, updated_at: new Date().toISOString() })
    .eq('id', teacherId);
  if (error) throw new Error(error.message);
}

export async function updateStudentPlacement(
  studentId: string,
  classId: string,
  track: 'ecole' | 'renforcement',
): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ class_id: classId, track, updated_at: new Date().toISOString() })
    .eq('id', studentId);
  if (error) throw new Error(error.message);
}

export async function renameSchoolProfile(profileId: string, fullName: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ full_name: fullName, updated_at: new Date().toISOString() })
    .eq('id', profileId);
  if (error) throw new Error(error.message);
}

export async function saveTeacherAssignments(teacherId: string, classIds: string[]): Promise<void> {
  await supabase.from('teacher_class_assignments').delete().eq('teacher_id', teacherId);
  const rows = [...new Set(classIds)].map((classId) => ({
    id: `${teacherId}_${classId}`,
    teacher_id: teacherId,
    class_id: classId,
  }));
  if (rows.length > 0) {
    const { error } = await supabase.from('teacher_class_assignments').insert(rows);
    if (error) throw new Error(error.message);
  }
}

export async function createAnnouncement(params: { title: string; body: string }): Promise<Announcement> {
  const me = getSessionProfile();
  if (!me) throw new Error('Session expirée.');
  const id = crypto.randomUUID();
  const { data, error } = await supabase
    .from('announcements')
    .insert({ id, author_id: me.id, title: params.title, body: params.body })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Publication impossible.');
  return data as Announcement;
}

export async function deleteAnnouncement(id: string): Promise<void> {
  const { error } = await supabase.from('announcements').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

/* ---------- Espace Professeur ---------- */

export async function fetchTeacherWorkspace(): Promise<TeacherWorkspaceData> {
  const me = getSessionProfile();
  if (!me) throw new Error('Session expirée.');
  const teacherId = me.id;
  const [clRes, asRes, coRes, prRes, evRes, exRes, vdRes, anRes] = await Promise.all([
    supabase.from('classes').select('id, name, level').order('level', { ascending: false }),
    supabase.from('teacher_class_assignments').select('class_id').eq('teacher_id', teacherId),
    supabase.from('courses').select('*').eq('teacher_id', teacherId).order('created_at', { ascending: false }),
    supabase.from('practice_exercises').select('*').eq('teacher_id', teacherId).order('created_at', { ascending: false }),
    supabase.from('evaluations').select('*').eq('teacher_id', teacherId).order('created_at', { ascending: false }),
    supabase.from('exercises').select('*').eq('teacher_id', teacherId).order('created_at', { ascending: false }),
    supabase.from('videos').select('*').eq('teacher_id', teacherId).order('created_at', { ascending: false }),
    supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(100),
  ]);

  const myClassIds = (asRes.data ?? []).map((r: Record<string, unknown>) => String(r.class_id));
  const students = myClassIds.length > 0 ? await fetchProfilesOfStudents(myClassIds) : [];
  const exercises = (exRes.data ?? []) as Exercise[];
  const exIds = exercises.map((e) => e.id);
  const sbRes =
    exIds.length > 0
      ? await supabase.from('submissions').select('*').in('exercise_id', exIds).order('created_at', { ascending: false })
      : { data: [] };

  return {
    classes: (clRes.data ?? []) as ClassInfo[],
    myClassIds,
    students,
    courses: (coRes.data ?? []) as CourseItem[],
    practiceExercises: (prRes.data ?? []) as PracticeExercise[],
    evaluations: (evRes.data ?? []) as EvaluationItem[],
    exercises,
    submissions: (sbRes.data ?? []) as Submission[],
    videos: (vdRes.data ?? []) as VideoItem[],
    announcements: (anRes.data ?? []) as Announcement[],
  };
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
  const me = getSessionProfile();
  if (!me) throw new Error('Session expirée.');
  const { data, error } = await supabase
    .from(kind)
    .insert({ id: crypto.randomUUID(), teacher_id: me.id, ...params })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Publication impossible.');
  return data as CourseItem;
}

export async function deleteCourseOrPractice(kind: 'courses' | 'practice_exercises', id: string): Promise<void> {
  const { error } = await supabase.from(kind).delete().eq('id', id);
  if (error) throw new Error(error.message);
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
  const me = getSessionProfile();
  if (!me) throw new Error('Session expirée.');
  const { data, error } = await supabase
    .from('evaluations')
    .insert({ id: crypto.randomUUID(), teacher_id: me.id, ...params })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Enregistrement impossible.');
  return data as EvaluationItem;
}

export async function deleteEvaluationItem(id: string): Promise<void> {
  const { error } = await supabase.from('evaluations').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function createExerciseItem(params: {
  class_id: string;
  title: string;
  instruction: string;
  due_at: string;
  attachment_url: string | null;
}): Promise<Exercise> {
  const me = getSessionProfile();
  if (!me) throw new Error('Session expirée.');
  const { data, error } = await supabase
    .from('exercises')
    .insert({ id: crypto.randomUUID(), teacher_id: me.id, ...params })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Publication impossible.');
  return data as Exercise;
}

export async function deleteExerciseItem(id: string): Promise<void> {
  const { error } = await supabase.from('exercises').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function createVideoItem(params: {
  class_id: string | null;
  title: string;
  description: string | null;
  url: string;
}): Promise<VideoItem> {
  const me = getSessionProfile();
  if (!me) throw new Error('Session expirée.');
  const { data, error } = await supabase
    .from('videos')
    .insert({ id: crypto.randomUUID(), teacher_id: me.id, ...params })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Publication impossible.');
  return data as VideoItem;
}

export async function deleteVideoItem(id: string): Promise<void> {
  const { error } = await supabase.from('videos').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function gradeSubmission(id: string, feedback: string | null): Promise<void> {
  const { error } = await supabase
    .from('submissions')
    .update({ status: 'graded', feedback, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

/* ---------- Espace Élève (evaluations strictement exclues) ---------- */

export async function fetchStudentWorkspace(): Promise<StudentWorkspaceData> {
  const me = getSessionProfile();
  if (!me) throw new Error('Session expirée.');
  const classId = me.class_id;

  const [coRes, prRes, exRes, sbRes, vdRes, anRes, mailRecipients] = await Promise.all([
    classId
      ? supabase.from('courses').select('*').eq('class_id', classId).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    classId
      ? supabase.from('practice_exercises').select('*').eq('class_id', classId).order('created_at', { ascending: false })
      : Promise.resolve({ data: [] }),
    classId
      ? supabase.from('exercises').select('*').eq('class_id', classId).order('due_at', { ascending: true })
      : Promise.resolve({ data: [] }),
    supabase.from('submissions').select('*').eq('student_id', me.id),
    classId
      ? supabase
          .from('videos')
          .select('*')
          .or(`class_id.is.null,class_id.eq.${classId}`)
          .order('created_at', { ascending: false })
      : supabase.from('videos').select('*').is('class_id', null).order('created_at', { ascending: false }),
    supabase.from('announcements').select('*').order('created_at', { ascending: false }).limit(100),
    fetchStudentMailRecipients(classId),
  ]);

  return {
    courses: (coRes.data ?? []) as CourseItem[],
    practiceExercises: (prRes.data ?? []) as PracticeExercise[],
    exercises: (exRes.data ?? []) as Exercise[],
    submissions: (sbRes.data ?? []) as Submission[],
    videos: (vdRes.data ?? []) as VideoItem[],
    announcements: (anRes.data ?? []) as Announcement[],
    mailRecipients,
  };
}

export async function submitStudentHomework(params: {
  exercise_id: string;
  note: string | null;
  attachment_url: string | null;
}): Promise<Submission> {
  const me = getSessionProfile();
  if (!me) throw new Error('Session expirée.');
  const id = `${params.exercise_id}_${me.id}`;
  const { data, error } = await supabase
    .from('submissions')
    .upsert({
      id,
      exercise_id: params.exercise_id,
      student_id: me.id,
      note: params.note,
      attachment_url: params.attachment_url,
      status: 'submitted',
      updated_at: new Date().toISOString(),
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Envoi impossible.');
  return data as Submission;
}
