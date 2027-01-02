import '@/index.css';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { BookOpen, Check, CheckCircle2, Download, FileSearch, Plus, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import AppShell, { type NavEntry } from '@/AppShell';
import { CourseProgramPanel } from '@/components/CourseProgramPanel';
import UserAvatar from '@/components/UserAvatar';
import { AiVerdictBadge } from '@/components/AiVerdictBadge';
import { AttachmentPreview } from '@/components/AttachmentPreview';
import { LatexText } from '@/components/LatexText';
import { Badge, ConfirmDialog, EmptyState, Field, FilterTabs, KpiStrip, MetaLine, Modal, PageHeader, SearchBar } from '@/components/ui';

const SettingsScreen = lazy(() => import('@/SettingsScreen'));
const Messenger = lazy(() => import('@/Messenger'));
const Mailbox = lazy(() => import('@/Mailbox'));
const AiDetectionPanel = lazy(() => import('@/components/AiDetectionPanel').then((m) => ({ default: m.AiDetectionPanel })));
const AiAnalyzerModal = lazy(() => import('@/components/AiDetectionPanel').then((m) => ({ default: m.AiAnalyzerModal })));
const DocumentViewer = lazy(() => import('@/components/DocumentViewer').then((m) => ({ default: m.DocumentViewer })));
const QuizTeacherPanel = lazy(() => import('@/components/QuizTeacherPanel').then((m) => ({ default: m.QuizTeacherPanel })));
import { requestSubmissionAnalysis, storedAttachmentToBase64 } from '@/lib/aiClient';
import { analyzeSubmissionText, computeCohortMatches, type CohortMatch, type DetectionReport } from '@/lib/aiDetector';
import { downloadClassRosterPdf } from '@/lib/classPdf';
import { db, FIRESTORE_EPOCH, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import { removeSchoolFile, uploadSchoolFile, type SchoolFileCategory } from '@/lib/storage';
import {
  courseProgramDocId,
  fetchAllClassSubjects,
  fetchCourseProgramsForClasses,
  fetchProfilesOfStudents,
  fetchSubjects,
  fetchTeacherAssignmentDetails,
  subscribeClasses,
} from '@/lib/school';
import { extractTextFromStoredAttachment } from '@/lib/submissionText';
import {
  formatDate,
  formatDateTime,
  identifierOf,
  type AiCriterionScore,
  type AiForensicSignal,
  type Announcement,
  type BaremeItem,
  type ClassInfo,
  type ClassSubjectsMap,
  type CourseItem,
  type CourseProgram,
  type EvaluationItem,
  type EvaluationType,
  type Exercise,
  type PracticeExercise,
  type Profile,
  type ProgramItem,
  type Subject,
  type Submission,
} from '@/types';
import {
  IconBell,
  IconBookCourse,
  IconChat,
  IconDashboardSquares,
  IconEvaluation,
  IconFileCheck,
  IconMail,
  IconNotebook,
  IconOpenBook,
  IconQuiz,
  IconUsers,
} from '@/icons';

const nav: NavEntry[] = [
  { id: 'overview', label: 'Vue générale', icon: <IconDashboardSquares /> },
  { id: 'messenger', label: 'Messagerie', icon: <IconChat /> },
  { id: 'mailbox', label: 'Boîte mail', icon: <IconMail /> },
  { id: 'courses', label: 'Cours', icon: <IconBookCourse /> },
  { id: 'practice', label: 'Exercices', icon: <IconOpenBook /> },
  { id: 'exercises', label: 'Exercices à rendre', icon: <IconNotebook /> },
  { id: 'quizzes', label: 'Quiz', icon: <IconQuiz /> },
  { id: 'submissions', label: 'Rendus', icon: <IconFileCheck /> },
  { id: 'evaluations', label: 'Évaluations', icon: <IconEvaluation /> },
  { id: 'students', label: 'Élèves', icon: <IconUsers /> },
  { id: 'announcements', label: 'Annonces', icon: <IconBell /> },
];

const EVALUATION_LABELS: Record<EvaluationType, string> = {
  devoir: 'Devoir',
  controle: 'Contrôle',
  composition: 'Composition',
  examen: 'Examen',
};

type StudentsMap = Record<string, Profile>;

function mapSubmissionDoc(id: string, data: Record<string, unknown>): Submission {
  const rawVerdict = data.ai_verdict;
  const aiVerdict: Submission['ai_verdict'] =
    rawVerdict === 'human' || rawVerdict === 'suspect' || rawVerdict === 'ai' || rawVerdict === 'insufficient'
      ? rawVerdict
      : null;
  const rawConf = data.ai_confidence;
  const aiConfidence: Submission['ai_confidence'] =
    rawConf === 'low' || rawConf === 'moderate' || rawConf === 'high' ? rawConf : null;
  const aiCriteria: AiCriterionScore[] = Array.isArray(data.ai_criteria)
    ? data.ai_criteria
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c) => ({
          label: String(c.label ?? ''),
          score: Number(c.score ?? 0),
          max_points: Number(c.max_points ?? 0),
          comment: String(c.comment ?? ''),
        }))
    : [];
  const aiForensicSignals: AiForensicSignal[] = Array.isArray(data.ai_forensic_signals)
    ? data.ai_forensic_signals
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .map((s) => ({
          label: String(s.label ?? ''),
          indicator: s.indicator === 'ai' || s.indicator === 'mixed' ? s.indicator : 'human',
          detail: String(s.detail ?? ''),
        }))
    : [];
  return {
    id,
    exercise_id: String(data.exercise_id ?? ''),
    student_id: String(data.student_id ?? ''),
    note: (data.note as string | null) ?? null,
    attachment_url: (data.attachment_url as string | null) ?? null,
    status: (data.status === 'graded' ? 'graded' : 'submitted') as Submission['status'],
    grade: typeof data.grade === 'number' ? data.grade : null,
    feedback: (data.feedback as string | null) ?? null,
    ai_score: typeof data.ai_score === 'number' ? data.ai_score : null,
    ai_verdict: aiVerdict,
    ai_confidence: aiConfidence,
    ai_reasons: Array.isArray(data.ai_reasons) ? data.ai_reasons.map((r) => String(r)) : undefined,
    ai_suggested_grade: typeof data.ai_suggested_grade === 'number' ? data.ai_suggested_grade : null,
    ai_feedback: (data.ai_feedback as string | null) ?? null,
    ai_criteria: aiCriteria.length > 0 ? aiCriteria : undefined,
    ai_forensic_signals: aiForensicSignals.length > 0 ? aiForensicSignals : undefined,
    ai_handwriting_note: (data.ai_handwriting_note as string | null) ?? null,
    ai_analyzed_at: (data.ai_analyzed_at as string | null) ?? null,
    created_at: timestampToIso(data.created_at),
  };
}

