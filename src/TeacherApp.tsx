import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { addDoc, collection, deleteDoc, doc, getDocs, limit, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { Download, ExternalLink, FileSearch, Plus } from 'lucide-react';
import SettingsScreen from '@/SettingsScreen';
import Messenger from '@/Messenger';
import Mailbox from '@/Mailbox';
import AppShell, { type NavEntry } from '@/AppShell';
import UserAvatar from '@/components/UserAvatar';
import { AiAnalyzerModal, AiDetectionPanel, AiVerdictBadge } from '@/components/AiDetectionPanel';
import { AttachmentPreview } from '@/components/AttachmentPreview';
import { Badge, ConfirmDialog, EmptyState, Field, FilterTabs, KpiStrip, MetaLine, Modal, PageHeader, SearchBar } from '@/components/ui';
import { analyzeSubmissionText, computeCohortMatches, type CohortMatch, type DetectionReport } from '@/lib/aiDetector';
import { downloadClassRosterPdf } from '@/lib/classPdf';
import { db, FIRESTORE_EPOCH, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import { createSchoolFileUrl, isSafeMediaUrl, removeSchoolFile, sanitizeDownloadName, uploadSchoolFile, type SchoolFileCategory } from '@/lib/storage';
import { fetchProfilesOfStudents, fetchTeacherAssignmentDetails, subscribeClasses } from '@/lib/school';
import { extractTextFromStoredAttachment } from '@/lib/submissionText';
import {
  formatDate,
  formatDateTime,
  identifierOf,
  type Announcement,
  type ClassInfo,
  type CourseItem,
  type EvaluationItem,
  type EvaluationType,
  type Exercise,
  type PracticeExercise,
  type Profile,
  type Submission,
  type VideoItem,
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
  IconPlayScreen,
  IconUsers,
} from '@/icons';

const nav: NavEntry[] = [
  { id: 'overview', label: 'Vue générale', icon: <IconDashboardSquares /> },
  { id: 'messenger', label: 'Messagerie', icon: <IconChat /> },
  { id: 'mailbox', label: 'Boîte mail', icon: <IconMail /> },
  { id: 'courses', label: 'Cours', icon: <IconBookCourse /> },
  { id: 'practice', label: 'Exercices', icon: <IconOpenBook /> },
  { id: 'exercises', label: 'Exercices à rendre', icon: <IconNotebook /> },
  { id: 'submissions', label: 'Rendus', icon: <IconFileCheck /> },
  { id: 'evaluations', label: 'Évaluations', icon: <IconEvaluation /> },
  { id: 'students', label: 'Élèves', icon: <IconUsers /> },
  { id: 'videos', label: 'Vidéos', icon: <IconPlayScreen /> },
  { id: 'announcements', label: 'Annonces', icon: <IconBell /> },
];

const EVALUATION_LABELS: Record<EvaluationType, string> = {
  devoir: 'Devoir',
  controle: 'Contrôle',
  composition: 'Composition',
  examen: 'Examen',
};

type StudentsMap = Record<string, Profile>;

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
  const [students, setStudents] = useState<Profile[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [practiceExercises, setPracticeExercises] = useState<PracticeExercise[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCourseForm, setShowCourseForm] = useState(false);
  const [showPracticeForm, setShowPracticeForm] = useState(false);
  const [showExerciseForm, setShowExerciseForm] = useState(false);
  const [showEvaluationForm, setShowEvaluationForm] = useState(false);
  const [showVideoForm, setShowVideoForm] = useState(false);
  const [showAnnouncementForm, setShowAnnouncementForm] = useState(false);
  const [reviewing, setReviewing] = useState<Submission | null>(null);

  const loadAll = useCallback(async (): Promise<void> => {
    try {
      const [clsSnap, myAssignments, crsSnap, pracSnap, exSnap, evalSnap, sbsSnap, vidSnap, annSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('level', '>=', 0), limit(50))),
        fetchTeacherAssignmentDetails(profile.id),
        getDocs(query(collection(db, 'courses'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'practice_exercises'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'exercises'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'evaluations'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        getDocs(query(collection(db, 'submissions'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(150))),
        getDocs(query(collection(db, 'videos'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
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
      const myIds = [...new Set(myAssignments.map((item) => item.class_id))];
      setMyClassIds(myIds);
      const rawStudents = myIds.length > 0 ? await fetchProfilesOfStudents(myIds) : [];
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
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            title: String(data.title ?? ''),
            instruction: String(data.instruction ?? ''),
            due_at: String(data.due_at ?? ''),
            attachment_url: (data.attachment_url as string | null) ?? null,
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
        sbsSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            exercise_id: String(data.exercise_id ?? ''),
            student_id: String(data.student_id ?? ''),
            note: (data.note as string | null) ?? null,
            attachment_url: (data.attachment_url as string | null) ?? null,
            status: (data.status === 'graded' ? 'graded' : 'submitted') as Submission['status'],
            grade: typeof data.grade === 'number' ? data.grade : null,
            feedback: (data.feedback as string | null) ?? null,
            created_at: timestampToIso(data.created_at),
          };
        }),
      );

      setVideos(
        vidSnap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            teacher_id: String(data.teacher_id ?? ''),
            class_id: (data.class_id as string | null) ?? null,
            title: String(data.title ?? ''),
            description: (data.description as string | null) ?? null,
            url: String(data.url ?? ''),
            created_at: timestampToIso(data.created_at),
          };
        }),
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
    return subscribeClasses((nextClasses) => {
      setClasses(nextClasses);
    });
  }, [loadAll]);

  if (loading) return <div className="boot">Chargement de l’espace professeur…</div>;

  const classNameOf = (id: string | null): string => classes.find((item) => item.id === id)?.name ?? 'Toutes classes';
  const studentMap: StudentsMap = Object.fromEntries(students.map((item) => [item.id, item]));
  const pendingSubmissions = submissions.filter((item) => item.status === 'submitted');
  const myClassInfos = classes.filter((c) => myClassIds.includes(c.id));

  const openFile = async (path: string, fileName?: string): Promise<void> => {
    const url = await createSchoolFileUrl(path);
    if (!url || !isSafeMediaUrl(url)) return;
    const link = document.createElement('a');
    link.href = url;
    if (url.startsWith('data:')) {
      link.download = sanitizeDownloadName(fileName, 'document');
    } else {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    document.body.appendChild(link);
    link.click();
    link.remove();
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

  const deleteVideo = async (id: string): Promise<void> => {
    const video = videos.find((item) => item.id === id);
    if (!video || video.teacher_id !== profile.id) return;
    try {
      await deleteDoc(doc(db, 'videos', id));
      if (video.url && !video.url.startsWith('http')) await removeSchoolFile(video.url);
      setVideos((current) => current.filter((item) => item.id !== id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `videos/${id}`);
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

  const saveReview = async (feedback: string): Promise<string | null> => {
    if (!reviewing) return null;
    try {
      await updateDoc(doc(db, 'submissions', reviewing.id), {
        status: 'graded',
        feedback: feedback.trim() || null,
        updated_at: serverTimestamp(),
      });
      setSubmissions((current) =>
        current.map((item) =>
          item.id === reviewing.id ? { ...item, status: 'graded', feedback: feedback.trim() || null } : item,
        ),
      );
      setReviewing(null);
      return null;
    } catch {
      return 'Le commentaire n’a pas pu être enregistré.';
    }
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
      <OpenResourcesScreen
        title="Cours"
        subtitle="Libre accès · sans échéance"
        actionLabel="Publier un cours"
        emptyTitle="Aucun cours publié"
        emptyIcon={<IconBookCourse size={24} />}
        deleteTitle="Supprimer le cours"
        deleteMessage="Suppression définitive du cours et de son fichier."
        items={courses}
        classes={availableClasses}
        currentUserId={profile.id}
        classNameOf={classNameOf}
        onNew={() => setShowCourseForm(true)}
        onDelete={deleteCourse}
        onOpenFile={openFile}
      />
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
    videos: <VideosScreen videos={videos} currentUserId={profile.id} classNameOf={classNameOf} onNew={() => setShowVideoForm(true)} onDelete={deleteVideo} onOpenFile={openFile} />,
    announcements: <AnnouncementsScreen announcements={announcements} currentUserId={profile.id} onNew={() => setShowAnnouncementForm(true)} onDelete={deleteAnnouncement} />,
  };

  if (active === 'settings') {
    return (
      <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate}>
        <SettingsScreen profile={profile} resetSignal={navTick} onSectionChange={setSubPage} />
      </AppShell>
    );
  }

  return (
    <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate} fullBleed={active === 'messenger'}>
      {screens[active] ?? screens.overview}
      {showCourseForm && (
        <OpenResourceForm
          collectionName="courses"
          category="courses"
          modalTitle="Publier un cours"
          titlePlaceholder="Ex. Chapitre 3 — Fonctions exponentielles"
          classes={availableClasses}
          teacherId={profile.id}
          defaultSubject={profile.subject ?? ''}
          onClose={() => setShowCourseForm(false)}
          onCreated={(created) => setCourses((current) => [created, ...current])}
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
          onClose={() => setShowPracticeForm(false)}
          onCreated={(created) => setPracticeExercises((current) => [created, ...current])}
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
      {showVideoForm && (
        <VideoForm
          classes={availableClasses}
          teacherId={profile.id}
          onClose={() => setShowVideoForm(false)}
          onCreated={(created) => setVideos((current) => [created, ...current])}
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
          exerciseTitle={exercises.find((item) => item.id === reviewing.exercise_id)?.title ?? 'Exercice à rendre'}
          onClose={() => setReviewing(null)}
          onSave={saveReview}
          onOpenFile={openFile}
        />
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
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr><th>Élève</th><th>Identifiant</th><th>Classe</th><th>Voie</th></tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="member-cell">
                      <UserAvatar profile={item} size={28} radius={6} />
                      <strong>{item.full_name}</strong>
                    </div>
                  </td>
                  <td><span className="mono-id">{item.identifiant ?? identifierOf(item.email)}</span></td>
                  <td>{classNameOf(item.class_id)}</td>
                  <td>
                    {item.track === 'renforcement' ? (
                      <Badge tone="amber">En renforcement</Badge>
                    ) : (
                      <Badge tone="blue">En cours</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
              {item.description && <p>{item.description}</p>}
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
                    onClick={() => void onOpenFile(item.attachment_url!, item.attachment_name ?? item.title)}
                  >
                    Document joint <ExternalLink size={13} />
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
              {item.description && <p>{item.description}</p>}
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
                    onClick={() => void onOpenFile(item.attachment_url!, item.attachment_name ?? item.title)}
                  >
                    Sujet joint <ExternalLink size={13} />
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
              </div>
              <h3>{item.title}</h3>
              <p>{item.instruction}</p>
              {item.attachment_url && (
                <div className="attach-card-media">
                  <AttachmentPreview path={item.attachment_url} label={item.title} />
                </div>
              )}
              <div className="card-actions">
                {item.attachment_url ? (
                  <button className="link" type="button" onClick={() => void onOpenFile(item.attachment_url!, item.title)}>
                    Document joint <ExternalLink size={13} />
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
        return (
          entry &&
          (entry.report.verdict === 'ai' ||
            entry.report.verdict === 'suspect' ||
            entry.cohort.length > 0)
        );
      }).length,
    [submissions, analysisById],
  );

  const filtered = submissions.filter((item) => {
    if (filter === 'all') return true;
    if (filter === 'flagged') {
      const entry = analysisById[item.id];
      return Boolean(
        entry &&
          (entry.report.verdict === 'ai' ||
            entry.report.verdict === 'suspect' ||
            entry.cohort.length > 0),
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
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr><th>Élève</th><th>Exercice</th><th>Envoyé le</th><th>Détection IA</th><th>Statut</th><th className="table-actions-col">Actions</th></tr>
            </thead>
            <tbody>
              {filtered.map((item) => {
                const entry = analysisById[item.id];
                return (
                  <tr key={item.id}>
                    <td><strong>{studentMap[item.student_id]?.full_name ?? 'Élève'}</strong></td>
                    <td>{titleOf(item.exercise_id)}</td>
                    <td>{formatDateTime(item.created_at)}</td>
                    <td>
                      {entry ? (
                        <AiVerdictBadge report={entry.report} cohortCount={entry.cohort.length} />
                      ) : (
                        <Badge tone="gray">—</Badge>
                      )}
                    </td>
                    <td>{item.status === 'graded' ? <Badge tone="green">Traité</Badge> : <Badge tone="amber">À traiter</Badge>}</td>
                    <td className="table-actions">
                      {item.attachment_url && (
                        <button className="btn btn-small" type="button" onClick={() => onOpenFile(item.attachment_url!)}>Fichier</button>
                      )}
                      <button className="btn btn-small btn-primary" type="button" onClick={() => onReview(item)}>
                        {item.status === 'graded' ? 'Modifier' : 'Traiter'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {showAnalyzer && <AiAnalyzerModal onClose={() => setShowAnalyzer(false)} />}
    </>
  );
}

function VideosScreen({
  videos,
  currentUserId,
  classNameOf,
  onNew,
  onDelete,
  onOpenFile,
}: {
  videos: VideoItem[];
  currentUserId: string;
  classNameOf: (id: string | null) => string;
  onNew: () => void;
  onDelete: (id: string) => void;
  onOpenFile: (path: string) => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<VideoItem | null>(null);
  return (
    <>
      <PageHeader
        title="Vidéos"
        action={<button className="btn btn-primary" type="button" onClick={onNew}><Plus size={15} /> Ajouter une vidéo</button>}
      />
      {videos.length === 0 ? (
        <EmptyState icon={<IconPlayScreen size={24} />} title="Aucune vidéo" />
      ) : (
        <div className="cards">
          {videos.map((item) => (
            <article className="card" key={item.id}>
              <div className="card-top">
                <MetaLine items={[classNameOf(item.class_id), formatDate(item.created_at)]} />
              </div>
              <h3>{item.title}</h3>
              {item.description && <p>{item.description}</p>}
              <div className="card-actions">
                <button className="btn btn-small" type="button" onClick={() => onOpenFile(item.url)}>Ouvrir</button>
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
        title="Supprimer la vidéo"
        message="Suppression définitive de la vidéo et de son fichier."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => { if (!pendingDelete) return; onDelete(pendingDelete.id); setPendingDelete(null); }}
        onClose={() => setPendingDelete(null)}
      />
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
  onClose: () => void;
  onCreated: (item: CourseItem) => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState(classes[0]?.id ?? '');
  const [subject, setSubject] = useState(defaultSubject);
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
    try {
      const docRef = await addDoc(collection(db, collectionName), {
        class_id: classId,
        teacher_id: teacherId,
        subject: cleanSubject,
        title: title.trim(),
        description: cleanDescription,
        attachment_url: attachmentPath,
        attachment_name: attachmentName,
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        class_id: classId,
        teacher_id: teacherId,
        subject: cleanSubject,
        title: title.trim(),
        description: cleanDescription,
        attachment_url: attachmentPath,
        attachment_name: attachmentName,
        created_at: new Date().toISOString(),
      });
      onClose();
    } catch {
      if (file && attachmentPath) await removeSchoolFile(attachmentPath);
      setError('La publication a échoué. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={modalTitle} onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Titre">
          <input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder={titlePlaceholder} />
        </Field>
        <div className="form-grid">
          <Field label="Classe">
            <select value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          <Field label="Matière" hint="facultatif">
            <input value={subject} onChange={(event) => setSubject(event.target.value)} placeholder="Ex. Physique-Chimie" />
          </Field>
        </div>
        <Field label="Description" hint="facultatif">
          <textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Contenu ou chapitres…" />
        </Field>
        <Field label="Fichier" hint="PDF/Word ≤ 550 Ko ou image">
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
        <Field label="Fichier" hint="PDF/Word ≤ 550 Ko ou image">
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
  const [file, setFile] = useState<File | null>(null);
  const [linkUrl, setLinkUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!dueAt || !classId) {
      setError(!dueAt ? 'Choisissez une échéance.' : 'Choisissez une classe.');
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
    try {
      const docRef = await addDoc(collection(db, 'exercises'), {
        class_id: classId,
        teacher_id: teacherId,
        title: title.trim(),
        instruction: instruction.trim(),
        due_at: isoDue,
        attachment_url: attachmentPath,
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        class_id: classId,
        teacher_id: teacherId,
        title: title.trim(),
        instruction: instruction.trim(),
        due_at: isoDue,
        attachment_url: attachmentPath,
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
    <Modal title="Nouvel exercice à rendre" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Titre"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Ex. Devoir de physique n°2" /></Field>
        <Field label="Consigne"><textarea required rows={4} value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="Instructions détaillées…" /></Field>
        <div className="form-grid">
          <Field label="Classe">
            <select value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </Field>
          <Field label="Échéance"><input required type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} /></Field>
        </div>
        <Field label="Fichier" hint="PDF/Word ≤ 550 Ko ou image">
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

function VideoForm({ classes, teacherId, onClose, onCreated }: { classes: ClassInfo[]; teacherId: string; onClose: () => void; onCreated: (item: VideoItem) => void }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [classId, setClassId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!file && !videoUrl.trim()) {
      setError('Ajoutez une vidéo MP4 ou un lien vidéo.');
      return;
    }
    setBusy(true);
    setError(null);
    let urlValue = videoUrl.trim();
    if (file) {
      const uploaded = await uploadSchoolFile(file, 'videos', teacherId);
      if (uploaded.error || !uploaded.path) {
        setBusy(false);
        setError(uploaded.error ?? 'La vidéo n’a pas pu être envoyée.');
        return;
      }
      urlValue = uploaded.path;
    }
    try {
      const docRef = await addDoc(collection(db, 'videos'), {
        teacher_id: teacherId,
        class_id: classId || null,
        title: title.trim(),
        description: description.trim() || null,
        url: urlValue,
        created_at: serverTimestamp(),
      });
      onCreated({
        id: docRef.id,
        teacher_id: teacherId,
        class_id: classId || null,
        title: title.trim(),
        description: description.trim() || null,
        url: urlValue,
        created_at: new Date().toISOString(),
      });
      onClose();
    } catch {
      if (file) await removeSchoolFile(urlValue);
      setError('La vidéo n’a pas pu être publiée. Réessayez.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Ajouter une vidéo" onClose={onClose}>
      <form onSubmit={submit}>
        <Field label="Titre"><input required value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Titre de la séance…" /></Field>
        <Field label="Description" hint="facultatif"><textarea rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Notions abordées…" /></Field>
        <Field label="Fichier MP4">
          <input type="file" accept="video/mp4,.mp4" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
        </Field>
        <Field label="Ou lien vidéo (https://…)">
          <input value={videoUrl} onChange={(event) => setVideoUrl(event.target.value)} placeholder="https://…" />
        </Field>
        {file && <small className="file-chip"><span>{file.name}</span></small>}
        <Field label="Classe destinataire">
          <select value={classId} onChange={(event) => setClassId(event.target.value)}>
            <option value="">Toutes les classes</option>
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>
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
  exerciseTitle,
  onClose,
  onSave,
  onOpenFile,
}: {
  submission: Submission;
  allSubmissions: Submission[];
  studentMap: StudentsMap;
  studentName: string;
  exerciseTitle: string;
  onClose: () => void;
  onSave: (feedback: string) => Promise<string | null>;
  onOpenFile: (path: string) => void;
}) {
  const [feedback, setFeedback] = useState(submission.feedback ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [extractedText, setExtractedText] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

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

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    const message = await onSave(feedback);
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <Modal title="Correction du rendu" onClose={onClose} wide>
      <p className="modal-sub">{studentName} · {exerciseTitle}</p>
      {submission.note && <div className="note-box">« {submission.note} »</div>}
      {submission.attachment_url && (
        <>
          <div className="attach-card-media">
            <AttachmentPreview path={submission.attachment_url} label={`Copie de ${studentName}`} />
          </div>
          <div className="ai-attachment-bar">
            <button className="link" type="button" onClick={() => onOpenFile(submission.attachment_url!)}>
              Ouvrir la copie jointe <ExternalLink size={13} />
            </button>
            <button
              className="btn btn-small"
              type="button"
              disabled={scanning}
              onClick={() => void scanAttachment()}
            >
              <FileSearch size={13} /> {scanning ? 'Lecture…' : extractedText ? 'Fichier analysé' : 'Analyser le fichier joint'}
            </button>
          </div>
        </>
      )}
      {scanError && <div className="form-error" role="alert">{scanError}</div>}

      <AiDetectionPanel
        report={report}
        cohortMatches={cohortMatches}
        studentNameOf={(id) => studentMap[id]?.full_name ?? 'Élève'}
      />

      <form onSubmit={submit} style={{ marginTop: 14 }}>
        <Field label="Commentaire de correction">
          <textarea rows={4} value={feedback} onChange={(event) => setFeedback(event.target.value)} placeholder="Appréciation et conseils pour l’élève…" />
        </Field>
        {error && <div className="form-error">{error}</div>}
        <div className="modal-actions">
          <button className="btn" type="button" onClick={onClose} disabled={busy}>Annuler</button>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Marquer comme traité'}</button>
        </div>
      </form>
    </Modal>
  );
}
