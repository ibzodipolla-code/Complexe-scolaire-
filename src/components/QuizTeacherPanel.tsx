import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronUp,
  Copy,
  Eye,
  FileText,
  FileUp,
  Loader2,
  Minus,
  PenLine,
  Plus,
  Sigma,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { LatexText } from '@/components/LatexText';
import {
  MathKeyboardDock,
  RichMathInput,
  type KeyAction,
  type KeyboardDockController,
  type KeyboardTab,
} from '@/components/VisualMathEditor';
import { ConfirmDialog, EmptyState, FilterTabs, KpiStrip, MetaLine, PageHeader, SearchBar } from '@/components/ui';
import { fileToQuizPayload, requestQuizGeneration } from '@/lib/aiClient';
import { db, handleFirestoreError, OperationType, timestampToIso } from '@/lib/firebase';
import {
  appendVirtualText,
  backspaceVirtualContent,
  upsertMathSegment,
} from '@/lib/mathAst';
import { IconQuiz } from '@/icons';
import {
  formatDate,
  formatDateTime,
  type ClassInfo,
  type Profile,
  type Quiz,
  type QuizAnswerKeyItem,
  type QuizAttempt,
} from '@/types';

type EditableQuestion = {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correct_index: number;
  explanation: string;
  points: number;
};

type BuilderScreen = 'choose' | 'ai-upload' | 'ai-settings' | 'studio' | 'preview';
type ActiveFieldTarget = 'prompt' | 'opt-0' | 'opt-1' | 'opt-2' | 'opt-3' | 'explanation';