export default function TeacherApp({ profile }: { profile: Profile }) {
  const [active, setActive] = useState('overview');
  const [subPage, setSubPage] = useState<string | null>(null);
  const [navTick, setNavTick] = useState(0);
  const handleNavigate = (id: string): void => {
    setActive(id);
    setSubPage(null);
    setNavTick((n) => n + 1);
  };
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [myClassIds, setMyClassIds] = useState<string[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [classSubjectsMap, setClassSubjectsMap] = useState<ClassSubjectsMap>({});
  const [coursePrograms, setCoursePrograms] = useState<CourseProgram[]>([]);
  const [students, setStudents] = useState<Profile[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [practiceExercises, setPracticeExercises] = useState<PracticeExercise[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [coursePrefill, setCoursePrefill] = useState<{ classIds: string[]; subject: string; title: string } | null>(null);
  const [showPracticeForm, setShowPracticeForm] = useState(false);
  const [showExerciseForm, setShowExerciseForm] = useState(false);
  const [showEvaluationForm, setShowEvaluationForm] = useState(false);
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [reviewing, setReviewing] = useState<Submission | null>(null);
  const [readerDoc, setReaderDoc] = useState<{ path: string; title: string } | null>(null);

  const loadAll = useCallback(async (): Promise<void> => {
    try {
      const [clsSnap, myAssignments, subjList, clsSubjMap, crsSnap, pracSnap, exSnap, evalSnap, sbsSnap, annSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(50))),
        fetchTeacherAssignmentDetails(profile.id),
        fetchSubjects().catch(() => [] as Subject[]),
        fetchAllClassSubjects(),
        getDocs(query(collection(db, 'courses'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'practice_exercises'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'exercises'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'evaluations'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'submissions'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(150))),
        getDocs(query(collection(db, 'announcements'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
      ]);

      setClasses(
        clsSnap.docs
          .map((d) => ({
            id: d.id,
            name: String(d.data().name ?? ''),
            level: Number(d.data().level ?? 0),
          }))
          .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name, 'fr')),
      );
      setSubjects(subjList);
      setClassSubjectsMap(clsSubjMap);
      const myIds = [...new Set(myAssignments.map((item) => item.class_id))];
      setMyClassIds(myIds);
      const [rawStudents, loadedPrograms] = await Promise.all([
        myIds.length > 0 ? fetchProfilesOfStudents(myIds) : Promise.resolve([] as Profile[]),
        fetchCourseProgramsForClasses(myIds.length > 0 ? myIds : null),
      ]);
      setCoursePrograms(loadedPrograms);
      const tracksByClass = new Map<string, { ecole: boolean; renforcement: boolean; legacy: boolean }>();
      for (const item of myAssignments) {
        const entry = tracksByClass.get(item.class_id) ?? { ecole: false, renforcement: false, legacy: false };
        if (!item.hasExplicitTrack) entry.legacy = true;
        else if (item.track === 'renforcement') entry.renforcement = true;
        else entry.ecole = true;
        tracksByClass.set(item.class_id, entry);
      }
      const assignedStudents = rawStudents.filter((st) => {
        if (!st.class_id) return false;
        const allowed = tracksByClass.get(st.class_id);
        if (!allowed) return false;
        if (allowed.legacy) return true;
        return st.track === 'renforcement' ? allowed.renforcement : allowed.ecole;
      });
      setStudents(assignedStudents);

      setCourses(
        crsSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            subject: (data.subject as string | null) ?? null,
            title: String(data.title ?? ''),
            description: (data.description as string | null) ?? null,
            attachment_url: (data.attachment_url as string | null) ?? null,
            attachment_name: (data.attachment_name as string | null) ?? null,
            created_at: timestampToIso(data.created_at),
          };
        }),
      );

      setPracticeExercises(
        pracSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            subject: (data.subject as string | null) ?? null,
            title: String(data.title ?? ''),
            description: (data.description as string | null) ?? null,
            attachment_url: (data.attachment_url as string | null) ?? null,
            attachment_name: (data.attachment_name as string | null) ?? null,
            created_at: timestampToIso(data.created_at),
          };
        }),
      );

      setExercises(
        exSnap.docs.map((d) => {
          const data = d.data();
          const rawBareme = Array.isArray(data.bareme) ? data.bareme : [];
          const bareme: BaremeItem[] = rawBareme
            .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
            .map((b) => ({
              label: String(b.label ?? '').trim(),
              max_points: Number(b.max_points ?? 0),
            }))
            .filter((b) => b.label.length > 0 && Number.isFinite(b.max_points) && b.max_points > 0);
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            title: String(data.title ?? ''),
            instruction: String(data.instruction ?? ''),
            due_at: String(data.due_at ?? ''),
            attachment_url: (data.attachment_url as string | null) ?? null,
            total_points: typeof data.total_points === 'number' && data.total_points > 0 ? data.total_points : undefined,
            bareme: bareme.length > 0 ? bareme : undefined,
            created_at: timestampToIso(data.created_at),
          };
        }),
      );

      setEvaluations(
        evalSnap.docs.map((d) => {
          const data = d.data();
          const rawType = String(data.eval_type ?? 'devoir');
          const evalType: EvaluationType =
            rawType === 'controle' || rawType === 'composition' || rawType === 'examen' ? rawType : 'devoir';
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            subject: (data.subject as string | null) ?? null,
            eval_type: evalType,
            title: String(data.title ?? ''),
            description: (data.description as string | null) ?? null,
            planned_at: (data.planned_at as string | null) ?? null,
            attachment_url: (data.attachment_url as string | null) ?? null,
            attachment_name: (data.attachment_name as string | null) ?? null,
            created_at: timestampToIso(data.created_at),
          };
        }),
      );

      setSubmissions(
        sbsSnap.docs.map((d) => mapSubmissionDoc(d.id, d.data())),
      );

      setAnnouncements(
        annSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            author_id: String(data.author_id ?? ''),
            title: String(data.title ?? ''),
            body: String(data.body ?? ''),
            created_at: timestampToIso(data.created_at),
          };
        }),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'teacher_workspace');
    } finally {
      setLoading(false);
    }
  }, [profile.id]);

  useEffect(() => {
    void loadAll();
    const unsubClasses = subscribeClasses((nextClasses) => {
      setClasses(nextClasses);
    });
    const unsubSubmissions = onSnapshot(
      query(collection(db, 'submissions'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(150)),
      (snap) => {
        setSubmissions(snap.docs.map((d) => mapSubmissionDoc(d.id, d.data())));
      },
      (error) => {
        console.error('Firestore Error: teacher submissions listener', error);
      },
    );
    return () => {
      unsubClasses();
      unsubSubmissions();
    };
  }, [loadAll]);

  if (loading) return <div className="boot">Chargement de l’espace professeur…</div>;

  const classNameOf = (id: string | null): string => classes.find((item) => item.id === id)?.name ?? 'Toutes classes';
  const studentMap: StudentsMap = Object.fromEntries(students.map((item) => [item.id, item]));
  const pendingSubmissions = submissions.filter((item) => item.status === 'submitted');
  const myClassInfos = classes.filter((c) => myClassIds.includes(c.id));

  const openFile = (path: string, fileName?: string): void => {
    setReaderDoc({ path, title: fileName ?? 'Document' });
  };

  const deleteCourse = async (id: string): Promise<void> => {
    const item = courses.find((entry) => entry.id === id);
    if (!item || item.teacher_id !== profile.id) return;
    try {
      await deleteDoc(doc(db, 'courses', id));
      if (item.attachment_url && !item.attachment_url.startsWith('http')) await removeSchoolFile(item.attachment_url);
      setCourses((current) => current.filter((entry) => entry.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `courses/${id}`);
    }
  };

  const deletePracticeExercise = async (id: string): Promise<void> => {
    const item = practiceExercises.find((entry) => entry.id === id);
    if (!item || item.teacher_id !== profile.id) return;
    try {
      await deleteDoc(doc(db, 'practice_exercises', id));
      if (item.attachment_url && !item.attachment_url.startsWith('http')) await removeSchoolFile(item.attachment_url);
      setPracticeExercises((current) => current.filter((entry) => entry.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `practice_exercises/${id}`);
    }
  };

  const deleteExercise = async (id: string): Promise<void> => {
    const exercise = exercises.find((item) => item.id === id);
    if (!exercise || exercise.teacher_id !== profile.id) return;
    try {
      await deleteDoc(doc(db, 'exercises', id));
      if (exercise.attachment_url && !exercise.attachment_url.startsWith('http')) await removeSchoolFile(exercise.attachment_url);
      setExercises((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `exercises/${id}`);
    }
  };

  const deleteEvaluation = async (id: string): Promise<void> => {
    const item = evaluations.find((entry) => entry.id === id);
    if (!item || item.teacher_id !== profile.id) return;
    try {
      await deleteDoc(doc(db, 'evaluations', id));
      if (item.attachment_url && !item.attachment_url.startsWith('http')) await removeSchoolFile(item.attachment_url);
      setEvaluations((current) => current.filter((entry) => entry.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `evaluations/${id}`);
    }
  };

  const deleteAnnouncement = async (id: string): Promise<void> => {
    const announcement = announcements.find((item) => item.id === id);
    if (!announcement || announcement.author_id !== profile.id) return;
    try {
      await deleteDoc(doc(db, 'announcements', id));
      setAnnouncements((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `announcements/${id}`);
    }
  };

  const saveReview = async (feedback: string, grade: number | null): Promise<string | null> => {
    if (!reviewing) return null;
    if (grade !== null && (!Number.isFinite(grade) || grade < 0 || grade > 20)) {
      return 'La note doit être comprise entre 0 et 20.';
    }
    const cleanGrade = grade === null ? null : Math.round(grade * 4) / 4;
    const cleanFeedback = feedback.trim().slice(0, 3000) || null;
    try {
      await updateDoc(doc(db, 'submissions', reviewing.id), {
        status: 'graded',
        grade: cleanGrade,
        feedback: cleanFeedback,
        updated_at: serverTimestamp(),
      });
      setSubmissions((current) =>
        current.map((item) =>
          item.id === reviewing.id ? { ...item, status: 'graded', grade: cleanGrade, feedback: cleanFeedback } : item,
        ),
      );
      setReviewing(null);
      return null;
    } catch {
      return 'La correction n’a pas pu être enregistrée.';
    }
  };

  const applyAiUpdate = (id: string, patch: Partial<Submission>): void => {
    setSubmissions((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    setReviewing((current) => (current && current.id === id ? { ...current, ...patch } : current));
  };

  const availableClasses = myClassInfos.length > 0 ? myClassInfos : classes;

  const screens: Record<string, ReactNode> = {
    overview: (
      <Overview
        profile={profile}
        students={students}
        coursesCount={courses.length}
        exercises={exercises}
        pendingSubmissions={pendingSubmissions}
        myClasses={myClassInfos}
        announcements={announcements.slice(0, 3)}
        studentMap={studentMap}
        onNewExercise={() => setShowExerciseForm(true)}
        onReview={setReviewing}
        onNavigate={handleNavigate}
      />
    ),
    messenger: <Messenger profile={profile} resetSignal={navTick} onConversationChange={setSubPage} />,
    mailbox: (
      <Mailbox
        profile={profile}
        classes={availableClasses}
        recipients={students.map((st) => ({
          id: st.id,
          full_name: st.full_name,
          role: 'student',
          detail: st.class_id ? classNameOf(st.class_id) : 'Élève',
          class_id: st.class_id ?? null,
          class_name: st.class_id ? classNameOf(st.class_id) : 'Sans classe',
          identifiant: st.identifiant ?? identifierOf(st.email),
          avatar: st.avatar ?? null,
        }))}
        subtitle="Échanges texte uniquement avec vos élèves"
        emptyRecipientsText="Aucun élève dans vos classes assignées."
        resetSignal={navTick}
        onDetailChange={setSubPage}
      />
    ),
    courses: (
      <>
        <OpenResourcesScreen
          title="Cours"
          subtitle="Libre accès · chaque cours est associé uniquement aux classes sélectionnées"
          actionLabel="Publier un cours"
          emptyTitle="Aucun cours publié"
          emptyIcon={<IconBookCourse size={24} />}
          deleteTitle="Supprimer le cours"
          deleteMessage="Suppression définitive du cours et de son fichier."
          items={courses}
          classes={availableClasses}
          currentUserId={profile.id}
          classNameOf={classNameOf}
          onNew={() => {
            setCoursePrefill(null);
            setShowCourseForm(true);
          }}
          onDelete={deleteCourse}
          onOpenFile={openFile}
        />
        <CourseProgramPanel
          mode="teacher"
          classes={availableClasses}
          classSubjectsMap={classSubjectsMap}
          programs={coursePrograms}
          defaultSubject={profile.subject}
          userId={profile.id}
          onProgramSaved={(saved) =>
            setCoursePrograms((cur) => {
              const idx = cur.findIndex((p) => p.id === saved.id);
              if (idx >= 0) return cur.map((p, i) => (i === idx ? saved : p));
              return [...cur, saved];
            })
          }
          onPickChapterForCourse={(clsId: string, subj: string, chapter: ProgramItem) => {
            setCoursePrefill({ classIds: [clsId], subject: subj, title: chapter.title });
            setShowCourseForm(true);
          }}
        />
      </>
    ),
    practice: (
      <OpenResourcesScreen
        title="Exercices"
        subtitle="Libre accès · sans rendu obligatoire"
        actionLabel="Publier un exercice"
        emptyTitle="Aucun exercice en libre accès"
        emptyIcon={<IconOpenBook size={24} />}
        deleteTitle="Supprimer l’exercice"
        deleteMessage="Suppression définitive de l’exercice et de son fichier."
        items={practiceExercises}
        classes={availableClasses}
        currentUserId={profile.id}
        classNameOf={classNameOf}
        onNew={() => setShowPracticeForm(true)}
        onDelete={deletePracticeExercise}
        onOpenFile={openFile}
      />
    ),
    students: <StudentsScreen students={students} myClasses={myClassInfos} classNameOf={classNameOf} />,
    exercises: <ExercisesScreen exercises={exercises} currentUserId={profile.id} classNameOf={classNameOf} onNew={() => setShowExerciseForm(true)} onDelete={deleteExercise} onOpenFile={openFile} />,
    quizzes: <QuizTeacherPanel profile={profile} classes={availableClasses} classNameOf={classNameOf} />,
    submissions: <SubmissionsScreen submissions={submissions} studentMap={studentMap} exercises={exercises} onReview={setReviewing} onOpenFile={openFile} />,
    evaluations: (
      <EvaluationsScreen
        evaluations={evaluations}
        classes={availableClasses}
        currentUserId={profile.id}
        classNameOf={classNameOf}
        onNew={() => setShowEvaluationForm(true)}
        onDelete={deleteEvaluation}
        onOpenFile={openFile}
      />
    ),
    announcements: <AnnouncementsScreen announcements={announcements} currentUserId={profile.id} onNew={() => setShowAnnouncementForm(true)} onDelete={deleteAnnouncement} />,
  };

  if (active === 'settings') {
    return (
      <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate}>
        <div key="settings" className="view-stage">
          <Suspense fallback={<div className="view-fallback" aria-busy="true" />}>
            <SettingsScreen profile={profile} resetSignal={navTick} onSectionChange={setSubPage} />
          </Suspense>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate} fullBleed={active === 'messenger'}>
      <div key={active} className={active === 'messenger' ? 'view-stage is-full' : 'view-stage'}>
        <Suspense fallback={<div className="view-fallback" aria-busy="true" />}>
          {screens[active] ?? screens.overview}
        </Suspense>
      </div>
      {showCourseForm && (
        <OpenResourceForm
          collectionName="courses"
          category="courses"
          modalTitle="Publier un cours"
          titlePlaceholder="Ex. Chapitre 3 — Fonctions exponentielles"
          classes={availableClasses}
          teacherId={profile.id}
          defaultSubject={profile.subject ?? ''}
          subjects={subjects}
          classSubjectsMap={classSubjectsMap}
          programs={coursePrograms}
          prefill={coursePrefill}
          allowMultiClass
          onClose={() => {
            setShowCourseForm(false);
            setCoursePrefill(null);
          }}
          onCreated={(createdItems) => setCourses((current) => [...createdItems, ...current])}
        />
      )}
      {showPracticeForm && (
        <OpenResourceForm
          collectionName="practice_exercises"
          category="practice_exercises"
          modalTitle="Publier un exercice en libre accès"
          titlePlaceholder="Ex. Série d’entraînement — Équations"
          classes={availableClasses}
          teacherId={profile.id}
          defaultSubject={profile.subject ?? ''}
          subjects={subjects}
          classSubjectsMap={classSubjectsMap}
          programs={coursePrograms}
          allowMultiClass
          onClose={() => setShowPracticeForm(false)}
          onCreated={(createdItems) => setPracticeExercises((current) => [...createdItems, ...current])}
        />
      )}
      {showExerciseForm && (
        <ExerciseForm
          classes={availableClasses}
          teacherId={profile.id}
          onClose={() => setShowExerciseForm(false)}
          onCreated={(created) => setExercises((current) => [created, ...current])}
        />
      )}
      {showEvaluationForm && (
        <EvaluationForm
          classes={availableClasses}
          teacherId={profile.id}
          defaultSubject={profile.subject ?? ''}
          onClose={() => setShowEvaluationForm(false)}
          onCreated={(created) => setEvaluations((current) => [created, ...current])}
        />
      )}
      {showAnnouncementForm && (
        <AnnouncementForm
          teacherId={profile.id}
          onClose={() => setShowAnnouncementForm(false)}
          onCreated={(created) => setAnnouncements((current) => [created, ...current])}
        />
      )}
      {reviewing && (
        <ReviewForm
          submission={reviewing}
          allSubmissions={submissions}
          studentMap={studentMap}
          studentName={studentMap[reviewing.student_id]?.full_name ?? 'Élève'}
          exercise={exercises.find((item) => item.id === reviewing.exercise_id) ?? null}
          onClose={() => setReviewing(null)}
          onSave={saveReview}
          onAiUpdated={(patch) => applyAiUpdate(reviewing.id, patch)}
          onOpenFile={openFile}
        />
      )}
      {readerDoc && (
        <Suspense fallback={null}>
          <DocumentViewer
            path={readerDoc.path}
            title={readerDoc.title}
            onClose={() => setReaderDoc(null)}
          />
        </Suspense>
      )}
    </AppShell>
  );
}

function Overview({
  profile,
  students,
  coursesCount,
  exercises,
  pendingSubmissions,
  myClasses,
  announcements,
  studentMap,
  onNewExercise,
  onReview,
  onNavigate,
}: {
  profile: Profile;
  students: Profile[];
  coursesCount: number;
  exercises: Exercise[];
  pendingSubmissions: Submission[];
  myClasses: ClassInfo[];
  announcements: Announcement[];
  studentMap: StudentsMap;
  onNewExercise: () => void;
  onReview: (item: Submission) => void;
  onNavigate: (id: string) => void;
}) {
  const titleOf = (id: string): string => exercises.find((item) => item.id === id)?.title ?? 'Exercice à rendre';
  const courseStudents = students.filter((s) => s.track !== 'renforcement').length;
  const reinforcementCount = students.filter((s) => s.track === 'renforcement').length;

  return (
    <>
      <PageHeader
        title={`Espace de ${profile.full_name}`}
        subtitle={[
          profile.subject ? profile.subject : null,
          myClasses.length > 0 ? myClasses.map((c) => c.name).join(' · ') : null,
        ]
          .filter(Boolean)
          .join(' · ') || undefined}
        action={
          <button className="btn btn-primary" type="button" onClick={onNewExercise}>
            <Plus size={15} /> Nouvel exercice à rendre
          </button>
        }
      />

      <KpiStrip
        items={[
          { label: 'Élèves en cours', value: courseStudents },
          { label: 'Élèves en renforcement', value: reinforcementCount },
          { label: 'Cours', value: coursesCount },
          { label: 'Exercices à rendre', value: exercises.length },
          { label: 'Rendus à traiter', value: pendingSubmissions.length },
        ]}
      />

      <div className="workspace-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Rendus en attente de correction</h2>
            {pendingSubmissions.length > 0 && (
              <button className="link" type="button" onClick={() => onNavigate('submissions')}>
                Tout voir
              </button>
            )}
          </div>
          {pendingSubmissions.length === 0 ? (
            <EmptyState
              icon={<IconFileCheck size={24} />}
              title="Aucun rendu en attente"
              hint="Les nouveaux devoirs déposés par vos élèves apparaîtront ici."
            />
          ) : (
            pendingSubmissions.slice(0, 5).map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{studentMap[item.student_id]?.full_name ?? 'Élève'}</strong>
                  <MetaLine items={[titleOf(item.exercise_id), formatDateTime(item.created_at)]} />
                </div>
                <button className="btn btn-small btn-primary" type="button" onClick={() => onReview(item)}>
                  Traiter
                </button>
              </div>
            ))
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Annonces récentes</h2>
            <button className="link" type="button" onClick={() => onNavigate('announcements')}>
              Gérer
            </button>
          </div>
          {announcements.length === 0 ? (
            <EmptyState icon={<IconBell size={24} />} title="Aucune annonce" />
          ) : (
            announcements.map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.body.slice(0, 100)}{item.body.length > 100 ? '…' : ''}</small>
                  <MetaLine items={[formatDate(item.created_at)]} />
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </>
  );
}

/* =============== Écrans de gestion =============== */

function StudentsScreen({
  students,
  myClasses,
  classNameOf,
}: {
  students: Profile[];
  myClasses: ClassInfo[];
  classNameOf: (id: string | null) => string;
}) {
  const [queryText, setQueryText] = useState('');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [trackFilter, setTrackFilter] = useState<'all' | 'ecole' | 'renforcement'>('all');
  const [pdfMenuOpen, setPdfMenuOpen] = useState(false);

  const courseTotal = students.filter((s) => s.track !== 'renforcement').length;
  const reinforcementTotal = students.filter((s) => s.track === 'renforcement').length;

  const activeSingleClass = useMemo(() => {
    if (classFilter !== 'all') return myClasses.find((c) => c.id === classFilter) ?? null;
    if (myClasses.length === 1) return myClasses[0];
    return null;
  }, [classFilter, myClasses]);

  const handleDownloadClassPdf = (cls: ClassInfo) => {
    const classStudents = students.filter((s) => s.class_id === cls.id);
    downloadClassRosterPdf(cls.name, classStudents);
    setPdfMenuOpen(false);
  };

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return students.filter((item) => {
      if (classFilter !== 'all' && item.class_id !== classFilter) return false;
      const itemTrack = item.track === 'renforcement' ? 'renforcement' : 'ecole';
      if (trackFilter !== 'all' && itemTrack !== trackFilter) return false;
      const idCode = (item.identifiant ?? identifierOf(item.email)).toLowerCase();
      if (q && !item.full_name.toLowerCase().includes(q) && !idCode.includes(q)) return false;
      return true;
    });
  }, [students, queryText, classFilter, trackFilter]);

  return (
    <>
      <PageHeader
        title="Élèves"
        subtitle={`${courseTotal} en cours · ${reinforcementTotal} en renforcement`}
        action={
          myClasses.length > 0 ? (
            activeSingleClass ? (
              <button
                className="btn"
                type="button"
                onClick={() => handleDownloadClassPdf(activeSingleClass)}
                title={`Télécharger la liste PDF de ${activeSingleClass.name}`}
              >
                <Download size={15} /> Télécharger PDF ({activeSingleClass.name})
              </button>
            ) : (
              <div className="teacher-menu-anchor">
                <button
                  className="btn"
                  type="button"
                  aria-expanded={pdfMenuOpen}
                  onClick={() => setPdfMenuOpen((v) => !v)}
                >
                  <Download size={15} /> Télécharger PDF
                </button>
                {pdfMenuOpen && (
                  <div className="action-menu" role="menu">
                    {myClasses.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleDownloadClassPdf(c)}
                      >
                        {c.name} ({students.filter((s) => s.class_id === c.id).length})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          ) : undefined
        }
      />
      {students.length > 0 && (
        <div className="toolbar">
          <SearchBar
            value={queryText}
            onChange={setQueryText}
            placeholder="Rechercher un nom ou identifiant…"
            label="Rechercher un élève"
          />
          <FilterTabs
            label="Filtrer par voie"
            value={trackFilter}
            onChange={setTrackFilter}
            options={[
              { id: 'all', label: 'Tous', count: students.length },
              { id: 'ecole', label: 'En cours', count: courseTotal },
              { id: 'renforcement', label: 'En renforcement', count: reinforcementTotal },
            ]}
          />
          {myClasses.length > 1 && (
            <select
              className="filter-select"
              aria-label="Filtrer par classe"
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
            >
              <option value="all">Toutes les classes ({students.length})</option>
              {myClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({students.filter((s) => s.class_id === c.id).length})
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState icon={<IconUsers size={24} />} title="Aucun élève" />
      ) : (
        <div className="panel" style={{ padding: 0 }}>
          <div className="table-header">
            <h2>Liste des élèves</h2>
            <span>{filtered.length}</span>
          </div>
          <div className="teacher-raw-list">
            {filtered.map((item) => (
              <div className="teacher-raw-row" key={item.id}>
                <div className="member-cell" style={{ minWidth: 0, flex: 1 }}>
                  <UserAvatar profile={item} size={32} radius={8} />
                  <div className="teacher-raw-info">
                    <span className="teacher-raw-name">{item.full_name}</span>
                    <MetaLine
                      items={[
                        item.identifiant ?? identifierOf(item.email),
                        classNameOf(item.class_id),
                      ]}
                    />
                  </div>
                </div>
                <div className="teacher-row-actions-group">
                  {item.track === 'renforcement' ? (
                    <Badge tone="amber">En renforcement</Badge>
                  ) : (
                    <Badge tone="blue">En cours</Badge>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function OpenResourcesScreen({
  title,
  subtitle,
  actionLabel,
  emptyTitle,
  emptyIcon,
  deleteTitle,
  deleteMessage,
  items,
  classes,
  currentUserId,
  classNameOf,
  onNew,
  onDelete,
  onOpenFile,
}: {
  title: string;
  subtitle: string;
  actionLabel: string;
  emptyTitle: string;
  emptyIcon: ReactNode;
  deleteTitle: string;
  deleteMessage: string;
  items: (CourseItem | PracticeExercise)[];
  classes: ClassInfo[];
  currentUserId: string;
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string, fileName?: string) => void;
}) {
  const [queryText, setQueryText] = useState('');
  const [classFilter, setClassFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<CourseItem | PracticeExercise | null>(null);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return items.filter((item) => {
      if (classFilter !== 'all' && item.class_id !== classFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !(item.description ?? '').toLowerCase().includes(q) &&
        !(item.subject ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [items, queryText, classFilter]);

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        action={
          <button className="btn btn-primary" type="button" onClick={onNew}>
            <Plus size={15} /> {actionLabel}
          </button>
        }
      />
      {items.length > 0 && (
        <div className="toolbar">
          <SearchBar
            value={queryText}
            onChange={setQueryText}
            placeholder="Rechercher…"
            label={`Rechercher dans ${title}`}
          />
          {classes.length > 1 && (
            <select
              className="filter-select"
              aria-label="Filtrer par classe"
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
            >
              <option value="all">Toutes les classes ({items.length})</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({items.filter((i) => i.class_id === c.id).length})
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {filtered.length === 0 ? (
        <EmptyState icon={emptyIcon} title={emptyTitle} />
      ) : (
        <div className="cards">
          {filtered.map((item) => (
            <article className="card" key={item.id}>
              <div className="card-top">
                <MetaLine items={[classNameOf(item.class_id), item.subject, formatDate(item.created_at)]} />
              </div>
              <h3>{item.title}</h3>
              {item.description && (
                <p><LatexText text={item.description} /></p>
              )}
              {item.attachment_url && (
                <div className="attach-card-media">
                  <AttachmentPreview path={item.attachment_url} label={item.attachment_name ?? item.title} />
                </div>
              )}
              <div className="card-actions">
                {item.attachment_url ? (
                  <button
                    className="link"
                    type="button"
                    onClick={() => onOpenFile(item.attachment_url!, item.attachment_name ?? item.title)}
                  >
                    <BookOpen size={13} /> Lire le document
                  </button>
                ) : <span />}
                {item.teacher_id === currentUserId && (
                  <button className="btn btn-danger btn-small" type="button" onClick={() => setPendingDelete(item)}>
                    Supprimer
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title={deleteTitle}
        message={deleteMessage}
        confirmLabel="Supprimer"
        danger
        onConfirm={() => {
          if (!pendingDelete) return;
          onDelete(pendingDelete.id);
          setPendingDelete(null);
        }}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

function EvaluationsScreen({
  evaluations,
  classes,
  currentUserId,
  classNameOf,
  onNew,
  onDelete,
  onOpenFile,
}: {
  evaluations: EvaluationItem[];
  classes: ClassInfo[];
  currentUserId: string;
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string, fileName?: string) => void;
}) {
  const [queryText, setQueryText] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | EvaluationType>('all');
  const [classFilter, setClassFilter] = useState('all');
  const [pendingDelete, setPendingDelete] = useState<EvaluationItem | null>(null);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return evaluations.filter((item) => {
      if (typeFilter !== 'all' && item.eval_type !== typeFilter) return false;
      if (classFilter !== 'all' && item.class_id !== classFilter) return false;
      if (
        q &&
        !item.title.toLowerCase().includes(q) &&
        !(item.description ?? '').toLowerCase().includes(q) &&
        !(item.subject ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [evaluations, queryText, typeFilter, classFilter]);

  return (
    <>
      <PageHeader
        title="Évaluations"
        subtitle="Réservé aux professeurs — invisible pour les élèves"
        action={
          <button className="btn btn-primary" type="button" onClick={onNew}>
            <Plus size={15} /> Nouvelle évaluation
          </button>
        }
      />
      {evaluations.length > 0 && (
        <div className="toolbar">
          <SearchBar
            value={queryText}
            onChange={setQueryText}
            placeholder="Rechercher une évaluation…"
            label="Rechercher une évaluation"
          />
          <FilterTabs
            label="Filtrer par type"
            value={typeFilter}
            onChange={setTypeFilter}
            options={[
              { id: 'all', label: 'Tous', count: evaluations.length },
              { id: 'devoir', label: 'Devoirs', count: evaluations.filter((e) => e.eval_type === 'devoir').length },
              { id: 'controle', label: 'Contrôles', count: evaluations.filter((e) => e.eval_type === 'controle').length },
              { id: 'composition', label: 'Compositions', count: evaluations.filter((e) => e.eval_type === 'composition').length },
              { id: 'examen', label: 'Examens', count: evaluations.filter((e) => e.eval_type === 'examen').length },
            ]}
          />
          {classes.length > 1 && (
            <select
              className="filter-select"
              aria-label="Filtrer par classe"
              value={classFilter}
              onChange={(event) => setClassFilter(event.target.value)}
            >
              <option value="all">Toutes les classes ({evaluations.length})</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({evaluations.filter((i) => i.class_id === c.id).length})
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      {filtered.length === 0 ? (
        <EmptyState icon={<IconEvaluation size={24} />} title="Aucune évaluation" />
      ) : (
        <div className="cards">
          {filtered.map((item) => (
            <article className="card" key={item.id}>
              <div className="card-top">
                <Badge tone="gray">{EVALUATION_LABELS[item.eval_type]}</Badge>
                <MetaLine
                  items={[
                    classNameOf(item.class_id),
                    item.subject,
                    item.planned_at ? `Prévu le ${formatDate(item.planned_at)}` : null,
                  ]}
                />
              </div>
              <h3>{item.title}</h3>
              {item.description && (
                <p><LatexText text={item.description} /></p>
              )}
              {item.attachment_url && (
                <div className="attach-card-media">
                  <AttachmentPreview path={item.attachment_url} label={item.attachment_name ?? item.title} />
                </div>
              )}
              <div className="card-actions">
                {item.attachment_url ? (
                  <button
                    className="link"
                    type="button"
                    onClick={() => onOpenFile(item.attachment_url!, item.attachment_name ?? item.title)}
                  >
                    <BookOpen size={13} /> Lire le sujet
                  </button>
                ) : <span />}
                {item.teacher_id === currentUserId && (
                  <button className="btn btn-danger btn-small" type="button" onClick={() => setPendingDelete(item)}>
                    Supprimer
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer l’évaluation"
        message="Suppression définitive de l’évaluation et de son fichier."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => {
          if (!pendingDelete) return;
          onDelete(pendingDelete.id);
          setPendingDelete(null);
        }}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

function ExercisesScreen({
  exercises,
  currentUserId,
  classNameOf,
  onNew,
  onDelete,
  onOpenFile,
}: {
  exercises: Exercise[];
  currentUserId: string;
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string, fileName?: string) => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<Exercise | null>(null);
  return (
    <>
      <PageHeader
        title="Exercices à rendre"
        action={<button className="btn btn-primary" type="button" onClick={onNew}><Plus size={15} /> Nouvel exercice à rendre</button>}
      />
      {exercises.length === 0 ? (
        <EmptyState icon={<IconNotebook size={24} />} title="Aucun exercice à rendre" />
      ) : (
        <div className="cards">
          {exercises.map((item) => (
            <article className="card" key={item.id}>
              <div className="card-top">
                <MetaLine items={[classNameOf(item.class_id), `Pour le ${formatDate(item.due_at)}`]} />
                {typeof item.total_points === 'number' && <Badge tone="blue">/{item.total_points} pts</Badge>}
              </div>
              <h3>{item.title}</h3>
              <p><LatexText text={item.instruction} /></p>
              {item.bareme && item.bareme.length > 0 && (
                <div className="bareme-compact">
                  <strong>Barème ({item.total_points ?? item.bareme.reduce((s, b) => s + b.max_points, 0)} pts)</strong>
                  <ul>
                    {item.bareme.map((b, idx) => (
                      <li key={idx}>
                        <span>{b.label}</span>
                        <span className="tabular-nums">{b.max_points} pts</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {item.attachment_url && (
                <div className="attach-card-media">
                  <AttachmentPreview path={item.attachment_url} label={item.title} />
                </div>
              )}
              <div className="card-actions">
                {item.attachment_url ? (
                  <button className="link" type="button" onClick={() => onOpenFile(item.attachment_url!, item.title)}>
                    <BookOpen size={13} /> Lire le document
                  </button>
                ) : <span />}
                {item.teacher_id === currentUserId && (
                  <button className="btn btn-danger btn-small" type="button" onClick={() => setPendingDelete(item)}>Supprimer</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer l’exercice à rendre"
        message="Suppression définitive de l’exercice et de son fichier."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { if (!pendingDelete) return; onDelete(pendingDelete.id); setPendingDelete(null); }}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

function SubmissionsScreen({
  submissions,
  studentMap,
  exercises,
  onReview,
  onOpenFile,
}: {
  submissions: Submission[];
  studentMap: StudentsMap;
  exercises: Exercise[];
  onReview: (item: Submission) => void;
  onOpenFile: (path: string, fileName?: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'submitted' | 'graded' | 'flagged'>('all');
  const [showAnalyzer, setShowAnalyzer] = useState(false);
  const titleOf = (id: string): string => exercises.find((item) => item.id === id)?.title ?? 'Exercice à rendre';

  const analysisById = useMemo(() => {
    const map: Record<string, { report: DetectionReport; cohort: CohortMatch[] }> = {};
    const byExercise = new Map<string, Submission[]>();
    for (const item of submissions) {
      const group = byExercise.get(item.exercise_id) ?? [];
      group.push(item);
      byExercise.set(item.exercise_id, group);
    }
    for (const item of submissions) {
      const text = item.note ?? '';
      const report = analyzeSubmissionText(text);
      const peers = (byExercise.get(item.exercise_id) ?? []).map((p) => ({
        id: p.id,
        studentId: p.student_id,
        text: p.note ?? '',
      }));
      const cohort = computeCohortMatches({ id: item.id, text }, peers, 35);
      map[item.id] = { report, cohort };
    }
    return map;
  }, [submissions]);

  const flaggedCount = useMemo(
    () =>
      submissions.filter((item) => {
        const entry = analysisById[item.id];
        const geminiFlag = item.ai_verdict === 'ai' || item.ai_verdict === 'suspect';
        return (
          geminiFlag ||
          Boolean(
            entry &&
              (entry.report.verdict === 'ai' ||
                entry.report.verdict === 'suspect' ||
                entry.cohort.length > 0),
          )
        );
      }).length,
    [submissions, analysisById],
  );

  const filtered = submissions.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'flagged') {
      const entry = analysisById[item.id];
      const geminiFlag = item.ai_verdict === 'ai' || item.ai_verdict === 'suspect';
      return (
        geminiFlag ||
        Boolean(
          entry &&
            (entry.report.verdict === 'ai' ||
              entry.report.verdict === 'suspect' ||
              entry.cohort.length > 0),
        )
      );
    }
    return item.status === filter;
  });

  return (
    <>
      <PageHeader
        title="Rendus"
        action={
          <button className="btn" type="button" onClick={() => setShowAnalyzer(true)}>
            <FileSearch size={15} /> Analyser un texte
          </button>
        }
      />
      {submissions.length > 0 && (
        <div className="toolbar">
          <FilterTabs
            label="Filtrer par statut"
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'all', label: 'Tous', count: submissions.length },
              { id: 'submitted', label: 'À traiter', count: submissions.filter((s) => s.status === 'submitted').length },
              { id: 'graded', label: 'Traités', count: submissions.filter((s) => s.status === 'graded').length },
              { id: 'flagged', label: 'Alertes IA', count: flaggedCount },
            ]}
          />
        </div>
      )}
      {filtered.length === 0 ? (
        <EmptyState icon={<IconFileCheck size={24} />} title="Aucun rendu" />
      ) : (
        <div className="panel" style={{ padding: 0 }}>
          <div className="table-header">
            <h2>Copies reçues</h2>
            <span>{filtered.length}</span>
          </div>
          <div className="teacher-raw-list">
            {filtered.map((item) => {
              const entry = analysisById[item.id];
              const ex = exercises.find((e) => e.id === item.exercise_id);
              const totalPts = ex?.total_points ?? 20;
              const aiTone = item.ai_verdict === 'ai' ? 'red' : item.ai_verdict === 'suspect' ? 'amber' : 'green';
              const aiLabel = item.ai_verdict === 'ai' ? 'IA probable' : item.ai_verdict === 'suspect' ? 'Suspect' : 'Humain';
              const gradeSummary =
                typeof item.grade === 'number'
                  ? `Note : ${item.grade}/20`
                  : typeof item.ai_suggested_grade === 'number'
                    ? `IA : ${item.ai_suggested_grade}/${totalPts}`
                    : null;
              return (
                <div className="teacher-raw-row" key={item.id}>
                  <div className="teacher-raw-info">
                    <span className="teacher-raw-name">
                      {studentMap[item.student_id]?.full_name ?? 'Élève'} · {titleOf(item.exercise_id)}
                    </span>
                    <MetaLine
                      items={[
                        formatDateTime(item.created_at),
                        gradeSummary,
                        item.status === 'graded' ? 'Traité' : 'À traiter',
                      ]}
                    />
                  </div>
                  <div className="teacher-row-actions-group">
                    {typeof item.ai_score === 'number' && item.ai_verdict ? (
                      <Badge tone={aiTone}>{aiLabel} · {item.ai_score}%</Badge>
                    ) : entry ? (
                      <AiVerdictBadge report={entry.report} cohortCount={entry.cohort.length} />
                    ) : null}
                    {item.attachment_url && (
                      <button
                        className="btn btn-small"
                        type="button"
                        onClick={() => onOpenFile(item.attachment_url!, `Copie de ${studentMap[item.student_id]?.full_name ?? 'Élève'}`)}
                      >
                        <BookOpen size={13} /> Lire
                      </button>
                    )}
                    <button className="btn btn-small btn-primary" type="button" onClick={() => onReview(item)}>
                      {item.status === 'graded' ? 'Modifier' : 'Traiter'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {showAnalyzer && (
        <Suspense fallback={null}>
          <AiAnalyzerModal onClose={() => setShowAnalyzer(false)} />
        </Suspense>
      )}
    </>
  );
}

function AnnouncementsScreen({
  announcements,
  currentUserId,
  onNew,
  onDelete,
}: {
  announcements: Announcement[];
  currentUserId: string;
  onNew: () => void;
  onDelete: (id: string) => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<Announcement | null>(null);
  return (
    <>
      <PageHeader
        title="Annonces"
        action={<button className="btn btn-primary" type="button" onClick={onNew}><Plus size={15} /> Nouvelle annonce</button>}
      />
      {announcements.length === 0 ? (
        <EmptyState icon={<IconBell size={24} />} title="Aucune annonce" />
      ) : (
        <div className="cards">
          {announcements.map((item) => (
            <article className="card" key={item.id}>
              <MetaLine items={[formatDate(item.created_at)]} />
              <h3>{item.title}</h3>
              <p>{item.body}</p>
              <div className="card-actions">
                <span />
                {item.author_id === currentUserId && (
                  <button className="btn btn-danger btn-small" type="button" onClick={() => setPendingDelete(item)}>Supprimer</button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer l’annonce"
        message="Suppression définitive de l’annonce."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { if (!pendingDelete) return; onDelete(pendingDelete.id); setPendingDelete(null); }}
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}

function OpenResourceForm({
  collectionName,
  category,
  modalTitle,
  titlePlaceholder,
  classes,
  teacherId,
  defaultSubject,
  subjects = [],
  classSubjectsMap = {},
  programs = [],
  prefill = null,
  allowMultiClass = false,
  onClose,
  onCreated,
}: {
  collectionName: 'courses' | 'practice_exercises';
  category: SchoolFileCategory;
  modalTitle: string;
  titlePlaceholder: string;
  classes: ClassInfo[];
  teacherId: string;
  defaultSubject: string;
  subjects?: Subject[];
  classSubjectsMap?: ClassSubjectsMap;
  programs?: CourseProgram[];
  prefill?: { classIds: string[]; subject: string; title: string } | null;
  allowMultiClass?: boolean;
  onClose: () => void;
  onCreated: (items: CourseItem[]) => void;
}) {
  const initialClassIds = useMemo(() => {
    if (prefill?.classIds?.length) return prefill.classIds;
    return classes[0]?.id ? [classes[0].id] : [];
  }, [prefill, classes]);

  const [title, setTitle] = useState(prefill?.title ?? '');
  const [description, setDescription] = useState('');
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>(initialClassIds);
  const [subject, setSubject] = useState(prefill?.subject ?? defaultSubject);
  const [file, setFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const toggleClassId = (id: string): void => {
    setSelectedClassIds((current) => {
      if (!allowMultiClass) return [id];
      if (current.includes(id)) return current.filter((c) => c !== id);
      return [...current, id];
    });
  };

  const suggestedSubjects = useMemo(() => {
    const affiliated = new Set<string>();
    for (const cid of selectedClassIds) {
      for (const s of classSubjectsMap[cid] ?? []) affiliated.add(s);
    }
    const all = new Set<string>(affiliated);
    if (defaultSubject.trim()) all.add(defaultSubject.trim());
    for (const s of subjects) all.add(s.name);
    return {
      affiliated,
      list: [...all].sort((a, b) => a.localeCompare(b, 'fr')),
    };
  }, [selectedClassIds, classSubjectsMap, defaultSubject, subjects]);

  const matchingProgramItems = useMemo(() => {
    const firstClass = selectedClassIds[0];
    const cleanSubj = subject.trim().toLowerCase();
    if (!firstClass || !cleanSubj) return [];
    const targetId = courseProgramDocId(firstClass, subject);
    const prog = programs.find(
      (p) =>
        p.id === targetId ||
        (p.class_id === firstClass && p.subject.trim().toLowerCase() === cleanSubj),
    );
    return prog?.items ?? [];
  }, [programs, selectedClassIds, subject]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (selectedClassIds.length === 0) {
      setError('Sélectionnez au moins une classe concernée.');
      return;
    }
    setBusy(true);
    setError(null);
    let attachmentPath: string | null = linkUrl.trim() || null;
    const attachmentName: string | null = file ? file.name : null;
    if (file) {
      const uploaded = await uploadSchoolFile(file, category, teacherId);
      if (uploaded.error || !uploaded.path) {
        setBusy(false);
        setError(uploaded.error ?? 'Le fichier n’a pas pu être envoyé.');
        return;
      }
      attachmentPath = uploaded.path;
    }
    const cleanSubject = subject.trim() || null;
    const cleanDescription = description.trim() || null;
    const cleanTitle = title.trim();
    try {
      const createdList: CourseItem[] = [];
      for (const cid of selectedClassIds) {
        const docRef = await addDoc(collection(db, collectionName), {
          class_id: cid,
          teacher_id: teacherId,
          subject: cleanSubject,
          title: cleanTitle,
          description: cleanDescription,
          attachment_url: attachmentPath,
          attachment_name: attachmentName,
          created_at: serverTimestamp(),
        });
        createdList.push({
          id: docRef.id,
          class_id: cid,
          teacher_id: teacherId,
          subject: cleanSubject,
          title: cleanTitle,
          description: cleanDescription,
          attachment_url: attachmentPath,
          attachment_name: attachmentName,
          created_at: new Date().toISOString(),
        });
      }
      onCreated(createdList);
      onClose();
    } catch {
      if (file && attachmentPath) await removeSchoolFile(attachmentPath);
      setError('La publication a échoué. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={modalTitle} onClose={onClose} wide={allowMultiClass}>
      <form onSubmit={submit}>
        {allowMultiClass ? (
          <div className="field">
            <span className="field-label">
              <span>Classes concernées ({selectedClassIds.length})</span>
              <em>Ce contenu sera visible uniquement par les classes cochées</em>
            </span>
            <div className="course-class-grid" role="group" aria-label="Classes concernées">
              {classes.map((item) => {
                const checked = selectedClassIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={checked}
                    className={`course-class-tile${checked ? ' is-selected' : ''}`}
                    onClick={() => toggleClassId(item.id)}
                  >
                    <span className="course-class-check">
                      {checked && <Check size={13} />}
                    </span>
                    <span>{item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <Field label="Classe">
            <select value={selectedClassIds[0] ?? ''} onChange={(event) => setSelectedClassIds([event.target.value])}>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
        )}

        <Field label="Matière" hint={suggestedSubjects.affiliated.size > 0 ? 'affiliée à la classe ou libre' : 'facultatif'}>
          {suggestedSubjects.list.length > 0 && (
            <div className="program-chip-row" style={{ marginBottom: 8 }}>
              {suggestedSubjects.list.map((s) => (
                <button
                  key={s}
                  type="button"
                  className={`program-tab-btn${subject.trim().toLowerCase() === s.toLowerCase() ? ' is-active' : ''}`}
                  onClick={() => setSubject(s)}
                >
                  <span>{s}</span>
                  {suggestedSubjects.affiliated.has(s) && <Check size={12} />}
                </button>
              ))}
            </div>
          )}
          <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Ex. Physique-Chimie" />
        </Field>

        {matchingProgramItems.length > 0 && (
          <Field label="Chapitre du programme" hint="facultatif">
            <select
              value=""
              onChange={(event) => {
                const chosen = matchingProgramItems.find((item) => item.id === event.target.value);
                if (chosen) {
                  setTitle(chosen.title);
                  if (chosen.notes && !description.trim()) setDescription(chosen.notes);
                }
              }}
            >
              <option value="">Choisir un chapitre du programme pour préremplir…</option>
              {matchingProgramItems.map((item, idx) => (
                <option key={item.id} value={item.id}>
                  {String(idx + 1).padStart(2, '0')}. {item.title}{item.done ? ' ✓' : ''}
                </option>
              ))}
            </select>
          </Field>
        )}

        <Field label="Titre">
          <input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder={titlePlaceholder} />
        </Field>
        <Field label="Description" hint="facultatif">
          <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Contenu ou chapitres…" />
        </Field>
        <Field label="Fichier" hint="PDF, Word ou image">
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Ou lien document" hint="facultatif">
          <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://…" />
        </Field>
        {file && <small className="file-chip"><span>{file.name}</span></small>}
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Publication…' : selectedClassIds.length > 1 ? `Publier (${selectedClassIds.length} classes)` : 'Publier'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function EvaluationForm({
  classes,
  teacherId,
  defaultSubject,
  onClose,
  onCreated,
}: {
  classes: ClassInfo[];
  teacherId: string;
  defaultSubject: string;
  onClose: () => void;
  onCreated: (item: EvaluationItem) => void;
}) {
  const [title, setTitle] = useState('');
  const [evalType, setEvalType] = useState<EvaluationType>('devoir');
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [subject, setSubject] = useState(defaultSubject);
  const [plannedDate, setPlannedDate] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!classId) {
      setError('Choisissez une classe.');
      return;
    }
    setBusy(true);
    setError(null);
    let attachmentPath: string | null = linkUrl.trim() || null;
    const attachmentName: string | null = file ? file.name : null;
    if (file) {
      const uploaded = await uploadSchoolFile(file, 'evaluations', teacherId);
      if (uploaded.error || !uploaded.path) {
        setBusy(false);
        setError(uploaded.error ?? 'Le fichier n’a pas pu être envoyé.');
        return;
      }
      attachmentPath = uploaded.path;
    }
    const cleanSubject = subject.trim() || null;
    const cleanDescription = description.trim() || null;
    const plannedIso = plannedDate ? new Date(`${plannedDate}T08:00:00`).toISOString() : null;
    try {
      const docRef = await addDoc(collection(db, 'evaluations'), {
        class_id: classId,
        teacher_id: teacherId,
        subject: cleanSubject,
        eval_type: evalType,
        title: title.trim(),
        description: cleanDescription,
        planned_at: plannedIso,
        attachment_url: attachmentPath,
        attachment_name: attachmentName,
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        class_id: classId,
        teacher_id: teacherId,
        subject: cleanSubject,
        eval_type: evalType,
        title: title.trim(),
        description: cleanDescription,
        planned_at: plannedIso,
        attachment_url: attachmentPath,
        attachment_name: attachmentName,
        created_at: new Date().toISOString(),
      });
      onClose();
    } catch {
      if (file && attachmentPath) await removeSchoolFile(attachmentPath);
      setError('L’évaluation n’a pas pu être enregistrée. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Nouvelle évaluation" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Titre">
          <input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex. Devoir surveillé n°1" />
        </Field>
        <div className="form-grid">
          <Field label="Type">
            <select value={evalType} onChange={(event) => setEvalType(event.target.value as EvaluationType)}>
              <option value="devoir">Devoir</option>
              <option value="controle">Contrôle</option>
              <option value="composition">Composition</option>
              <option value="examen">Examen</option>
            </select>
          </Field>
          <Field label="Classe">
            <select value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="form-grid">
          <Field label="Matière" hint="facultatif">
            <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Ex. Mathématiques" />
          </Field>
          <Field label="Date prévue" hint="facultatif">
            <input type="date" value={plannedDate} onChange={(event) => setPlannedDate(event.target.value)} />
          </Field>
        </div>
        <Field label="Consigne / barème" hint="facultatif">
          <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Durée, barème, notes internes…" />
        </Field>
        <Field label="Fichier" hint="PDF, Word ou image">
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Ou lien document" hint="facultatif">
          <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://…" />
        </Field>
        {file && <small className="file-chip"><span>{file.name}</span></small>}
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ExerciseForm({ classes, teacherId, onClose, onCreated }: { classes: ClassInfo[]; teacherId: string; onClose: () => void; onCreated: (item: Exercise) => void }) {
  const [title, setTitle] = useState('');
  const [instruction, setInstruction] = useState('');
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [dueAt, setDueAt] = useState('');
  const [bareme, setBareme] = useState<BaremeItem[]>([
    { label: 'Exactitude du raisonnement', max_points: 10 },
    { label: 'Rigueur des calculs et formules', max_points: 6 },
    { label: 'Présentation et clarté', max_points: 4 },
  ]);
  const [file, setFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const totalPoints = useMemo(
    () => Math.round(bareme.reduce((sum, row) => sum + (Number.isFinite(row.max_points) && row.max_points > 0 ? row.max_points : 0), 0) * 4) / 4,
    [bareme],
  );

  const addCriterion = (): void => {
    if (bareme.length >= 15) return;
    setBareme((cur) => [...cur, { label: '', max_points: 2 }]);
  };

  const updateCriterion = (index: number, patch: Partial<BaremeItem>): void => {
    setBareme((cur) => cur.map((row, idx) => (idx === index ? { ...row, ...patch } : row)));
  };

  const removeCriterion = (index: number): void => {
    setBareme((cur) => cur.filter((_, idx) => idx !== index));
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!dueAt || !classId) {
      setError(!dueAt ? 'Choisissez une échéance.' : 'Choisissez une classe.');
      return;
    }
    const cleanBareme = bareme
      .map((b) => ({ label: b.label.trim().slice(0, 120), max_points: Math.round(Number(b.max_points) * 4) / 4 }))
      .filter((b) => b.label.length > 0 && Number.isFinite(b.max_points) && b.max_points > 0);
    const computedTotal = Math.round(cleanBareme.reduce((sum, b) => sum + b.max_points, 0) * 4) / 4;
    if (cleanBareme.length > 0 && (computedTotal < 1 || computedTotal > 100)) {
      setError('Le total du barème doit être compris entre 1 et 100 points.');
      return;
    }
    setBusy(true);
    setError(null);
    let attachmentPath: string | null = linkUrl.trim() || null;
    if (file) {
      const uploaded = await uploadSchoolFile(file, 'exercises', teacherId);
      if (uploaded.error || !uploaded.path) {
        setBusy(false);
        setError(uploaded.error ?? 'Le fichier n’a pas pu être envoyé.');
        return;
      }
      attachmentPath = uploaded.path;
    }
    const isoDue = new Date(dueAt).toISOString();
    const docData: Record<string, unknown> = {
      class_id: classId,
      teacher_id: teacherId,
      title: title.trim(),
      instruction: instruction.trim(),
      due_at: isoDue,
      attachment_url: attachmentPath,
      created_at: serverTimestamp(),
    };
    if (cleanBareme.length > 0) {
      docData.total_points = computedTotal;
      docData.bareme = cleanBareme;
    } else {
      docData.total_points = 20;
    }
    try {
      const docRef = await addDoc(collection(db, 'exercises'), docData);
      onCreated({
        id: docRef.id,
        class_id: classId,
        teacher_id: teacherId,
        title: title.trim(),
        instruction: instruction.trim(),
        due_at: isoDue,
        attachment_url: attachmentPath,
        total_points: cleanBareme.length > 0 ? computedTotal : 20,
        bareme: cleanBareme.length > 0 ? cleanBareme : undefined,
        created_at: new Date().toISOString(),
      });
      onClose();
    } catch {
      if (file && attachmentPath) await removeSchoolFile(attachmentPath);
      setError('L’exercice n’a pas pu être publié. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Nouvel exercice à rendre" onClose={onClose} wide>
      <form onSubmit={submit}>
        <Field label="Titre"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex. Devoir de physique n°2" /></Field>
        <Field label="Consigne" hint="LaTeX accepté : $x^2$, $$\\frac{a}{b}$$">
          <textarea required rows={4} value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="Instructions détaillées… Ex. Résoudre $x^2 - 4 = 0$." />
        </Field>
        {instruction.includes('$') && (
          <div className="quiz-latex-preview" style={{ marginBottom: 14 }}>
            <small className="muted">Aperçu LaTeX :</small>
            <LatexText text={instruction} />
          </div>
        )}
        <div className="form-grid">
          <Field label="Classe">
            <select value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          <Field label="Échéance"><input required type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></Field>
        </div>

        <div className="bareme-editor">
          <div className="panel-head" style={{ marginBottom: 8 }}>
            <strong>Barème de notation ({totalPoints} pts)</strong>
            <button className="btn btn-small" type="button" onClick={addCriterion} disabled={bareme.length >= 15}>
              <Plus size={13} /> Critère
            </button>
          </div>
          {bareme.length === 0 ? (
            <small className="muted">Aucun critère détaillé — notation libre sur 20 points.</small>
          ) : (
            bareme.map((row, idx) => (
              <div className="bareme-row" key={idx}>
                <input
                  value={row.label}
                  onChange={(event) => updateCriterion(idx, { label: event.target.value })}
                  placeholder="Ex. Méthode et justification"
                  aria-label={`Critère ${idx + 1}`}
                />
                <input
                  type="number"
                  min={0.5}
                  max={100}
                  step={0.5}
                  value={row.max_points}
                  onChange={(event) => updateCriterion(idx, { max_points: Number(event.target.value) })}
                  aria-label={`Points critère ${idx + 1}`}
                />
                <button
                  className="icon-btn"
                  type="button"
                  aria-label="Retirer ce critère"
                  onClick={() => removeCriterion(idx)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))
          )}
        </div>

        <Field label="Fichier" hint="PDF, Word ou image">
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Ou lien document" hint="facultatif">
          <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://…" />
        </Field>
        {file && <small className="file-chip"><span>{file.name}</span></small>}
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Publication…' : 'Publier'}</button>
        </div>
      </form>
    </Modal>
  );
}

function AnnouncementForm({ teacherId, onClose, onCreated }: { teacherId: string; onClose: () => void; onCreated: (item: Announcement) => void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    try {
      const docRef = await addDoc(collection(db, 'announcements'), {
        author_id: teacherId,
        title: title.trim(),
        body: body.trim(),
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        author_id: teacherId,
        title: title.trim(),
        body: body.trim(),
        created_at: new Date().toISOString(),
      });
      onClose();
    } catch {
      setError('L’annonce n’a pas pu être publiée. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Nouvelle annonce" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Titre"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Objet de l’annonce…" /></Field>
        <Field label="Message"><textarea required rows={5} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Contenu…" /></Field>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Publication…' : 'Publier'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ReviewForm({
  submission,
  allSubmissions,
  studentMap,
  studentName,
  exercise,
  onClose,
  onSave,
  onAiUpdated,
  onOpenFile,
}: {
  submission: Submission;
  allSubmissions: Submission[];
  studentMap: StudentsMap;
  studentName: string;
  exercise: Exercise | null;
  onClose: () => void;
  onSave: (feedback: string, grade: number | null) => Promise<string | null>;
  onAiUpdated: (patch: Partial<Submission>) => void;
  onOpenFile: (path: string, fileName?: string) => void;
}) {
  const exerciseTitle = exercise?.title ?? 'Exercice à rendre';
  const totalPoints = exercise?.total_points ?? 20;
  const normalizedAiGradeOn20 =
    typeof submission.ai_suggested_grade === 'number' && totalPoints > 0
      ? Math.round((submission.ai_suggested_grade / totalPoints) * 20 * 4) / 4
      : null;

  const [feedback, setFeedback] = useState(submission.feedback ?? '');
  const [gradeInput, setGradeInput] = useState(
    typeof submission.grade === 'number' ? String(submission.grade) : '',
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const combinedText = [submission.note ?? '', extractedText ?? ''].filter(Boolean).join('\n\n');
  const report = useMemo(() => analyzeSubmissionText(combinedText), [combinedText]);
  const cohortMatches = useMemo(() => {
    const peers = allSubmissions
      .filter((item) => item.exercise_id === submission.exercise_id)
      .map((item) => ({
        id: item.id,
        studentId: item.student_id,
        text: item.note ?? '',
      }));
    return computeCohortMatches({ id: submission.id, text: combinedText }, peers, 35);
  }, [allSubmissions, submission.exercise_id, submission.id, combinedText]);

  const scanAttachment = async (): Promise<void> => {
    if (!submission.attachment_url || scanning) return;
    setScanning(true);
    setScanError(null);
    const res = await extractTextFromStoredAttachment(submission.attachment_url);
    setScanning(false);
    if (!res.text) {
      setScanError(res.reason ?? 'Impossible de lire le fichier.');
      return;
    }
    setExtractedText(res.text);
  };

  const runGeminiAnalysis = async (): Promise<void> => {
    if (aiBusy) return;
    setAiBusy(true);
    setAiError(null);
    try {
      let attachmentPayload: { mimeType: string; dataBase64: string; name?: string } | null = null;
      if (submission.attachment_url) {
        const fetched = await storedAttachmentToBase64(submission.attachment_url);
        if (
          fetched &&
          (fetched.mimeType.startsWith('image/') || fetched.mimeType === 'application/pdf')
        ) {
          attachmentPayload = fetched;
        }
      }
      const res = await requestSubmissionAnalysis({
        exerciseTitle,
        exerciseInstruction: exercise?.instruction ?? '',
        bareme: exercise?.bareme ?? [],
        totalPoints,
        studentText: combinedText || undefined,
        attachment: attachmentPayload,
        heuristicSummary: combinedText
          ? {
              score: report.score,
              verdict: report.verdict,
              reasons: report.reasons,
              cohortMaxSimilarity: cohortMatches[0]?.similarity ?? 0,
            }
          : null,
      });

      const patchData = {
        ai_score: Math.max(0, Math.min(100, Math.round(res.ai_detection.score))),
        ai_verdict: res.ai_detection.verdict,
        ai_confidence: res.ai_detection.confidence,
        ai_reasons: (res.ai_detection.reasons ?? []).slice(0, 8),
        ai_suggested_grade: Math.max(0, Math.min(100, Number(res.grading.suggested_grade))),
        ai_feedback: (res.grading.feedback ?? '').slice(0, 4000) || null,
        ai_criteria: (res.grading.criteria_scores ?? []).slice(0, 15),
        ai_forensic_signals: (res.ai_detection.forensic_signals ?? []).slice(0, 10),
        ai_handwriting_note: res.ai_detection.handwriting_note ? res.ai_detection.handwriting_note.slice(0, 1000) : null,
        ai_analyzed_at: res.analyzed_at || new Date().toISOString(),
      };

      await updateDoc(doc(db, 'submissions', submission.id), {
        ...patchData,
        updated_at: serverTimestamp(),
      });
      onAiUpdated(patchData);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'L’analyse IA a échoué.');
    } finally {
      setAiBusy(false);
    }
  };

  const applyAiSuggestion = (): void => {
    if (normalizedAiGradeOn20 !== null) {
      setGradeInput(String(normalizedAiGradeOn20));
    }
    if (submission.ai_feedback && !feedback.trim()) {
      setFeedback(submission.ai_feedback.slice(0, 3000));
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const raw = gradeInput.trim().replace(',', '.');
    const parsedGrade = raw === '' ? null : Number(raw);
    if (parsedGrade !== null && (!Number.isFinite(parsedGrade) || parsedGrade < 0 || parsedGrade > 20)) {
      setError('Saisissez une note valide entre 0 et 20.');
      return;
    }
    setBusy(true);
    setError(null);
    const message = await onSave(feedback, parsedGrade);
    setBusy(false);
    if (message) setError(message);
  };

  const aiTone = submission.ai_verdict === 'ai' ? 'red' : submission.ai_verdict === 'suspect' ? 'amber' : 'green';

  return (
    <Modal title="Correction du rendu" onClose={onClose} wide>
      <p className="modal-sub">{studentName} · {exerciseTitle}</p>
      {submission.note && (
        <div className="note-box">
          <LatexText text={submission.note} />
        </div>
      )}
      {submission.attachment_url && (
        <>
          <div className="attach-card-media">
            <AttachmentPreview path={submission.attachment_url} label={`Copie de ${studentName}`} />
          </div>
          <div className="ai-attachment-bar">
            <button
              className="link"
              type="button"
              onClick={() => onOpenFile(submission.attachment_url!, `Copie de ${studentName}`)}
            >
              <BookOpen size={13} /> Lire la copie dans le lecteur interne
            </button>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className="btn btn-small"
                type="button"
                disabled={scanning}
                onClick={() => void scanAttachment()}
              >
                <FileSearch size={13} /> {scanning ? 'Lecture…' : extractedText ? 'Texte extrait' : 'Extraire le texte'}
              </button>
              <button
                className="btn btn-small btn-primary"
                type="button"
                disabled={aiBusy}
                onClick={() => void runGeminiAnalysis()}
              >
                <Sparkles size={13} /> {aiBusy ? 'Analyse IA…' : submission.ai_analyzed_at ? 'Relancer l’analyse IA' : 'Lancer l’analyse IA & barème'}
              </button>
            </div>
          </div>
        </>
      )}
      {!submission.attachment_url && (
        <div className="ai-attachment-bar">
          <span className="muted" style={{ fontSize: 12.5 }}>Rendu texte uniquement</span>
          <button
            className="btn btn-small btn-primary"
            type="button"
            disabled={aiBusy || !combinedText}
            onClick={() => void runGeminiAnalysis()}
          >
            <Sparkles size={13} /> {aiBusy ? 'Analyse IA…' : submission.ai_analyzed_at ? 'Relancer l’analyse IA' : 'Lancer l’analyse IA & barème'}
          </button>
        </div>
      )}

      {scanError && <div className="form-error" role="alert">{scanError}</div>}
      {aiError && <div className="form-error" role="alert">{aiError}</div>}

      {submission.ai_analyzed_at && (
        <div className="ai-gemini-card">
          <div className="ai-panel-head">
            <div className="ai-score-block">
              <div className={`ai-score-value tone-${aiTone}`}>
                {submission.ai_score ?? 0}%
              </div>
              <div>
                <strong>Détection IA approfondie (forensique + vision)</strong>
                <small>
                  Verdict :{' '}
                  {submission.ai_verdict === 'ai'
                    ? 'Probablement généré par IA'
                    : submission.ai_verdict === 'suspect'
                      ? 'Indice mixte / suspect'
                      : 'Rédaction humaine probable'}
                  {submission.ai_confidence ? ` · Confiance : ${submission.ai_confidence}` : ''}
                </small>
              </div>
            </div>
            {typeof submission.ai_suggested_grade === 'number' && (
              <Badge tone="blue">
                Note IA : {submission.ai_suggested_grade}/{totalPoints}
                {totalPoints !== 20 && normalizedAiGradeOn20 !== null ? ` (${normalizedAiGradeOn20}/20)` : ''}
              </Badge>
            )}
          </div>

          {submission.ai_handwriting_note && (
            <div className="note-box" style={{ marginBottom: 0 }}>
              <strong><ShieldAlert size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />Analyse manuscrit / photo :</strong>{' '}
              {submission.ai_handwriting_note}
            </div>
          )}

          {submission.ai_reasons && submission.ai_reasons.length > 0 && (
            <ul className="ai-reasons">
              {submission.ai_reasons.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          )}

          {submission.ai_forensic_signals && submission.ai_forensic_signals.length > 0 && (
            <div className="ai-forensic-list">
              {submission.ai_forensic_signals.map((sig, i) => (
                <div className="ai-forensic-row" key={i}>
                  <Badge tone={sig.indicator === 'ai' ? 'red' : sig.indicator === 'mixed' ? 'amber' : 'green'}>
                    {sig.label}
                  </Badge>
                  <span>{sig.detail}</span>
                </div>
              ))}
            </div>
          )}

          {submission.ai_criteria && submission.ai_criteria.length > 0 && (
            <div className="ai-criteria-table">
              <strong>Détail du barème proposé par l’IA</strong>
              <ul>
                {submission.ai_criteria.map((c, i) => (
                  <li key={i}>
                    <div>
                      <strong>{c.label}</strong>
                      {c.comment && <small><LatexText text={c.comment} /></small>}
                    </div>
                    <span className="tabular-nums"><strong>{c.score}</strong> / {c.max_points}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {submission.ai_feedback && (
            <div className="note-box" style={{ marginBottom: 0 }}>
              <strong>Appréciation suggérée :</strong>
              <div style={{ marginTop: 4 }}><LatexText text={submission.ai_feedback} /></div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button className="btn btn-small" type="button" onClick={applyAiSuggestion}>
              <CheckCircle2 size={13} /> Appliquer la note et l’appréciation IA
            </button>
          </div>
        </div>
      )}

      <div style={{ marginTop: 12 }}>
        <Suspense fallback={null}>
          <AiDetectionPanel
            report={report}
            cohortMatches={cohortMatches}
            studentNameOf={(id) => studentMap[id]?.full_name ?? 'Élève'}
          />
        </Suspense>
      </div>

      <form onSubmit={submit} style={{ marginTop: 14 }}>
        <div className="form-grid">
          <Field label="Note finale (/20)" hint="laisser vide pour ne pas noter">
            <input
              type="number"
              min={0}
              max={20}
              step={0.25}
              value={gradeInput}
              onChange={(event) => setGradeInput(event.target.value)}
              placeholder="Ex. 15.5"
            />
          </Field>
          <div className="field">
            <span className="field-label">Barème de l’exercice</span>
            <div className="note-box" style={{ marginBottom: 0, padding: '8px 12px' }}>
              {exercise?.bareme && exercise.bareme.length > 0
                ? `${exercise.bareme.length} critères · total /${totalPoints} pts`
                : `Notation sur ${totalPoints} pts`}
            </div>
          </div>
        </div>
        <Field label="Commentaire de correction" hint="LaTeX accepté · 3000 car. max">
          <textarea rows={4} maxLength={3000} value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Appréciation et conseils pour l’élève…" />
        </Field>
        {feedback.includes('$') && (
          <div className="quiz-latex-preview" style={{ marginBottom: 12 }}>
            <LatexText text={feedback} />
          </div>
        )}
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Valider la correction'}</button>
        </div>
      </form>
    </Modal>
  );
}
