export type Role = 'student' | 'teacher' | 'admin' | 'surveillant';

export type Profile = {
  id: string;
  full_name: string;
  email: string;
  identifiant?: string;
  role: Role;
  class_id: string | null;
  track: 'ecole' | 'renforcement' | null;
  can_add_reinforcement?: boolean;
  avatar?: string | null;
};

export type ClassInfo = {
  id: string;
  name: string;
  level: number;
};

export type Exercise = {
  id: string;
  class_id: string;
  teacher_id: string;
  title: string;
  instruction: string;
  due_at: string;
  attachment_url: string | null;
  created_at: string;
};

export type Submission = {
  id: string;
  exercise_id: string;
  student_id: string;
  note: string | null;
  attachment_url: string | null;
  status: 'submitted' | 'graded';
  grade: number | null;
  feedback: string | null;
  created_at: string;
};

export type VideoItem = {
  id: string;
  teacher_id: string;
  class_id: string | null;
  title: string;
  description: string | null;
  url: string;
  created_at: string;
};

export type Announcement = {
  id: string;
  author_id: string;
  title: string;
  body: string;
  created_at: string;
};

export type StudentRequest = {
  id: string;
  proposed_by: string;
  full_name: string;
  class_id: string;
  track: 'ecole' | 'renforcement';
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
};

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' }).format(new Date(iso));
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

export function identifierOf(email: string): string {
  return email.split('@')[0]?.toUpperCase() ?? email.toUpperCase();
}

export function initialsOf(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
