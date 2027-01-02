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
  subject?: string | null;
};

export type Subject = {
  id: string;
  name: string;
};

export type ClassInfo = {
  id: string;
  name: string;
  level: number;
};

export type ClassSubjectsMap = Record<string, string[]>;

export type ProgramItem = {
  id: string;
  title: string;
  notes?: string | null;
  done?: boolean;
};

export type CourseProgram = {
  id: string;
  class_id: string;
  subject: string;
  items: ProgramItem[];
  updated_by: string;
  updated_at: string;
};

export type BaremeItem = {
  label: string;
  max_points: number;
};

export type Exercise = {
  id: string;
  class_id: string;
  teacher_id: string;
  title: string;
  instruction: string;
  due_at: string;
  attachment_url: string | null;
  total_points?: number;
  bareme?: BaremeItem[];
  created_at: string;
};

export type CourseItem = {
  id: string;
  class_id: string;
  teacher_id: string;
  subject: string | null;
  title: string;
  description: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
};

export type PracticeExercise = {
  id: string;
  class_id: string;
  teacher_id: string;
  subject: string | null;
  title: string;
  description: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
};

export type EvaluationType = 'devoir' | 'controle' | 'composition' | 'examen';

export type EvaluationItem = {
  id: string;
  class_id: string;
  teacher_id: string;
  subject: string | null;
  eval_type: EvaluationType;
  title: string;
  description: string | null;
  planned_at: string | null;
  attachment_url: string | null;
  attachment_name: string | null;
  created_at: string;
};

export type AiCriterionScore = {
  label: string;
  score: number;
  max_points: number;
  comment: string;
};

export type AiForensicSignal = {
  label: string;
  indicator: 'human' | 'mixed' | 'ai';
  detail: string;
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
  ai_score?: number | null;
  ai_verdict?: 'human' | 'suspect' | 'ai' | 'insufficient' | null;
  ai_confidence?: 'low' | 'moderate' | 'high' | null;
  ai_reasons?: string[];
  ai_suggested_grade?: number | null;
  ai_feedback?: string | null;
  ai_criteria?: AiCriterionScore[];
  ai_forensic_signals?: AiForensicSignal[];
  ai_handwriting_note?: string | null;
  ai_analyzed_at?: string | null;
  created_at: string;
};

export type QuizQuestion = {
  id: string;
  prompt: string;
  options: string[];
  points: number;
};

export type Quiz = {
  id: string;
  class_id: string;
  teacher_id: string;
  subject: string | null;
  title: string;
  description: string | null;
  status: 'draft' | 'published';
  total_points: number;
  source_names: string[];
  questions: QuizQuestion[];
  created_at: string;
};

export type QuizAnswerKeyItem = {
  question_id: string;
  correct_index: number;
  explanation: string;
  points: number;
};

export type QuizAnswerKey = {
  quiz_id: string;
  teacher_id: string;
  class_id: string;
  answers: QuizAnswerKeyItem[];
};

export type QuizAttemptDetail = {
  question_id: string;
  selected_index: number;
  correct_index: number;
  is_correct: boolean;
  explanation: string;
  points_earned: number;
  max_points: number;
};

export type QuizAttempt = {
  id: string;
  quiz_id: string;
  class_id: string;
  student_id: string;
  student_name?: string | null;
  score: number;
  total_points: number;
  grade_on_20: number;
  correct_count: number;
  question_count: number;
  details: QuizAttemptDetail[];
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
  const prefix = email.split('@')[0] ?? email;
  if (prefix.toLowerCase() === 'admin') return 'admin';
  return prefix.toUpperCase();
}

export function displayIdentifier(profile: Pick<Profile, 'id' | 'role' | 'identifiant' | 'email'>): string {
  if (profile.id === 'admin' || profile.role === 'admin') return 'admin';
  const raw = profile.identifiant ?? identifierOf(profile.email);
  return raw.toLowerCase() === 'admin' ? 'admin' : raw;
}

export function initialsOf(fullName: string): string {
  return fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}
