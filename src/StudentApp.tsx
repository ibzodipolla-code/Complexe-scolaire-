import '@/index.css';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { addDoc, collection, doc, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { ArrowRight, Award, Camera, Clock, Eye, RefreshCw, Upload } from 'lucide-react';
import AppShell, { type NavEntry } from '@/AppShell';
import { AttachmentPreview } from '@/components/AttachmentPreview';
import { CourseProgramPanel } from '@/components/CourseProgramPanel';
import { LatexText } from '@/components/LatexText';
import { Badge, EmptyState, FilterTabs, KpiStrip, MetaLine, Modal, PageHeader, SearchBar } from '@/components/ui';

const SettingsScreen = lazy(() => import('@/SettingsScreen'));
const Mailbox = lazy(() => import('@/Mailbox'));
const CameraCaptureModal = lazy(() => import('@/components/CameraCaptureModal').then((m) => ({ default: m.CameraCaptureModal })));
const DocumentViewer = lazy(() => import('@/components/DocumentViewer').then((m) => ({ default: m.DocumentViewer })));
const QuizStudentPanel = lazy(() => import('@/components/QuizStudentPanel').then((m) => ({ default: m.QuizStudentPanel })));
import { requestSubmissionAnalysis, storedAttachmentToBase64 } from '@/lib/aiClient';
import { analyzeSubmissionText } from '@/lib/aiDetector';
import { db, FIRESTORE_EPOCH, timestampToIso } from '@/lib/firebase';
import { fetchStudentMailRecipients, type MailRecipient } from '@/lib/mail';
import { fetchClassSubjects, fetchCourseProgramsForClasses, subscribeClasses } from '@/lib/school';
import { removeSchoolFile, uploadSchoolFile } from '@/lib/storage';
import { useSettings } from '@/lib/settings';
import {
  formatDate,
  formatDateTime,
  identifierOf,
  type Announcement,
  type BaremeItem,
  type ClassInfo,
  type CourseItem,
  type CourseProgram,
  type Exercise,
  type PracticeExercise,
  type Profile,
  type Submission,
} from '@/types';
import {
  IconBookCourse,
  IconMail,
  IconNotebook,
  IconOpenBook,
  IconPaperPlane,
  IconQuiz,
  IconSpeaker,
  IconSunrise,
} from '@/icons';

const nav: NavEntry[] = [
  { id: 'overview', label: 'Vue d’ensemble', icon: <IconSunrise /> },
  { id: 'mailbox', label: 'Boîte mail', icon: <IconMail /> },
  { id: 'courses', label: 'Cours', icon: <IconBookCourse /> },
  { id: 'practice', label: 'Exercices', icon: <IconOpenBook /> },
  { id: 'quizzes', label: 'Quiz', icon: <IconQuiz /> },
  { id: 'exercises', label: 'Exercices à rendre', icon: <IconNotebook /> },
  { id: 'submissions', label: 'Mes rendus', icon: <IconPaperPlane /> },
  { id: 'announcements', label: 'Annonces', icon: <IconSpeaker /> },
];

type SubmitState = { exercise: Exercise; note: string; file: File | null; error: string | null; busy: boolean } | null;

export default function StudentApp({ profile }: { profile: Profile }) {
  const { noteMax } = useSettings();
  const [active, setActive] = useState('overview');
  const [subPage, setSubPage] = useState<string | null>(null);
  const [navTick, setNavTick] = useState(0);
  const handleNavigate = (id: string): void => {
    setActive(id);
    setSubPage(null);
    setNavTick((n) => n + 1);
  };
  const [classes, setClasses] = useState<ClassInfo[]>([]);
  const [classSubjects, setClassSubjects] = useState<string[]>([]);
  const [coursePrograms, setCoursePrograms] = useState<CourseProgram[]>([]);
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [practiceExercises, setPracticeExercises] = useState<PracticeExercise[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [mailRecipients, setMailRecipients] = useState<MailRecipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<SubmitState>(null);
  const [viewingResult, setViewingResult] = useState<{ submission: Submission; exercise: Exercise | null } | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [readerDoc, setReaderDoc] = useState<{ path: string; title: string } | null>(null);
  const mobileCameraRef = useRef<HTMLInputElement | null>(null);
  const fileUploadRef = useRef<HTMLInputElement | null>(null);

  const loadStaticResources = useCallback(async (): Promise<void> => {
    if (!profile.class_id) return;
    try {
      const [crsSnap, pracSnap, annSnap, affiliatedSubj, loadedPrograms] = await Promise.all([
        getDocs(query(collection(db, 'courses'), where('class_id', '==', profile.class_id), limit(100))),
        getDocs(query(collection(db, 'practice_exercises'), where('class_id', '==', profile.class_id), limit(100))),
        getDocs(query(collection(db, 'announcements'), where('created_at', '>=', FIRESTORE_EPOCH), orderBy('created_at', 'desc'), limit(100))),
        fetchClassSubjects(profile.class_id),
        fetchCourseProgramsForClasses([profile.class_id]),
      ]);
      setClassSubjects(affiliatedSubj);
      setCoursePrograms(loadedPrograms);
      void fetchStudentMailRecipients(profile.class_id)
        .then(setMailRecipients)
        .catch(() => undefined);

      setCourses(
        crsSnap.docs
          .map((d) => {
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
          })
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
      );

      setPracticeExercises(
        pracSnap.docs
          .map((d) => {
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
          })
          .sort((a, b) => b.created_at.localeCompare(a.created_at)),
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
    } catch {
      setSyncError('Certaines ressources n’ont pas pu être actualisées.');
    }
  }, [profile.class_id]);

  useEffect(() => {
    if (!profile.class_id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let exReady = false;
    let subReady = false;
    const markReady = (): void => {
      if (!cancelled && exReady && subReady) {
        setLoading(false);
      }
    };

    void loadStaticResources().finally(() => {
      if (!cancelled && exReady && subReady) setLoading(false);
    });

    const unsubExercises = onSnapshot(
      query(collection(db, 'exercises'), where('class_id', '==', profile.class_id), limit(100)),
      (exSnap) => {
        if (cancelled) return;
        setSyncError(null);
        setExercises(
          exSnap.docs
            .map((d) => {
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
                total_points: typeof data.total_points === 'number' && data.total_points > 0 ? data.total_points : 20,
                bareme: bareme.length > 0 ? bareme : undefined,
                created_at: timestampToIso(data.created_at),
              };
            })
            .sort((a, b) => a.due_at.localeCompare(b.due_at)),
        );
        exReady = true;
        markReady();
      },
      (error) => {
        if (cancelled) return;
        console.error('Firestore Error: exercises listener', error);
        setSyncError('Impossible de charger les devoirs pour le moment.');
        exReady = true;
        markReady();
      },
    );

    const unsubSubmissions = onSnapshot(
      query(collection(db, 'submissions'), where('student_id', '==', profile.id), limit(100)),
      (subSnap) => {
        if (cancelled) return;
        setSyncError(null);
        setSubmissions(
          subSnap.docs
            .map((d) => {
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
            })
            .sort((a, b) => b.created_at.localeCompare(a.created_at)),
        );
        subReady = true;
        markReady();
      },
      (error) => {
        if (cancelled) return;
        console.error('Firestore Error: submissions listener', error);
        setSyncError('Impossible de charger vos rendus et notes pour le moment.');
        subReady = true;
        markReady();
      },
    );

    const unsubClasses = subscribeClasses((nextClasses) => {
      if (!cancelled) setClasses(nextClasses);
    });

    return () => {
      cancelled = true;
      unsubClasses();
      unsubExercises();
      unsubSubmissions();
    };
  }, [loadStaticResources, profile.class_id, profile.id]);

  if (loading) return <div className="boot">Chargement de votre espace…</div>;

  const submittedIds = new Set(submissions.map((item) => item.exercise_id));
  const pending = exercises.filter((item) => !submittedIds.has(item.id));

  const openSubmit = (exercise: Exercise): void => setSubmitting({ exercise, note: '', file: null, error: null, busy: false });

  const closeSubmit = (): void => {
    if (submitting?.busy) return;
    setSubmitting(null);
  };

  const runBackgroundAiAnalysis = async (
    submissionId: string,
    exercise: Exercise,
    noteText: string | null,
    filePath: string | null,
  ): Promise<void> => {
    try {
      const attachment = filePath ? await storedAttachmentToBase64(filePath) : null;
      const heuristic = noteText ? analyzeSubmissionText(noteText) : null;
      if (!noteText && !attachment) return;
      const result = await requestSubmissionAnalysis({
        exerciseTitle: exercise.title,
        exerciseInstruction: exercise.instruction,
        bareme: exercise.bareme ?? [],
        totalPoints: exercise.total_points ?? 20,
        studentText: noteText ?? undefined,
        attachment,
        heuristicSummary: heuristic
          ? { score: heuristic.score, verdict: heuristic.verdictLabel, reasons: heuristic.reasons }
          : null,
      });
      await updateDoc(doc(db, 'submissions', submissionId), {
        ai_score: result.ai_detection.score,
        ai_verdict: result.ai_detection.verdict,
        ai_confidence: result.ai_detection.confidence,
        ai_reasons: result.ai_detection.reasons.slice(0, 8),
        ai_suggested_grade: result.grading.suggested_grade,
        ai_feedback: result.grading.feedback.slice(0, 4000),
        ai_criteria: result.grading.criteria_scores.slice(0, 15),
        ai_forensic_signals: result.ai_detection.forensic_signals.slice(0, 10),
        ai_handwriting_note: (result.ai_detection.handwriting_note ?? '').slice(0, 1000) || null,
        ai_analyzed_at: result.analyzed_at,
        updated_at: serverTimestamp(),
      });
    } catch {
      /* Silent fallback: submission is already safely saved; teacher can trigger AI analysis manually. */
    }
  };

  const sendSubmission = async (): Promise<void> => {
    if (!submitting) return;
    if (!submitting.note.trim() && !submitting.file) {
      setSubmitting({ ...submitting, error: 'Ajoutez une photo, un document ou une réponse rédigée.' });
      return;
    }
    setSubmitting({ ...submitting, busy: true, error: null });
    let filePath: string | null = null;
    if (submitting.file) {
      const uploaded = await uploadSchoolFile(submitting.file, 'submissions', profile.id);
      if (uploaded.error || !uploaded.path) {
        setSubmitting({ ...submitting, busy: false, error: uploaded.error ?? 'Votre fichier n’a pas pu être envoyé. Réessayez.' });
        return;
      }
      filePath = uploaded.path;
    }
    const cleanNote = submitting.note.trim() ? submitting.note.trim() : null;
    try {
      const created = await addDoc(collection(db, 'submissions'), {
        exercise_id: submitting.exercise.id,
        student_id: profile.id,
        note: cleanNote,
        attachment_url: filePath,
        status: 'submitted',
        created_at: serverTimestamp(),
      });
      setSubmissions((current) => [
        {
          id: created.id,
          exercise_id: submitting.exercise.id,
          student_id: profile.id,
          note: cleanNote,
          attachment_url: filePath,
          status: 'submitted',
          grade: null,
          feedback: null,
          created_at: new Date().toISOString(),
        },
        ...current,
      ]);
      const targetExercise = submitting.exercise;
      setSubmitting(null);
      void runBackgroundAiAnalysis(created.id, targetExercise, cleanNote, filePath);
    } catch {
      if (filePath) await removeSchoolFile(filePath);
      setSubmitting({ ...submitting, busy: false, error: 'L’envoi a échoué. Vérifiez votre connexion et réessayez.' });
    }
  };

  const openDocument = (path: string, title: string): void => {
    setReaderDoc({ path, title });
  };

  const submissionByExercise = new Map<string, Submission>();
  for (const sub of submissions) {
    if (!submissionByExercise.has(sub.exercise_id)) {
      submissionByExercise.set(sub.exercise_id, sub);
    }
  }

  const openResult = (submission: Submission): void => {
    const exercise = exercises.find((ex) => ex.id === submission.exercise_id) ?? null;
    setViewingResult({ submission, exercise });
  };

  const studentClassInfo: ClassInfo | null = profile.class_id
    ? classes.find((c) => c.id === profile.class_id) ?? { id: profile.class_id, name: profile.class_id, level: 0 }
    : null;

  const screens: Record<string, ReactNode> = {
    overview: (
      <OverviewScreen
        profile={profile}
        coursesCount={courses.length}
        practiceCount={practiceExercises.length}
        pending={pending}
        submissions={submissions}
        exercises={exercises}
        announcements={announcements.slice(0, 3)}
        onSubmit={openSubmit}
        onViewResult={openResult}
        onNavigate={handleNavigate}
      />
    ),
    mailbox: (
      <Mailbox
        profile={profile}
        recipients={mailRecipients}
        subtitle="Écrire à vos professeurs ou à l’administration (texte uniquement)"
        emptyRecipientsText="Aucun professeur ou administrateur disponible pour le moment."
        resetSignal={navTick}
        onDetailChange={setSubPage}
      />
    ),
    courses: (
      <>
        <StudentResourcesScreen
          title="Cours"
          subtitle="Lecture intégrée sur la plateforme · cours et programme de votre classe"
          searchPlaceholder="Rechercher un cours…"
          emptyTitle="Aucun cours publié pour votre classe"
          emptyIcon={<IconBookCourse size={24} />}
          items={courses}
          affiliatedSubjects={classSubjects}
          onRead={openDocument}
        />
        {studentClassInfo && (
          <CourseProgramPanel
            mode="student"
            classes={[studentClassInfo]}
            classSubjectsMap={{ [studentClassInfo.id]: classSubjects }}
            programs={coursePrograms}
            userId={profile.id}
          />
        )}
      </>
    ),
    practice: (
      <StudentResourcesScreen
        title="Exercices"
        subtitle="Lecture intégrée sur la plateforme · sans rendu obligatoire"
        searchPlaceholder="Rechercher un exercice…"
        emptyTitle="Aucun exercice en libre accès"
        emptyIcon={<IconOpenBook size={24} />}
        items={practiceExercises}
        onRead={openDocument}
      />
    ),
    quizzes: <QuizStudentPanel profile={profile} />,
    exercises: (
      <ExercisesScreen
        exercises={exercises}
        submittedIds={submittedIds}
        submissionByExercise={submissionByExercise}
        onSubmit={openSubmit}
        onViewResult={openResult}
        onRead={openDocument}
      />
    ),
    submissions: (
      <SubmissionsScreen
        submissions={submissions}
        exercises={exercises}
        onViewResult={openResult}
        onRefresh={() => void loadStaticResources()}
      />
    ),
    announcements: <AnnouncementsScreen announcements={announcements} />,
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
    <AppShell profile={profile} nav={nav} active={active} subPage={subPage} onNavigate={handleNavigate}>
      <div key={active} className="view-stage">
        {syncError && (
          <div className="form-error" role="alert" style={{ marginBottom: 14 }}>
            {syncError}
          </div>
        )}
        <Suspense fallback={<div className="view-fallback" aria-busy="true" />}>
          {screens[active] ?? screens.overview}
        </Suspense>
      </div>

      {submitting && (
        <Modal title={submitting.exercise.title} onClose={closeSubmit}>
          <p className="modal-sub">Échéance : {formatDateTime(submitting.exercise.due_at)}</p>

          {submitting.exercise.bareme && submitting.exercise.bareme.length > 0 && (
            <div className="bareme-box">
              <strong>Barème ({submitting.exercise.total_points ?? 20} pts)</strong>
              <ul>
                {submitting.exercise.bareme.map((b, i) => (
                  <li key={`${b.label}-${i}`}>
                    <span>{b.label}</span>
                    <strong>{b.max_points} pts</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="submit-source-actions">
            <button
              type="button"
              className="btn submit-source-btn"
              disabled={submitting.busy}
              onClick={() => {
                const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
                if (isMobile) mobileCameraRef.current?.click();
                else setCameraOpen(true);
              }}
            >
              <Camera size={16} />
              <span>Prendre une photo</span>
            </button>
            <button
              type="button"
              className="btn submit-source-btn"
              disabled={submitting.busy}
              onClick={() => fileUploadRef.current?.click()}
            >
              <Upload size={16} />
              <span>Importer un fichier</span>
            </button>
            <input
              ref={mobileCameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = '';
                if (file) setSubmitting({ ...submitting, file, error: null });
              }}
            />
            <input
              ref={fileUploadRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                event.target.value = '';
                if (file) setSubmitting({ ...submitting, file, error: null });
              }}
            />
          </div>

          {submitting.file && (
            <div className="submit-file-selected">
              <span className="file-chip"><span>{submitting.file.name}</span></span>
              <button
                type="button"
                className="link"
                onClick={() => setSubmitting({ ...submitting, file: null })}
              >
                Retirer
              </button>
            </div>
          )}

          <label className="field" style={{ marginTop: 12 }}>
            <span className="field-label">
              <span>Réponse rédigée ou note d’accompagnement</span>
              <em>{noteMax} car. max</em>
            </span>
            <textarea
              rows={4}
              maxLength={noteMax}
              value={submitting.note}
              placeholder="Rédigez votre réponse ou ajoutez une précision…"
              onChange={(event) => setSubmitting({ ...submitting, note: event.target.value })}
            />
          </label>
          {submitting.error && <div className="form-error">{submitting.error}</div>}
          <div className="modal-actions">
            <button className="btn" type="button" onClick={closeSubmit} disabled={submitting.busy}>Annuler</button>
            <button className="btn btn-primary" type="button" onClick={() => void sendSubmission()} disabled={submitting.busy}>
              {submitting.busy ? 'Envoi…' : 'Envoyer le rendu'}
            </button>
          </div>
        </Modal>
      )}

      {cameraOpen && (
        <Suspense fallback={null}>
          <CameraCaptureModal
            onCapture={(file) => {
              setCameraOpen(false);
              setSubmitting((cur) => (cur ? { ...cur, file, error: null } : cur));
            }}
            onClose={() => setCameraOpen(false)}
          />
        </Suspense>
      )}

      {viewingResult && (
        <SubmissionResultModal
          submission={viewingResult.submission}
          exercise={viewingResult.exercise}
          onClose={() => setViewingResult(null)}
          onRead={openDocument}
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

function SubmissionResultModal({
  submission,
  exercise,
  onClose,
  onRead,
}: {
  submission: Submission;
  exercise: Exercise | null;
  onClose: () => void;
  onRead: (path: string, title: string) => void;
}) {
  const title = exercise?.title ?? 'Exercice à rendre';
  const isGraded = submission.status === 'graded';

  return (
    <Modal title={title} onClose={onClose} wide>
      <p className="modal-sub">
        Rendu envoyé le {formatDateTime(submission.created_at)}
        {exercise ? ` · Échéance : ${formatDate(exercise.due_at)}` : ''}
      </p>

      {isGraded ? (
        <div className="quiz-result-hero" style={{ marginBottom: 16 }}>
          <div className="quiz-result-icon">
            <Award size={24} />
          </div>
          <div>
            <h2>Devoir corrigé</h2>
            <p>
              {typeof submission.grade === 'number'
                ? 'Votre note finale et le retour de votre professeur sont disponibles ci-dessous.'
                : 'Votre professeur a validé la correction et laissé une appréciation ci-dessous.'}
            </p>
          </div>
          {typeof submission.grade === 'number' && (
            <div className="quiz-result-grade">
              <strong>{submission.grade}</strong>
              <span>/ 20</span>
            </div>
          )}
        </div>
      ) : (
        <div className="note-box" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          <Clock size={18} style={{ flexShrink: 0, color: 'var(--brand)' }} />
          <div>
            <strong>En attente de correction</strong>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
              Votre copie a bien été transmise. Votre note et le commentaire apparaîtront ici dès que votre professeur aura corrigé votre devoir.
            </div>
          </div>
        </div>
      )}

      {isGraded && (
        <div className="note-box" style={{ marginBottom: 14 }}>
          <strong>Appréciation du professeur :</strong>
          <div style={{ marginTop: 6 }}>
            {submission.feedback ? (
              <LatexText text={submission.feedback} block />
            ) : (
              <span className="muted">Aucun commentaire écrit laissé par le professeur.</span>
            )}
          </div>
        </div>
      )}

      {exercise?.bareme && exercise.bareme.length > 0 && (
        <div className="bareme-box" style={{ marginBottom: 14 }}>
          <strong>Barème de l’exercice ({exercise.total_points ?? 20} pts)</strong>
          <ul>
            {exercise.bareme.map((b, i) => (
              <li key={`${b.label}-${i}`}>
                <span>{b.label}</span>
                <strong>{b.max_points} pts</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {submission.note && (
        <div className="note-box" style={{ marginBottom: 14 }}>
          <strong>Votre réponse rédigée :</strong>
          <div style={{ marginTop: 6 }}>
            <LatexText text={submission.note} block />
          </div>
        </div>
      )}

      {submission.attachment_url && (
        <>
          <div className="attach-card-media">
            <AttachmentPreview path={submission.attachment_url} label={`Copie · ${title}`} />
          </div>
          <div className="card-actions" style={{ marginTop: 8 }}>
            <span />
            <button
              type="button"
              className="btn btn-small"
              onClick={() => onRead(submission.attachment_url!, `Ma copie · ${title}`)}
            >
              <Eye size={13} /> Lire ma copie
            </button>
          </div>
        </>
      )}

      <div className="modal-actions">
        <button className="btn btn-primary" type="button" onClick={onClose}>
          Fermer
        </button>
      </div>
    </Modal>
  );
}

function OverviewScreen({
  profile,
  coursesCount,
  practiceCount,
  pending,
  submissions,
  exercises,
  announcements,
  onSubmit,
  onViewResult,
  onNavigate,
}: {
  profile: Profile;
  coursesCount: number;
  practiceCount: number;
  pending: Exercise[];
  submissions: Submission[];
  exercises: Exercise[];
  announcements: Announcement[];
  onSubmit: (exercise: Exercise) => void;
  onViewResult: (submission: Submission) => void;
  onNavigate: (id: string) => void;
}) {
  const firstName = profile.full_name.split(' ')[0] || profile.full_name;
  const graded = submissions.filter((s) => s.status === 'graded');
  const titleOf = (id: string): string => exercises.find((item) => item.id === id)?.title ?? 'Exercice à rendre';

  return (
    <>
      <PageHeader
        title={`Bonjour, ${firstName}`}
        subtitle={`${profile.identifiant ?? identifierOf(profile.email)} · ${profile.track === 'renforcement' ? 'En renforcement' : 'En cours'}`}
        action={
          <button className="btn btn-primary" type="button" onClick={() => onNavigate('exercises')}>
            Exercices à rendre <ArrowRight size={14} />
          </button>
        }
      />

      <KpiStrip
        items={[
          { label: 'Cours', value: coursesCount },
          { label: 'Exercices', value: practiceCount },
          { label: 'À rendre', value: pending.length },
          { label: 'Rendus', value: submissions.length },
          { label: 'Corrigés', value: graded.length },
        ]}
      />

      <div className="workspace-grid">
        <section className="panel">
          <div className="panel-head">
            <h2>À rendre prochainement</h2>
            {pending.length > 0 && (
              <button className="link" type="button" onClick={() => onNavigate('exercises')}>
                Tout voir
              </button>
            )}
          </div>
          {pending.length === 0 ? (
            <EmptyState
              icon={<IconOpenBook size={24} />}
              title="Aucun devoir en attente"
              hint="Tous les exercices assignés à votre classe ont été rendus."
            />
          ) : (
            pending.slice(0, 5).map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <MetaLine items={[`Échéance : ${formatDate(item.due_at)}`]} />
                </div>
                <button className="btn btn-small btn-primary" type="button" onClick={() => onSubmit(item)}>
                  Rendre
                </button>
              </div>
            ))
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Résultats de mes devoirs</h2>
            {submissions.length > 0 && (
              <button className="link" type="button" onClick={() => onNavigate('submissions')}>
                Tout voir
              </button>
            )}
          </div>
          {graded.length === 0 ? (
            <EmptyState
              icon={<IconPaperPlane size={24} />}
              title="Aucun résultat publié"
              hint={
                submissions.length > 0
                  ? 'Vos rendus sont en attente de correction par votre professeur.'
                  : 'Rendez un devoir pour consulter votre note et la correction ici.'
              }
            />
          ) : (
            graded.slice(0, 5).map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{titleOf(item.exercise_id)}</strong>
                  <MetaLine
                    items={[
                      `Corrigé · rendu le ${formatDate(item.created_at)}`,
                      item.feedback ? `« ${item.feedback.slice(0, 70)}${item.feedback.length > 70 ? '…' : ''} »` : null,
                    ]}
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {typeof item.grade === 'number' && (
                    <Badge tone={item.grade >= 14 ? 'green' : item.grade >= 10 ? 'blue' : 'red'}>
                      {item.grade}/20
                    </Badge>
                  )}
                  <button className="btn btn-small" type="button" onClick={() => onViewResult(item)}>
                    Voir
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Annonces récentes</h2>
            {announcements.length > 0 && (
              <button className="link" type="button" onClick={() => onNavigate('announcements')}>
                Toutes les annonces
              </button>
            )}
          </div>
          {announcements.length === 0 ? (
            <EmptyState icon={<IconSpeaker size={24} />} title="Aucune annonce" />
          ) : (
            announcements.map((item) => (
              <div className="row" key={item.id}>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.body.slice(0, 110)}{item.body.length > 110 ? '…' : ''}</small>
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

function StudentResourcesScreen({
  title,
  subtitle,
  searchPlaceholder,
  emptyTitle,
  emptyIcon,
  items,
  affiliatedSubjects = [],
  onRead,
}: {
  title: string;
  subtitle: string;
  searchPlaceholder: string;
  emptyTitle: string;
  emptyIcon: ReactNode;
  items: (CourseItem | PracticeExercise)[];
  affiliatedSubjects?: string[];
  onRead: (path: string, title: string) => void;
}) {
  const [queryText, setQueryText] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');

  const subjects = useMemo(() => {
    const list = new Set<string>(affiliatedSubjects);
    for (const item of items) {
      if (item.subject) list.add(item.subject);
    }
    return [...list].sort((a, b) => a.localeCompare(b, 'fr'));
  }, [items, affiliatedSubjects]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return items.filter((item) => {
      if (subjectFilter !== 'all' && item.subject !== subjectFilter) return false;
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
  }, [items, queryText, subjectFilter]);

  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      {items.length > 0 && (
        <div className="toolbar">
          <SearchBar
            value={queryText}
            onChange={setQueryText}
            placeholder={searchPlaceholder}
            label={searchPlaceholder}
          />
          {subjects.length > 1 && (
            <select
              className="filter-select"
              aria-label="Filtrer par matière"
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
            >
              <option value="all">Toutes les matières ({items.length})</option>
              {subjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj} ({items.filter((i) => i.subject === subj).length})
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
                <MetaLine items={[item.subject, formatDate(item.created_at)]} />
              </div>
              <h3>{item.title}</h3>
              {item.description && <p><LatexText text={item.description} /></p>}
              {item.attachment_url && (
                <div className="attach-card-media">
                  <AttachmentPreview path={item.attachment_url} label={item.attachment_name ?? item.title} />
                </div>
              )}
              {item.attachment_url && (
                <div className="card-actions">
                  <span />
                  <button
                    className="btn btn-primary btn-small"
                    type="button"
                    onClick={() => onRead(item.attachment_url!, item.attachment_name ?? item.title)}
                  >
                    <Eye size={13} /> Lire le document
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

function ExercisesScreen({
  exercises,
  submittedIds,
  submissionByExercise,
  onSubmit,
  onViewResult,
  onRead,
}: {
  exercises: Exercise[];
  submittedIds: Set<string>;
  submissionByExercise: Map<string, Submission>;
  onSubmit: (exercise: Exercise) => void;
  onViewResult: (submission: Submission) => void;
  onRead: (path: string, title: string) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'todo' | 'done' | 'graded'>('all');
  const [queryText, setQueryText] = useState('');

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return exercises.filter((item) => {
      const done = submittedIds.has(item.id);
      const sub = submissionByExercise.get(item.id);
      const graded = sub?.status === 'graded';
      if (filter === 'todo' && done) return false;
      if (filter === 'done' && !done) return false;
      if (filter === 'graded' && !graded) return false;
      if (q && !item.title.toLowerCase().includes(q) && !item.instruction.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exercises, submittedIds, submissionByExercise, filter, queryText]);

  const todoCount = exercises.filter((item) => !submittedIds.has(item.id)).length;
  const doneCount = exercises.length - todoCount;
  const gradedCount = exercises.filter((item) => submissionByExercise.get(item.id)?.status === 'graded').length;

  return (
    <>
      <PageHeader
        title="Exercices à rendre"
        subtitle="Déposez vos devoirs et consultez vos notes et corrections dès publication."
      />
      <div className="toolbar">
        <SearchBar
          value={queryText}
          onChange={setQueryText}
          placeholder="Rechercher un exercice à rendre…"
          label="Rechercher un exercice à rendre"
        />
        <FilterTabs
          label="Filtrer par état"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'Tous', count: exercises.length },
            { id: 'todo', label: 'À faire', count: todoCount },
            { id: 'done', label: 'Rendus', count: doneCount },
            { id: 'graded', label: 'Corrigés', count: gradedCount },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState icon={<IconNotebook size={24} />} title="Aucun exercice à rendre" />
      ) : (
        <div className="cards">
          {filtered.map((item) => {
            const sub = submissionByExercise.get(item.id);
            const done = Boolean(sub);
            const graded = sub?.status === 'graded';
            return (
              <article className="card" key={item.id}>
                <div className="card-top">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {graded ? (
                      <Badge tone="green">Corrigé</Badge>
                    ) : done ? (
                      <Badge tone="blue">Rendu · En attente</Badge>
                    ) : (
                      <Badge tone="amber">À faire</Badge>
                    )}
                    {graded && typeof sub?.grade === 'number' && (
                      <Badge tone={sub.grade >= 14 ? 'green' : sub.grade >= 10 ? 'blue' : 'red'}>
                        {sub.grade}/20
                      </Badge>
                    )}
                  </div>
                  <small>Pour le {formatDate(item.due_at)}</small>
                </div>
                <h3>{item.title}</h3>
                <p><LatexText text={item.instruction} /></p>
                {graded && sub?.feedback && (
                  <small className="feedback-line">
                    Retour : <LatexText text={sub.feedback.slice(0, 140) + (sub.feedback.length > 140 ? '…' : '')} />
                  </small>
                )}
                {item.bareme && item.bareme.length > 0 && (
                  <div className="bareme-compact">
                    <strong>Barème :</strong> {item.bareme.map((b) => `${b.label} (${b.max_points} pt)`).join(' · ')}
                  </div>
                )}
                {item.attachment_url && (
                  <div className="attach-card-media">
                    <AttachmentPreview path={item.attachment_url} label={item.title} />
                  </div>
                )}
                <div className="card-actions">
                  {item.attachment_url ? (
                    <button className="link" type="button" onClick={() => onRead(item.attachment_url!, item.title)}>
                      Lire le sujet <Eye size={13} />
                    </button>
                  ) : <span />}
                  {sub ? (
                    <button
                      className={graded ? 'btn btn-primary btn-small' : 'btn btn-small'}
                      type="button"
                      onClick={() => onViewResult(sub)}
                    >
                      {graded ? 'Voir le résultat' : 'Voir mon rendu'}
                    </button>
                  ) : (
                    <button className="btn btn-primary btn-small" type="button" onClick={() => onSubmit(item)}>
                      Rendre
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function SubmissionsScreen({
  submissions,
  exercises,
  onViewResult,
  onRefresh,
}: {
  submissions: Submission[];
  exercises: Exercise[];
  onViewResult: (submission: Submission) => void;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState<'all' | 'pending' | 'graded'>('all');
  const titleOf = (id: string): string => exercises.find((item) => item.id === id)?.title ?? 'Exercice à rendre';

  const filtered = submissions.filter((item) => {
    if (filter === 'pending' && item.status !== 'submitted') return false;
    if (filter === 'graded' && item.status !== 'graded') return false;
    return true;
  });

  const gradedCount = submissions.filter((s) => s.status === 'graded').length;
  const pendingCount = submissions.length - gradedCount;

  return (
    <>
      <PageHeader
        title="Mes rendus"
        subtitle="Retrouvez vos copies déposées, vos notes sur 20 et les appréciations de vos professeurs."
        action={
          <button className="btn btn-small" type="button" onClick={onRefresh}>
            <RefreshCw size={13} /> Actualiser
          </button>
        }
      />
      <div className="toolbar">
        <FilterTabs
          label="Filtrer les rendus"
          value={filter}
          onChange={setFilter}
          options={[
            { id: 'all', label: 'Tous', count: submissions.length },
            { id: 'graded', label: 'Corrigés', count: gradedCount },
            { id: 'pending', label: 'En attente', count: pendingCount },
          ]}
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<IconPaperPlane size={24} />}
          title={filter === 'graded' ? 'Aucun devoir corrigé pour le moment' : 'Aucun rendu'}
          hint={
            filter === 'graded' && pendingCount > 0
              ? 'Vos copies envoyées sont en attente de correction par votre professeur.'
              : undefined
          }
        />
      ) : (
        <div className="panel">
          {filtered.map((item) => (
            <div className="row" key={item.id}>
              <div>
                <strong>{titleOf(item.exercise_id)}</strong>
                <MetaLine
                  items={[
                    `Envoyé le ${formatDateTime(item.created_at)}`,
                    item.note ? `« ${item.note.slice(0, 80)}${item.note.length > 80 ? '…' : ''} »` : null,
                  ]}
                />
                {item.status === 'graded' && item.feedback && (
                  <small className="feedback-line">
                    Retour : <LatexText text={item.feedback} />
                  </small>
                )}
                {item.attachment_url && (
                  <div className="attach-card-media">
                    <AttachmentPreview path={item.attachment_url} label={`Rendu · ${titleOf(item.exercise_id)}`} compact />
                  </div>
                )}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {item.status === 'graded' && typeof item.grade === 'number' && (
                    <Badge tone={item.grade >= 14 ? 'green' : item.grade >= 10 ? 'blue' : 'red'}>
                      {item.grade}/20
                    </Badge>
                  )}
                  {item.status === 'graded' ? <Badge tone="green">Corrigé</Badge> : <Badge tone="blue">En attente</Badge>}
                </div>
                <button
                  type="button"
                  className={item.status === 'graded' ? 'btn btn-primary btn-small' : 'btn btn-small'}
                  onClick={() => onViewResult(item)}
                >
                  {item.status === 'graded' ? 'Voir le résultat' : 'Détails'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function AnnouncementsScreen({ announcements }: { announcements: Announcement[] }) {
  return (
    <>
      <PageHeader title="Annonces" />
      {announcements.length === 0 ? (
        <EmptyState icon={<IconSpeaker size={24} />} title="Aucune annonce" />
      ) : (
        <div className="cards">
          {announcements.map((item) => (
            <article className="card" key={item.id}>
              <MetaLine items={[formatDate(item.created_at)]} />
              <h3>{item.title}</h3>
              <p><LatexText text={item.body} /></p>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