type QuizBuilderState = {
  quizId: string | null;
  screen: BuilderScreen;
  cameFromAi: boolean;
  title: string;
  description: string;
  subject: string;
  classId: string;
  status: 'draft' | 'published';
  sourceNames: string[];
  questions: EditableQuestion[];
  aiFiles: File[];
  aiQuestionCount: number;
  aiDifficulty: 'facile' | 'moyen' | 'difficile';
  aiInstructions: string;
  dirty: boolean;
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const QUESTION_COUNTS = [4, 6, 8, 10, 12, 15];

function createEmptyQuestion(index: number): EditableQuestion {
  return {
    id: `q-${Date.now().toString(36)}-${index}`,
    prompt: '',
    options: ['', '', '', ''],
    correct_index: 0,
    explanation: '',
    points: 2,
  };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

function isQuestionComplete(q: EditableQuestion): boolean {
  return q.prompt.trim().length > 0 && q.options.filter((o) => o.trim().length > 0).length >= 2;
}

function getFieldValue(q: EditableQuestion, target: ActiveFieldTarget): string {
  if (target === 'prompt') return q.prompt;
  if (target === 'explanation') return q.explanation;
  const idx = Number(target.split('-')[1]);
  return q.options[idx] ?? '';
}

function setFieldValue(q: EditableQuestion, target: ActiveFieldTarget, value: string): EditableQuestion {
  if (target === 'prompt') return { ...q, prompt: value };
  if (target === 'explanation') return { ...q, explanation: value };
  const idx = Number(target.split('-')[1]);
  if (Number.isInteger(idx) && idx >= 0 && idx < 4) {
    const opts = [...q.options] as [string, string, string, string];
    opts[idx] = value;
    return { ...q, options: opts };
  }
  return q;
}

function getFieldLabel(target: ActiveFieldTarget): string {
  if (target === 'prompt') return 'Question';
  if (target === 'explanation') return 'Explication';
  const idx = Number(target.split('-')[1]);
  return `Choix ${OPTION_LETTERS[idx] ?? ''}`.trim();
}

function pluralQuestions(count: number): string {
  return `${count} question${count > 1 ? 's' : ''}`;
}

export function QuizTeacherPanel({
  profile,
  classes,
  classNameOf,
}: {
  profile: Profile;
  classes: ClassInfo[];
  classNameOf: (id: string | null) => string;
}) {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [search, setSearch] = useState('');

  const [selectedQuiz, setSelectedQuiz] = useState<Quiz | null>(null);
  const [selectedKey, setSelectedKey] = useState<QuizAnswerKeyItem[]>([]);
  const [selectedAttempts, setSelectedAttempts] = useState<QuizAttempt[]>([]);
  const [detailTab, setDetailTab] = useState<'preview' | 'results'>('preview');
  const [detailLoading, setDetailLoading] = useState(false);

  const [builder, setBuilder] = useState<QuizBuilderState | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Quiz | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadQuizzes = useCallback(async () => {
    try {
      const snap = await getDocs(
        query(collection(db, 'quizzes'), where('teacher_id', '==', profile.id), limit(100)),
      );
      const list: Quiz[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            class_id: String(data.class_id ?? ''),
            teacher_id: String(data.teacher_id ?? ''),
            subject: (data.subject as string | null) ?? null,
            title: String(data.title ?? ''),
            description: (data.description as string | null) ?? null,
            status: (data.status === 'published' ? 'published' : 'draft') as Quiz['status'],
            total_points: Number(data.total_points ?? 0),
            source_names: Array.isArray(data.source_names) ? data.source_names.map(String) : [],
            questions: Array.isArray(data.questions) ? (data.questions as Quiz['questions']) : [],
            created_at: timestampToIso(data.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      setQuizzes(list);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'quizzes');
    } finally {
      setLoading(false);
    }
  }, [profile.id]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  const openQuizDetail = async (quiz: Quiz): Promise<void> => {
    setSelectedQuiz(quiz);
    setDetailTab('preview');
    setDetailLoading(true);
    setSelectedKey([]);
    setSelectedAttempts([]);
    setError(null);
    try {
      const [keySnap, attemptsSnap] = await Promise.all([
        getDoc(doc(db, 'quiz_answer_keys', quiz.id)),
        getDocs(query(collection(db, 'quiz_attempts'), where('quiz_id', '==', quiz.id), limit(200))),
      ]);
      if (keySnap.exists()) {
        const answers = keySnap.data().answers;
        setSelectedKey(Array.isArray(answers) ? (answers as QuizAnswerKeyItem[]) : []);
      }
      const attempts = attemptsSnap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            quiz_id: String(data.quiz_id ?? ''),
            class_id: String(data.class_id ?? ''),
            student_id: String(data.student_id ?? ''),
            student_name: (data.student_name as string | null) ?? null,
            score: Number(data.score ?? 0),
            total_points: Number(data.total_points ?? 0),
            grade_on_20: Number(data.grade_on_20 ?? 0),
            correct_count: Number(data.correct_count ?? 0),
            question_count: Number(data.question_count ?? 0),
            details: Array.isArray(data.details) ? (data.details as QuizAttempt['details']) : [],
            created_at: timestampToIso(data.created_at),
          };
        })
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      setSelectedAttempts(attempts);
    } catch {
      setError('Impossible de charger les réponses et résultats.');
    } finally {
      setDetailLoading(false);
    }
  };

  const openNewBuilder = (): void => {
    setError(null);
    setSelectedQuiz(null);
    setBuilder({
      quizId: null,
      screen: 'choose',
      cameFromAi: false,
      title: '',
      description: '',
      subject: profile.subject ?? '',
      classId: classes[0]?.id ?? '',
      status: 'published',
      sourceNames: [],
      questions: [createEmptyQuestion(1)],
      aiFiles: [],
      aiQuestionCount: 6,
      aiDifficulty: 'moyen',
      aiInstructions: '',
      dirty: false,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openEditBuilder = (quiz: Quiz, keyItems: QuizAnswerKeyItem[]): void => {
    const keyMap = new Map(keyItems.map((k) => [k.question_id, k]));
    setError(null);
    setBuilder({
      quizId: quiz.id,
      screen: 'studio',
      cameFromAi: false,
      title: quiz.title,
      description: quiz.description ?? '',
      subject: quiz.subject ?? '',
      classId: quiz.class_id,
      status: quiz.status,
      sourceNames: quiz.source_names ?? [],
      questions:
        quiz.questions.length > 0
          ? quiz.questions.map((q) => {
              const key = keyMap.get(q.id);
              return {
                id: q.id,
                prompt: q.prompt,
                options: [
                  q.options[0] ?? '',
                  q.options[1] ?? '',
                  q.options[2] ?? '',
                  q.options[3] ?? '',
                ],
                correct_index: key?.correct_index ?? 0,
                explanation: key?.explanation ?? '',
                points: q.points || 2,
              };
            })
          : [createEmptyQuestion(1)],
      aiFiles: [],
      aiQuestionCount: 6,
      aiDifficulty: 'moyen',
      aiInstructions: '',
      dirty: false,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveBuilder = async (targetStatus?: 'draft' | 'published'): Promise<void> => {
    if (!builder) return;
    if (!builder.classId) {
      setError('Sélectionnez une classe.');
      return;
    }
    const validQuestions = builder.questions.filter((q) => q.prompt.trim().length > 0);
    if (validQuestions.length === 0) {
      setError('Ajoutez au moins une question.');
      return;
    }
    const fallbackTitle = `Quiz du ${formatDate(new Date().toISOString())}`;
    const finalTitle = builder.title.trim() || fallbackTitle;
    const finalStatus = targetStatus ?? builder.status;
    const totalPoints =
      Math.round(
        validQuestions.reduce((acc, q) => acc + Math.max(0.5, Number(q.points) || 1), 0) * 100,
      ) / 100;

    // Public quiz document NEVER contains correct_index or explanation.
    const publicQuestions = validQuestions.map((q, idx) => ({
      id: q.id || `q-${idx + 1}`,
      prompt: q.prompt.trim(),
      options: q.options.map((opt, oi) => opt.trim() || `Option ${oi + 1}`),
      points: Math.max(0.5, Number(q.points) || 1),
    }));

    const answerKeyItems: QuizAnswerKeyItem[] = validQuestions.map((q, idx) => ({
      question_id: q.id || `q-${idx + 1}`,
      correct_index: Math.max(0, Math.min(3, q.correct_index)),
      explanation: q.explanation.trim(),
      points: Math.max(0.5, Number(q.points) || 1),
    }));

    setSaving(true);
    setError(null);
    try {
      if (builder.quizId) {
        await updateDoc(doc(db, 'quizzes', builder.quizId), {
          class_id: builder.classId,
          subject: builder.subject.trim() || null,
          title: finalTitle,
          description: builder.description.trim() || null,
          status: finalStatus,
          total_points: totalPoints,
          source_names: builder.sourceNames.slice(0, 4),
          questions: publicQuestions,
          updated_at: serverTimestamp(),
        });
        await setDoc(doc(db, 'quiz_answer_keys', builder.quizId), {
          quiz_id: builder.quizId,
          teacher_id: profile.id,
          class_id: builder.classId,
          answers: answerKeyItems,
          created_at: serverTimestamp(),
          updated_at: serverTimestamp(),
        });
      } else {
        const ref = await addDoc(collection(db, 'quizzes'), {
          class_id: builder.classId,
          teacher_id: profile.id,
          subject: builder.subject.trim() || null,
          title: finalTitle,
          description: builder.description.trim() || null,
          status: finalStatus,
          total_points: totalPoints,
          source_names: builder.sourceNames.slice(0, 4),
          questions: publicQuestions,
          created_at: serverTimestamp(),
        });
        await setDoc(doc(db, 'quiz_answer_keys', ref.id), {
          quiz_id: ref.id,
          teacher_id: profile.id,
          class_id: builder.classId,
          answers: answerKeyItems,
          created_at: serverTimestamp(),
        });
      }
      setBuilder(null);
      setSelectedQuiz(null);
      await loadQuizzes();
    } catch {
      setError('Enregistrement impossible. Réessayez.');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (quiz: Quiz): Promise<void> => {
    const nextStatus = quiz.status === 'published' ? 'draft' : 'published';
    try {
      await updateDoc(doc(db, 'quizzes', quiz.id), {
        status: nextStatus,
        updated_at: serverTimestamp(),
      });
      setQuizzes((cur) => cur.map((q) => (q.id === quiz.id ? { ...q, status: nextStatus } : q)));
      if (selectedQuiz?.id === quiz.id) {
        setSelectedQuiz({ ...selectedQuiz, status: nextStatus });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `quizzes/${quiz.id}`);
    }
  };

  const deleteQuiz = async (quiz: Quiz): Promise<void> => {
    if (quiz.teacher_id !== profile.id) return;
    try {
      await Promise.all([
        deleteDoc(doc(db, 'quizzes', quiz.id)),
        deleteDoc(doc(db, 'quiz_answer_keys', quiz.id)).catch(() => undefined),
      ]);
      setQuizzes((cur) => cur.filter((q) => q.id !== quiz.id));
      if (selectedQuiz?.id === quiz.id) setSelectedQuiz(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `quizzes/${quiz.id}`);
    }
  };

  const requestExitBuilder = (): void => {
    if (builder?.dirty) {
      setConfirmExit(true);
      return;
    }
    setBuilder(null);
    setError(null);
  };

  const publishedCount = useMemo(
    () => quizzes.filter((q) => q.status === 'published').length,
    [quizzes],
  );
  const draftCount = quizzes.length - publishedCount;

  const filteredQuizzes = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quizzes.filter((q) => {
      if (statusFilter !== 'all' && q.status !== statusFilter) return false;
      if (!term) return true;
      return (
        q.title.toLowerCase().includes(term) ||
        (q.subject ?? '').toLowerCase().includes(term) ||
        classNameOf(q.class_id).toLowerCase().includes(term)
      );
    });
  }, [quizzes, statusFilter, search, classNameOf]);

  const averageOn20 = useMemo(() => {
    if (selectedAttempts.length === 0) return '—';
    const avg = selectedAttempts.reduce((acc, a) => acc + a.grade_on_20, 0) / selectedAttempts.length;
    return `${avg.toFixed(1)}/20`;
  }, [selectedAttempts]);

  const bestOn20 = useMemo(() => {
    if (selectedAttempts.length === 0) return '—';
    return `${Math.max(...selectedAttempts.map((a) => a.grade_on_20)).toFixed(1)}/20`;
  }, [selectedAttempts]);

  /* --------------------------------------------------------------
     Full-page Quiz Builder (Entry → AI Auto-Flow OR Visual Studio)
     -------------------------------------------------------------- */
  if (builder) {
    return (
      <>
        <QuizBuilderView
          builder={builder}
          classes={classes}
          classNameOf={classNameOf}
          saving={saving}
          error={error}
          onError={setError}
          onChange={setBuilder}
          onSave={saveBuilder}
          onExit={requestExitBuilder}
        />
        <ConfirmDialog
          open={confirmExit}
          title="Quitter la création ?"
          message="Vos modifications non enregistrées seront perdues."
          confirmLabel="Quitter"
          cancelLabel="Rester"
          danger
          onConfirm={() => {
            setConfirmExit(false);
            setBuilder(null);
            setError(null);
          }}
          onClose={() => setConfirmExit(false)}
        />
      </>
    );
  }

  /* --------------------------------------------------------------
     Teacher Quiz Detail & Results View
     -------------------------------------------------------------- */
  if (selectedQuiz) {
    const keyMap = new Map(selectedKey.map((k) => [k.question_id, k]));
    return (
      <div className="qz-step-panel">
        <button type="button" className="class-back-link" onClick={() => setSelectedQuiz(null)}>
          <ArrowLeft size={14} /> Quiz
        </button>

        <PageHeader
          title={selectedQuiz.title}
          subtitle={`${classNameOf(selectedQuiz.class_id)}${selectedQuiz.subject ? ` · ${selectedQuiz.subject}` : ''} · ${pluralQuestions(selectedQuiz.questions.length)} · ${selectedQuiz.total_points} pts`}
          action={
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" type="button" onClick={() => void togglePublish(selectedQuiz)}>
                {selectedQuiz.status === 'published' ? 'Brouillon' : 'Publier'}
              </button>
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => openEditBuilder(selectedQuiz, selectedKey)}
              >
                <PenLine size={14} /> Modifier
              </button>
              <button
                className="icon-btn"
                type="button"
                aria-label="Supprimer ce quiz"
                title="Supprimer"
                onClick={() => setPendingDelete(selectedQuiz)}
              >
                <Trash2 size={16} />
              </button>
            </div>
          }
        />

        {error && (
          <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
            {error}
          </div>
        )}

        <div className="qz-toolbar">
          <FilterTabs
            label="Affichage du quiz"
            value={detailTab}
            onChange={setDetailTab}
            options={[
              { id: 'preview', label: 'Corrigé', count: selectedQuiz.questions.length },
              { id: 'results', label: 'Résultats', count: selectedAttempts.length },
            ]}
          />
          <span className={`qz-status ${selectedQuiz.status === 'published' ? 'is-published' : 'is-draft'}`}>
            <span className="qz-status-dot" aria-hidden="true" />
            {selectedQuiz.status === 'published' ? 'Publié' : 'Brouillon'}
          </span>
        </div>

        {detailLoading ? (
          <div className="panel" style={{ padding: 28, color: 'var(--muted)' }}>
            Chargement…
          </div>
        ) : detailTab === 'preview' ? (
          <div className="quiz-preview-list">
            {selectedQuiz.questions.map((q, idx) => {
              const key = keyMap.get(q.id);
              return (
                <article className="quiz-question-card" key={q.id}>
                  <div className="quiz-question-head">
                    <span className="quiz-q-num">Question {idx + 1}</span>
                    <span className="quiz-q-pts">
                      {q.points} pt{q.points > 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="quiz-q-prompt">
                    <LatexText text={q.prompt} block />
                  </div>
                  <div className="quiz-options-grid">
                    {q.options.map((opt, oi) => {
                      const isCorrect = key?.correct_index === oi;
                      return (
                        <div
                          key={oi}
                          className={`quiz-option-item${isCorrect ? ' is-correct' : ''}`}
                        >
                          <span className="quiz-option-letter">{OPTION_LETTERS[oi]}</span>
                          <div className="quiz-option-text">
                            <LatexText text={opt} />
                          </div>
                          {isCorrect && <CheckCircle2 size={16} className="quiz-correct-icon" />}
                        </div>
                      );
                    })}
                  </div>
                  {key?.explanation && (
                    <div className="quiz-explanation-box">
                      <strong>Corrigé :</strong> <LatexText text={key.explanation} />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <>
            <KpiStrip
              items={[
                { label: 'Élèves', value: selectedAttempts.length },
                { label: 'Moyenne', value: averageOn20 },
                { label: 'Meilleure', value: bestOn20 },
              ]}
            />
            {selectedAttempts.length === 0 ? (
              <EmptyState icon={<Users size={24} />} title="Aucun résultat" hint="" />
            ) : (
              <>
                <div className="panel table-wrap qz-results-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Élève</th>
                        <th>Date</th>
                        <th>Réussite</th>
                        <th>Score</th>
                        <th>Note /20</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedAttempts.map((att) => {
                        const tone =
                          att.grade_on_20 >= 14
                            ? 'is-published'
                            : att.grade_on_20 >= 10
                              ? 'is-info'
                              : 'is-danger';
                        return (
                          <tr key={att.id}>
                            <td>
                              <strong>{att.student_name || att.student_id}</strong>
                            </td>
                            <td>{formatDateTime(att.created_at)}</td>
                            <td className="tabular-nums">
                              {att.correct_count} / {att.question_count}
                            </td>
                            <td className="tabular-nums">
                              {att.score} / {att.total_points}
                            </td>
                            <td>
                              <span className={`qz-status ${tone} tabular-nums`}>
                                <span className="qz-status-dot" aria-hidden="true" />
                                {att.grade_on_20.toFixed(1)}/20
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="qz-results-cards">
                  {selectedAttempts.map((att) => {
                    const tone =
                      att.grade_on_20 >= 14
                        ? 'is-published'
                        : att.grade_on_20 >= 10
                          ? 'is-info'
                          : 'is-danger';
                    return (
                      <div className="qz-result-row-card" key={att.id}>
                        <div>
                          <strong>{att.student_name || att.student_id}</strong>
                          <small>
                            {att.correct_count}/{att.question_count} · {formatDate(att.created_at)}
                          </small>
                        </div>
                        <span className={`qz-status ${tone} tabular-nums`} style={{ fontSize: 14 }}>
                          <span className="qz-status-dot" aria-hidden="true" />
                          {att.grade_on_20.toFixed(1)}/20
                        </span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}

        <ConfirmDialog
          open={pendingDelete !== null}
          title="Supprimer ce quiz ?"
          message="Action définitive."
          confirmLabel="Supprimer"
          danger
          onConfirm={() => {
            if (pendingDelete) void deleteQuiz(pendingDelete);
            setPendingDelete(null);
          }}
          onClose={() => setPendingDelete(null)}
        />
      </div>
    );
  }

  /* --------------------------------------------------------------
     Teacher Quiz Hub (Minimal, Clean)
     -------------------------------------------------------------- */
  return (
    <div className="qz-step-panel">
      <PageHeader
        title="Quiz"
        action={
          quizzes.length > 0 ? (
            <button className="btn btn-primary" type="button" onClick={openNewBuilder}>
              <Plus size={16} /> Nouveau quiz
            </button>
          ) : undefined
        }
      />

      {error && (
        <div className="form-error" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {!loading && quizzes.length > 0 && (
        <div className="qz-toolbar">
          <FilterTabs
            label="Filtrer les quiz"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { id: 'all', label: 'Tous', count: quizzes.length },
              { id: 'published', label: 'Publiés', count: publishedCount },
              { id: 'draft', label: 'Brouillons', count: draftCount },
            ]}
          />
          <SearchBar
            value={search}
            onChange={setSearch}
            placeholder="Rechercher…"
            label="Rechercher un quiz"
          />
        </div>
      )}

      {loading ? (
        <div className="panel" style={{ padding: 28, color: 'var(--muted)' }}>
          Chargement…
        </div>
      ) : quizzes.length === 0 ? (
        <div className="panel qz-empty-hub">
          <div className="qz-empty-hub-icon">
            <IconQuiz size={26} />
          </div>
          <h2>Aucun quiz</h2>
          <button className="btn btn-primary" type="button" onClick={openNewBuilder}>
            <Plus size={16} /> Créer un quiz
          </button>
        </div>
      ) : filteredQuizzes.length === 0 ? (
        <EmptyState icon={<IconQuiz size={24} />} title="Aucun résultat" hint="" />
      ) : (
        <div className="qz-grid">
          {filteredQuizzes.map((q) => (
            <article className="qz-card" key={q.id}>
              <div className="qz-card-top">
                <span className={`qz-status ${q.status === 'published' ? 'is-published' : 'is-draft'}`}>
                  <span className="qz-status-dot" aria-hidden="true" />
                  {q.status === 'published' ? 'Publié' : 'Brouillon'}
                </span>
                <span className="muted" style={{ fontSize: 12 }}>
                  {formatDate(q.created_at)}
                </span>
              </div>

              <button
                type="button"
                className="qz-card-title"
                onClick={() => void openQuizDetail(q)}
              >
                {q.title}
              </button>

              <MetaLine
                items={[
                  classNameOf(q.class_id),
                  pluralQuestions(q.questions.length),
                  `${q.total_points} pts`,
                ]}
              />

              <div className="qz-card-footer">
                <button
                  type="button"
                  className="link"
                  onClick={() => void openQuizDetail(q)}
                >
                  Ouvrir <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Supprimer ${q.title}`}
                  title="Supprimer"
                  onClick={() => setPendingDelete(q)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Supprimer ce quiz ?"
        message="Action définitive."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => {
          if (pendingDelete) void deleteQuiz(pendingDelete);
          setPendingDelete(null);
        }}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}

/* ==================================================================
   Dedicated Full-Page Builder (Entry / AI Auto-Flow / Visual Studio)
   ================================================================== */
function QuizBuilderView({
  builder,
  classes,
  classNameOf,
  saving,
  error,
  onError,
  onChange,
  onSave,
  onExit,
}: {
  builder: QuizBuilderState;
  classes: ClassInfo[];
  classNameOf: (id: string | null) => string;
  saving: boolean;
  error: string | null;
  onError: (msg: string | null) => void;
  onChange: (next: QuizBuilderState) => void;
  onSave: (targetStatus?: 'draft' | 'published') => Promise<void>;
  onExit: () => void;
}) {
  const [activeQIndex, setActiveQIndex] = useState(0);
  const [activeField, setActiveField] = useState<ActiveFieldTarget>('prompt');
  const [expandedExplanations, setExpandedExplanations] = useState<Record<string, boolean>>({});
  const [isMobileDevice, setIsMobileDevice] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 720px), (pointer: coarse)').matches
      : false,
  );

  const [kb, setKb] = useState<{
    open: boolean;
    mode: 'text' | 'math';
    tab: KeyboardTab;
    sessionKey: number;
    mathIndex: number | null;
    initialLatex: string;
    initialDisplay: boolean;
    initialAction?: KeyAction;
  }>({
    open: false,
    mode: 'text',
    tab: 'abc',
    sessionKey: 0,
    mathIndex: null,
    initialLatex: '',
    initialDisplay: false,
  });

  const [generating, setGenerating] = useState(false);
  const [uploadConfirmed, setUploadConfirmed] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const extraFileInputRef = useRef<HTMLInputElement | null>(null);
  const autoAdvanceRef = useRef<number | null>(null);
  const mathIndexRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 720px), (pointer: coarse)');
    const sync = () => setIsMobileDevice(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    return () => {
      if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);
    };
  }, []);

  useEffect(() => {
    if (activeQIndex >= builder.questions.length) {
      setActiveQIndex(Math.max(0, builder.questions.length - 1));
    }
  }, [activeQIndex, builder.questions.length]);

  const suppressNativeKeyboard = isMobileDevice;

  const patch = (partial: Partial<QuizBuilderState>, markDirty = true) => {
    onChange({ ...builder, ...partial, dirty: markDirty ? true : builder.dirty });
  };

  const activeQuestion = builder.questions[activeQIndex] ?? builder.questions[0];

  const updateQuestion = (index: number, updater: (q: EditableQuestion) => EditableQuestion) => {
    const next = builder.questions.map((q, i) => (i === index ? updater(q) : q));
    patch({ questions: next });
  };

  const addQuestion = () => {
    const created = createEmptyQuestion(builder.questions.length + 1);
    patch({ questions: [...builder.questions, created] });
    setActiveQIndex(builder.questions.length);
    setActiveField('prompt');
    mathIndexRef.current = null;
    setKb((cur) => ({ ...cur, mathIndex: null }));
  };

  const duplicateQuestion = (index: number) => {
    const src = builder.questions[index];
    if (!src) return;
    const copy: EditableQuestion = {
      ...src,
      id: `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      options: [...src.options] as [string, string, string, string],
    };
    const next = builder.questions.slice();
    next.splice(index + 1, 0, copy);
    patch({ questions: next });
    setActiveQIndex(index + 1);
    mathIndexRef.current = null;
  };

  const removeQuestion = (index: number) => {
    if (builder.questions.length <= 1) return;
    const next = builder.questions.filter((_, i) => i !== index);
    patch({ questions: next });
    setActiveQIndex((cur) => Math.max(0, Math.min(cur, next.length - 1)));
    mathIndexRef.current = null;
  };

  const openTextKeyboard = (target: ActiveFieldTarget) => {
    setActiveField(target);
    mathIndexRef.current = null;
    setKb((cur) => ({
      ...cur,
      open: true,
      mode: 'text',
      tab: 'abc',
      mathIndex: null,
      initialAction: undefined,
    }));
  };

  const openMathKeyboard = (
    target: ActiveFieldTarget,
    options?: {
      mathIndex?: number | null;
      initialLatex?: string;
      initialDisplay?: boolean;
      initialAction?: KeyAction;
      tab?: KeyboardTab;
    },
  ) => {
    setActiveField(target);
    const nextMathIndex = options?.mathIndex ?? null;
    mathIndexRef.current = nextMathIndex;
    const nextTab: KeyboardTab =
      options?.tab ?? (options?.initialAction ? 'numbers' : 'templates');
    setKb((cur) => ({
      open: true,
      mode: 'math',
      tab: nextTab,
      sessionKey: cur.sessionKey + 1,
      mathIndex: nextMathIndex,
      initialLatex: options?.initialLatex ?? '',
      initialDisplay: options?.initialDisplay ?? false,
      initialAction: options?.initialAction,
    }));
  };

  const dockController: KeyboardDockController = {
    open: kb.open,
    label: getFieldLabel(activeField),
    mode: kb.mode,
    tab: kb.tab,
    sessionKey: kb.sessionKey,
    initialLatex: kb.initialLatex,
    initialDisplay: kb.initialDisplay,
    initialAction: kb.initialAction,
    canDeleteMath: kb.mode === 'math' && kb.mathIndex !== null,
    onTabChange: (tab) => {
      if (tab === 'abc') mathIndexRef.current = null;
      setKb((cur) => ({
        ...cur,
        tab,
        mode: tab === 'abc' ? 'text' : 'math',
        mathIndex: tab === 'abc' ? null : mathIndexRef.current,
      }));
    },
    onInsertText: (text) => {
      if (!activeQuestion) return;
      updateQuestion(activeQIndex, (q) => {
        if (activeField === 'explanation') {
          setExpandedExplanations((cur) => ({ ...cur, [q.id]: true }));
        }
        return setFieldValue(q, activeField, appendVirtualText(getFieldValue(q, activeField), text));
      });
    },
    onBackspaceText: () => {
      if (!activeQuestion) return;
      updateQuestion(activeQIndex, (q) =>
        setFieldValue(q, activeField, backspaceVirtualContent(getFieldValue(q, activeField))),
      );
    },
    onLiveMathChange: (latex, display) => {
      if (!activeQuestion) return;
      const currentVal = getFieldValue(activeQuestion, activeField);
      const result = upsertMathSegment(currentVal, mathIndexRef.current, latex, display);
      mathIndexRef.current = result.mathIndex;
      setKb((cur) =>
        cur.mathIndex === result.mathIndex ? cur : { ...cur, mathIndex: result.mathIndex },
      );
      updateQuestion(activeQIndex, (q) => {
        if (activeField === 'explanation') {
          setExpandedExplanations((cur) => ({ ...cur, [q.id]: true }));
        }
        return setFieldValue(q, activeField, result.value);
      });
    },
    onDeleteMath: () => {
      if (!activeQuestion || mathIndexRef.current === null) return;
      const currentVal = getFieldValue(activeQuestion, activeField);
      const result = upsertMathSegment(currentVal, mathIndexRef.current, '', false);
      updateQuestion(activeQIndex, (q) => setFieldValue(q, activeField, result.value));
      mathIndexRef.current = null;
      setKb((cur) => ({
        ...cur,
        mathIndex: null,
        sessionKey: cur.sessionKey + 1,
        initialLatex: '',
        initialDisplay: false,
        initialAction: undefined,
      }));
    },
    onSwitchToMath: (initialAction) => {
      openMathKeyboard(activeField, {
        mathIndex: null,
        initialLatex: '',
        initialDisplay: false,
        initialAction,
        tab: initialAction ? 'numbers' : 'templates',
      });
    },
    onDismiss: () => {
      mathIndexRef.current = null;
      setKb((cur) => ({ ...cur, open: false, mathIndex: null }));
    },
  };

  const totalPoints = useMemo(
    () =>
      Math.round(
        builder.questions.reduce((acc, q) => acc + Math.max(0.5, Number(q.points) || 1), 0) * 100,
      ) / 100,
    [builder.questions],
  );

  const validCount = useMemo(
    () => builder.questions.filter((q) => q.prompt.trim().length > 0).length,
    [builder.questions],
  );

  /* ---- AI File Selection + Auto-Advance ---- */
  const handleAiUpload = (incoming: FileList | File[], shouldAutoAdvance: boolean) => {
    const picked = Array.from(incoming);
    if (picked.length === 0) return;
    const combined = shouldAutoAdvance
      ? picked.slice(0, 2)
      : [...builder.aiFiles, ...picked].slice(0, 2);

    onError(null);
    if (autoAdvanceRef.current) window.clearTimeout(autoAdvanceRef.current);

    if (shouldAutoAdvance) {
      setUploadConfirmed(true);
      patch({ aiFiles: combined, sourceNames: combined.map((f) => f.name) });
      autoAdvanceRef.current = window.setTimeout(() => {
        setUploadConfirmed(false);
        onChange({
          ...builder,
          aiFiles: combined,
          sourceNames: combined.map((f) => f.name),
          screen: 'ai-settings',
          dirty: true,
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }, 450);
    } else {
      patch({ aiFiles: combined, sourceNames: combined.map((f) => f.name) });
    }
  };

  const removeAiFile = (idx: number) => {
    const next = builder.aiFiles.filter((_, i) => i !== idx);
    if (next.length === 0) {
      patch({ aiFiles: [], sourceNames: [], screen: 'ai-upload' });
      return;
    }
    patch({ aiFiles: next, sourceNames: next.map((f) => f.name) });
  };

  const handleGenerateAi = async () => {
    if (builder.aiFiles.length === 0) {
      patch({ screen: 'ai-upload' }, false);
      return;
    }
    if (!builder.classId) {
      onError('Choisissez une classe.');
      return;
    }
    setGenerating(true);
    onError(null);
    try {
      const payloads = await Promise.all(builder.aiFiles.map((f) => fileToQuizPayload(f)));
      const result = await requestQuizGeneration({
        documents: payloads,
        questionCount: builder.aiQuestionCount,
        difficulty: builder.aiDifficulty,
        instructions: builder.aiInstructions.trim() || undefined,
      });
      const generated: EditableQuestion[] = result.questions.map((q, idx) => ({
        id: `q-${Date.now().toString(36)}-${idx + 1}`,
        prompt: q.prompt,
        options: [
          q.options[0] ?? 'Option A',
          q.options[1] ?? 'Option B',
          q.options[2] ?? 'Option C',
          q.options[3] ?? 'Option D',
        ],
        correct_index: Math.max(0, Math.min(3, q.correct_index)),
        explanation: q.explanation ?? '',
        points: q.points || 2,
      }));
      patch({
        cameFromAi: true,
        title: builder.title.trim() || result.title || 'Quiz généré',
        description: result.description ?? '',
        sourceNames: builder.aiFiles.map((f) => f.name),
        questions: generated,
        screen: 'studio',
      });
      setActiveQIndex(0);
      setActiveField('prompt');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Génération impossible.';
      onError(message);
    } finally {
      setGenerating(false);
    }
  };

  const onDropFiles = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.length) {
      handleAiUpload(e.dataTransfer.files, true);
    }
  };

  const onPickInputFiles = (e: ChangeEvent<HTMLInputElement>, autoAdvance: boolean) => {
    if (e.target.files?.length) {
      handleAiUpload(e.target.files, autoAdvance);
    }
    e.target.value = '';
  };

  /* ----------------------------------------------------------------
     SCREEN 1: Clean Entry Choice (2 sleek cards, zero clutter)
     ---------------------------------------------------------------- */
  if (builder.screen === 'choose') {
    return (
      <div className="qz-flow-page">
        <div className="qz-flow-top">
          <button type="button" className="class-back-link" onClick={onExit}>
            <ArrowLeft size={15} /> Quiz
          </button>
        </div>

        <div className="qz-entry-shell qz-step-panel">
          <h1 className="qz-entry-title">Nouveau quiz</h1>

          <div className="qz-entry-grid">
            <button
              type="button"
              className="qz-entry-card is-ai"
              onClick={() => {
                onError(null);
                patch({ screen: 'ai-upload', cameFromAi: true }, false);
              }}
            >
              <span className="qz-entry-icon">
                <Sparkles size={24} />
              </span>
              <strong>Depuis un document</strong>
              <span>Série d’exercices ou cours</span>
              <span className="qz-entry-arrow">
                <ArrowRight size={18} />
              </span>
            </button>

            <button
              type="button"
              className="qz-entry-card"
              onClick={() => {
                onError(null);
                patch({ screen: 'studio', cameFromAi: false }, false);
              }}
            >
              <span className="qz-entry-icon">
                <Sigma size={24} />
              </span>
              <strong>Création manuelle</strong>
              <span>Clavier mathématique visuel</span>
              <span className="qz-entry-arrow">
                <ArrowRight size={18} />
              </span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ----------------------------------------------------------------
     SCREEN 2 (AI Page 1): Upload Only — Auto-Advances on Drop/Pick!
     ---------------------------------------------------------------- */
  if (builder.screen === 'ai-upload') {
    return (
      <div className="qz-flow-page">
        <div className="qz-flow-top">
          <button
            type="button"
            className="class-back-link"
            onClick={() => {
              onError(null);
              patch({ screen: 'choose' }, false);
            }}
          >
            <ArrowLeft size={15} /> Retour
          </button>
          <div className="qz-mini-dots" aria-label="Étape 1 sur 3">
            <span className="is-active" />
            <span />
            <span />
          </div>
        </div>

        <div className="qz-upload-stage qz-step-panel">
          <div
            className={`qz-upload-hero${dragActive ? ' is-drag' : ''}${uploadConfirmed ? ' is-ok' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDropFiles}
            onClick={() => !uploadConfirmed && fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            aria-label="Importer une série d’exercices"
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !uploadConfirmed) {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,image/png,image/jpeg,image/webp"
              multiple
              style={{ display: 'none' }}
              onChange={(e) => onPickInputFiles(e, true)}
            />

            {uploadConfirmed ? (
              <div className="qz-upload-ok">
                <span className="qz-upload-ok-circle">
                  <Check size={28} />
                </span>
                <strong>{builder.aiFiles.map((f) => f.name).join(' · ')}</strong>
              </div>
            ) : (
              <>
                <span className="qz-upload-hero-icon">
                  <FileUp size={30} />
                </span>
                <h1>Importer une série d’exercices</h1>
                <p>PDF, photo ou texte · 1 à 2 fichiers</p>
                <span className="btn btn-primary qz-upload-cta">Choisir un fichier</span>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ----------------------------------------------------------------
     SCREEN 3 (AI Page 2): Clean Parameters + Generate
     ---------------------------------------------------------------- */
  if (builder.screen === 'ai-settings') {
    return (
      <div className="qz-flow-page">
        <div className="qz-flow-top">
          <button
            type="button"
            className="class-back-link"
            onClick={() => {
              onError(null);
              patch({ screen: 'ai-upload' }, false);
            }}
          >
            <ArrowLeft size={15} /> Fichier
          </button>
          <div className="qz-mini-dots" aria-label="Étape 2 sur 3">
            <span className="is-done" />
            <span className="is-active" />
            <span />
          </div>
        </div>

        <div className="qz-ai-settings-card qz-step-panel">
          <div className="qz-file-pills">
            {builder.aiFiles.map((file, idx) => (
              <div className="qz-file-pill" key={`${file.name}-${idx}`}>
                <FileText size={15} />
                <span className="qz-file-pill-name">{file.name}</span>
                <small>{formatFileSize(file.size)}</small>
                <button
                  type="button"
                  aria-label={`Retirer ${file.name}`}
                  onClick={() => removeAiFile(idx)}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            {builder.aiFiles.length < 2 && (
              <>
                <input
                  ref={extraFileInputRef}
                  type="file"
                  accept=".pdf,.txt,.md,image/png,image/jpeg,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => onPickInputFiles(e, false)}
                />
                <button
                  type="button"
                  className="qz-file-pill is-add"
                  onClick={() => extraFileInputRef.current?.click()}
                >
                  <Plus size={14} /> 2e fichier
                </button>
              </>
            )}
          </div>

          <div className="qz-setting-block">
            <label>Classe</label>
            <div className="qz-chip-row">
              {classes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`qz-choice-btn${builder.classId === c.id ? ' is-active' : ''}`}
                  onClick={() => patch({ classId: c.id })}
                >
                  {c.name}
                </button>
              ))}
            </div>
          </div>

          <div className="qz-setting-block">
            <label>Questions</label>
            <div className="qz-chip-row">
              {QUESTION_COUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`qz-choice-btn is-num${builder.aiQuestionCount === n ? ' is-active' : ''}`}
                  onClick={() => patch({ aiQuestionCount: n })}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="qz-setting-block">
            <label>Difficulté</label>
            <div className="qz-segmented">
              {(
                [
                  { id: 'facile', label: 'Facile' },
                  { id: 'moyen', label: 'Moyen' },
                  { id: 'difficile', label: 'Difficile' },
                ] as const
              ).map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className={builder.aiDifficulty === d.id ? 'is-active' : ''}
                  onClick={() => patch({ aiDifficulty: d.id })}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="qz-setting-block">
            <button
              type="button"
              className="qz-inline-toggle"
              onClick={() => setShowInstructions((v) => !v)}
            >
              {showInstructions ? <ChevronUp size={15} /> : <Plus size={15} />}
              <span>Consigne</span>
            </button>
            {showInstructions && (
              <textarea
                rows={2}
                className="qz-consigne-input"
                value={builder.aiInstructions}
                placeholder="Ex. : Insister sur les dérivées"
                onChange={(e) => patch({ aiInstructions: e.target.value })}
              />
            )}
          </div>

          {error && (
            <div className="qz-ai-error" role="alert">
              <div className="qz-ai-error-msg">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onError(null);
                  patch({ screen: 'studio', cameFromAi: false }, false);
                }}
              >
                Créer manuellement
              </button>
            </div>
          )}

          <button
            type="button"
            className="btn btn-primary qz-generate-cta"
            disabled={generating || !builder.classId}
            onClick={() => void handleGenerateAi()}
          >
            {generating ? (
              <>
                <Loader2 size={17} className="spin" /> Génération…
              </>
            ) : (
              <>
                <Sparkles size={17} /> Générer le quiz
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  /* ----------------------------------------------------------------
     SCREEN 5: Clean Student-Like Preview & Publish
     ---------------------------------------------------------------- */
  if (builder.screen === 'preview') {
    const validQuestions = builder.questions.filter((q) => q.prompt.trim().length > 0);
    return (
      <div className="qz-flow-page qz-has-sticky">
        <div className="qz-studio-topbar">
          <button
            type="button"
            className="icon-btn"
            aria-label="Retour à l’éditeur"
            onClick={() => {
              onError(null);
              patch({ screen: 'studio' }, false);
            }}
          >
            <ArrowLeft size={18} />
          </button>
          <div className="qz-topbar-title-wrap">
            <strong>{builder.title.trim() || 'Aperçu du quiz'}</strong>
            <span>
              {classNameOf(builder.classId)} · {pluralQuestions(validQuestions.length)} · {totalPoints} pts
            </span>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={saving || validQuestions.length === 0}
            onClick={() => void onSave('published')}
          >
            {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />} Publier
          </button>
        </div>

        {error && (
          <div className="form-error" role="alert" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        <div className="quiz-preview-list qz-step-panel">
          {validQuestions.map((q, idx) => (
            <article className="quiz-question-card" key={q.id}>
              <div className="quiz-question-head">
                <span className="quiz-q-num">Question {idx + 1}</span>
                <span className="quiz-q-pts">
                  {q.points} pt{q.points > 1 ? 's' : ''}
                </span>
              </div>
              <div className="quiz-q-prompt">
                <LatexText text={q.prompt} block />
              </div>
              <div className="quiz-options-grid">
                {q.options.map((opt, oi) => {
                  const isCorrect = q.correct_index === oi;
                  return (
                    <div
                      key={oi}
                      className={`quiz-option-item${isCorrect ? ' is-correct' : ''}`}
                    >
                      <span className="quiz-option-letter">{OPTION_LETTERS[oi]}</span>
                      <div className="quiz-option-text">
                        <LatexText text={opt || `Option ${OPTION_LETTERS[oi]}`} />
                      </div>
                      {isCorrect && <CheckCircle2 size={16} className="quiz-correct-icon" />}
                    </div>
                  );
                })}
              </div>
              {q.explanation.trim() && (
                <div className="quiz-explanation-box">
                  <strong>Corrigé :</strong> <LatexText text={q.explanation} />
                </div>
              )}
            </article>
          ))}
        </div>

        <div className="qz-sticky-bar is-compact">
          <button
            type="button"
            className="btn"
            onClick={() => patch({ screen: 'studio' }, false)}
          >
            <ArrowLeft size={15} /> Modifier
          </button>
          <div className="qz-sticky-actions">
            <button
              type="button"
              className="btn"
              disabled={saving || validQuestions.length === 0}
              onClick={() => void onSave('draft')}
            >
              Brouillon
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving || validQuestions.length === 0}
              onClick={() => void onSave('published')}
            >
              {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />} Publier
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ----------------------------------------------------------------
     SCREEN 4: Visual Question Studio (ZERO Raw LaTeX!)
     ---------------------------------------------------------------- */
  const showExplanation =
    Boolean(activeQuestion?.explanation.trim()) ||
    Boolean(activeQuestion && expandedExplanations[activeQuestion.id]);

  return (
    <div className={`qz-flow-page qz-has-sticky${kb.open ? ' qz-kb-is-open' : ''}`}>
      {/* Minimal Studio Top Bar */}
      <div className="qz-studio-topbar">
        <button
          type="button"
          className="icon-btn"
          aria-label="Quitter"
          onClick={onExit}
        >
          <ArrowLeft size={18} />
        </button>

        <input
          type="text"
          className="qz-inline-title"
          value={builder.title}
          placeholder="Titre du quiz"
          aria-label="Titre du quiz"
          onFocus={() => dockController.onDismiss()}
          onChange={(e) => patch({ title: e.target.value })}
        />

        <select
          className="qz-class-select"
          aria-label="Classe"
          value={builder.classId}
          onChange={(e) => patch({ classId: e.target.value })}
        >
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          className="btn qz-hide-xs"
          onClick={() => {
            onError(null);
            patch({ screen: 'preview' }, false);
          }}
        >
          <Eye size={15} /> Aperçu
        </button>

        <button
          type="button"
          className="btn btn-primary qz-publish-top"
          disabled={saving || validCount === 0}
          onClick={() => void onSave('published')}
        >
          {saving ? <Loader2 size={15} className="spin" /> : <Check size={15} />}
          <span>Publier</span>
        </button>
      </div>

      {error && (
        <div className="form-error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </div>
      )}

      {/* Mobile Compact Numbered Question Strip */}
      <div className="qz-q-strip-mobile" aria-label="Questions">
        {builder.questions.map((q, idx) => {
          const isCurrent = idx === activeQIndex;
          const ok = isQuestionComplete(q);
          return (
            <button
              key={q.id}
              type="button"
              className={`qz-q-pill${isCurrent ? ' is-active' : ''}${ok ? ' is-done' : ''}`}
              onClick={() => {
                setActiveQIndex(idx);
                setActiveField('prompt');
              }}
            >
              {idx + 1}
            </button>
          );
        })}
        <button
          type="button"
          className="qz-q-pill is-add"
          aria-label="Ajouter une question"
          onClick={addQuestion}
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Main Studio Grid (Desktop rail + Focused Question Card) */}
      <div className="qz-studio-grid">
        <aside className="qz-rail-desktop" aria-label="Questions">
          <div className="qz-rail-head">
            <span>{pluralQuestions(builder.questions.length)}</span>
            <strong>{totalPoints} pts</strong>
          </div>
          <div className="qz-rail-list">
            {builder.questions.map((q, idx) => {
              const isCurrent = idx === activeQIndex;
              const ok = isQuestionComplete(q);
              return (
                <button
                  key={q.id}
                  type="button"
                  className={`qz-rail-item${isCurrent ? ' is-active' : ''}${ok ? ' is-done' : ''}`}
                  onClick={() => {
                    setActiveQIndex(idx);
                    setActiveField('prompt');
                  }}
                >
                  <span className="qz-rail-num">{idx + 1}</span>
                  <span className="qz-rail-snippet">
                    {q.prompt.trim() ? (
                      <LatexText text={q.prompt} />
                    ) : (
                      <em className="muted">Nouvelle question</em>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
          <button type="button" className="qz-rail-add" onClick={addQuestion}>
            <Plus size={15} /> Ajouter
          </button>
        </aside>

        {activeQuestion && (
          <section className="qz-card-studio qz-step-panel">
            {/* Question Header */}
            <div className="qz-card-studio-head">
              <div className="qz-q-badge">
                Question {activeQIndex + 1}
                <span> / {builder.questions.length}</span>
              </div>

              <div className="qz-q-tools">
                <div className="qz-pts-stepper" aria-label="Points">
                  <button
                    type="button"
                    aria-label="Retirer 0,5 point"
                    onClick={() =>
                      updateQuestion(activeQIndex, (q) => ({
                        ...q,
                        points: Math.max(0.5, Math.round((q.points - 0.5) * 2) / 2),
                      }))
                    }
                  >
                    <Minus size={14} />
                  </button>
                  <span className="tabular-nums">{activeQuestion.points} pt{activeQuestion.points > 1 ? 's' : ''}</span>
                  <button
                    type="button"
                    aria-label="Ajouter 0,5 point"
                    onClick={() =>
                      updateQuestion(activeQIndex, (q) => ({
                        ...q,
                        points: Math.min(20, Math.round((q.points + 0.5) * 2) / 2),
                      }))
                    }
                  >
                    <Plus size={14} />
                  </button>
                </div>

                <button
                  type="button"
                  className="icon-btn"
                  title="Dupliquer"
                  aria-label="Dupliquer la question"
                  onClick={() => duplicateQuestion(activeQIndex)}
                >
                  <Copy size={15} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Supprimer"
                  aria-label="Supprimer la question"
                  disabled={builder.questions.length <= 1}
                  onClick={() => removeQuestion(activeQIndex)}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>

            {/* Prompt — ZERO Raw LaTeX */}
            <div className="qz-field-group">
              <RichMathInput
                multiline
                ariaLabel="Énoncé de la question"
                placeholder="Écrivez la question…"
                value={activeQuestion.prompt}
                isActive={kb.open && activeField === 'prompt'}
                activeMathIndex={kb.open && activeField === 'prompt' ? kb.mathIndex : null}
                showCaret={kb.open && kb.mode === 'text' && activeField === 'prompt'}
                suppressNativeKeyboard={suppressNativeKeyboard}
                onActivateText={() => openTextKeyboard('prompt')}
                onEditMathChip={(mathIndex, latex, display) =>
                  openMathKeyboard('prompt', {
                    mathIndex,
                    initialLatex: latex,
                    initialDisplay: display,
                    tab: 'numbers',
                  })
                }
                onChange={(next) =>
                  updateQuestion(activeQIndex, (q) => ({ ...q, prompt: next }))
                }
              />
            </div>

            {/* Options A–D */}
            <div className="qz-options-studio">
              {activeQuestion.options.map((opt, oi) => {
                const isCorrect = activeQuestion.correct_index === oi;
                const fieldKey = `opt-${oi}` as ActiveFieldTarget;
                const isFieldActive = kb.open && activeField === fieldKey;
                return (
                  <div
                    key={oi}
                    className={`qz-option-studio-row${isCorrect ? ' is-correct' : ''}`}
                  >
                    <button
                      type="button"
                      className={`qz-option-toggle${isCorrect ? ' is-correct' : ''}`}
                      title="Bonne réponse"
                      aria-label={`Marquer ${OPTION_LETTERS[oi]} comme bonne réponse`}
                      aria-pressed={isCorrect}
                      onClick={() =>
                        updateQuestion(activeQIndex, (q) => ({ ...q, correct_index: oi }))
                      }
                    >
                      {isCorrect ? <Check size={16} /> : OPTION_LETTERS[oi]}
                    </button>
                    <RichMathInput
                      compact
                      ariaLabel={`Choix ${OPTION_LETTERS[oi]}`}
                      placeholder={`Choix ${OPTION_LETTERS[oi]}`}
                      value={opt}
                      isActive={isFieldActive}
                      activeMathIndex={isFieldActive ? kb.mathIndex : null}
                      showCaret={isFieldActive && kb.mode === 'text'}
                      suppressNativeKeyboard={suppressNativeKeyboard}
                      onActivateText={() => openTextKeyboard(fieldKey)}
                      onEditMathChip={(mathIndex, latex, display) =>
                        openMathKeyboard(fieldKey, {
                          mathIndex,
                          initialLatex: latex,
                          initialDisplay: display,
                          tab: 'numbers',
                        })
                      }
                      onChange={(next) =>
                        updateQuestion(activeQIndex, (q) => {
                          const opts = [...q.options] as [string, string, string, string];
                          opts[oi] = next;
                          return { ...q, options: opts };
                        })
                      }
                    />
                  </div>
                );
              })}
            </div>

            {/* Optional Collapsed Explanation */}
            <div className="qz-explanation-toggle-wrap">
              {!showExplanation ? (
                <button
                  type="button"
                  className="qz-inline-toggle"
                  onClick={() => {
                    setExpandedExplanations((cur) => ({ ...cur, [activeQuestion.id]: true }));
                    openTextKeyboard('explanation');
                  }}
                >
                  <Plus size={14} /> Explication
                </button>
              ) : (
                <div className="qz-field-group">
                  <div className="qz-field-mini-head">
                    <span>Explication</span>
                    {!activeQuestion.explanation.trim() && (
                      <button
                        type="button"
                        className="qz-hide-expl"
                        onClick={() =>
                          setExpandedExplanations((cur) => ({
                            ...cur,
                            [activeQuestion.id]: false,
                          }))
                        }
                      >
                        Masquer
                      </button>
                    )}
                  </div>
                  <RichMathInput
                    multiline
                    ariaLabel="Explication du corrigé"
                    placeholder="Explication affichée après correction…"
                    value={activeQuestion.explanation}
                    isActive={kb.open && activeField === 'explanation'}
                    activeMathIndex={kb.open && activeField === 'explanation' ? kb.mathIndex : null}
                    showCaret={kb.open && kb.mode === 'text' && activeField === 'explanation'}
                    suppressNativeKeyboard={suppressNativeKeyboard}
                    onActivateText={() => openTextKeyboard('explanation')}
                    onEditMathChip={(mathIndex, latex, display) =>
                      openMathKeyboard('explanation', {
                        mathIndex,
                        initialLatex: latex,
                        initialDisplay: display,
                        tab: 'numbers',
                      })
                    }
                    onChange={(next) =>
                      updateQuestion(activeQIndex, (q) => ({ ...q, explanation: next }))
                    }
                  />
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Compact Sticky Bottom Bar (hidden when docked keyboard occupies bottom slot) */}
      {!kb.open && (
        <div className="qz-sticky-bar is-compact">
          <button
            type="button"
            className="btn"
            disabled={activeQIndex === 0}
            onClick={() => {
              setActiveQIndex((i) => Math.max(0, i - 1));
              setActiveField('prompt');
            }}
          >
            <ArrowLeft size={15} />
            <span className="qz-sticky-label">Précédent</span>
          </button>

          <div className="qz-sticky-actions">
            {activeQIndex < builder.questions.length - 1 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setActiveQIndex((i) => Math.min(builder.questions.length - 1, i + 1));
                  setActiveField('prompt');
                }}
              >
                Suivante <ArrowRight size={15} />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={validCount === 0}
                onClick={() => {
                  onError(null);
                  patch({ screen: 'preview' }, false);
                }}
              >
                <Eye size={15} /> Aperçu
              </button>
            )}
          </div>
        </div>
      )}

      {/* Docked Native-Replacement Keyboard (no backdrop, replaces mobile OS keyboard!) */}
      <MathKeyboardDock dock={dockController} />
    </div>
  );
}
