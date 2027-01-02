import { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { ArrowLeft, ArrowRight, CheckCircle2, Trophy, XCircle } from 'lucide-react';
import { LatexText } from '@/components/LatexText';
import { EmptyState, FilterTabs, KpiStrip, MetaLine, PageHeader } from '@/components/ui';
import { db, timestampToIso } from '@/lib/firebase';
import { gradeQuizAttempt } from '@/lib/quizGrading';
import { IconQuiz } from '@/icons';
import {
  formatDate,
  type Profile,
  type Quiz,
  type QuizAnswerKeyItem,
  type QuizAttempt,
} from '@/types';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizStudentPanel({ profile }: { profile: Profile }) {
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attemptsByQuiz, setAttemptsByQuiz] = useState<Record<string, QuizAttempt>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'todo' | 'done'>('all');

  const [activeQuiz, setActiveQuiz] = useState<Quiz | null>(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [viewResult, setViewResult] = useState<QuizAttempt | null>(null);

  useEffect(() => {
    if (!profile.class_id) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    let quizReady = false;
    let attemptReady = false;
    const markReady = (): void => {
      if (!cancelled && quizReady && attemptReady) {
        setLoading(false);
      }
    };

    const unsubQuizzes = onSnapshot(
      query(collection(db, 'quizzes'), where('class_id', '==', profile.class_id), limit(100)),
      (quizSnap) => {
        if (cancelled) return;
        const published = quizSnap.docs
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
          .filter((q) => q.status === 'published')
          .sort((a, b) => b.created_at.localeCompare(a.created_at));
        setQuizzes(published);
        quizReady = true;
        markReady();
      },
      (err) => {
        if (cancelled) return;
        console.error('Firestore Error: student quizzes listener', err);
        quizReady = true;
        markReady();
      },
    );

    const unsubAttempts = onSnapshot(
      query(collection(db, 'quiz_attempts'), where('student_id', '==', profile.id), limit(100)),
      (attemptSnap) => {
        if (cancelled) return;
        const attMap: Record<string, QuizAttempt> = {};
        for (const d of attemptSnap.docs) {
          const data = d.data();
          const item: QuizAttempt = {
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
          attMap[item.quiz_id] = item;
        }
        setAttemptsByQuiz(attMap);
        attemptReady = true;
        markReady();
      },
      (err) => {
        if (cancelled) return;
        console.error('Firestore Error: student quiz_attempts listener', err);
        attemptReady = true;
        markReady();
      },
    );

    return () => {
      cancelled = true;
      unsubQuizzes();
      unsubAttempts();
    };
  }, [profile.class_id, profile.id]);

  const startQuiz = (quiz: Quiz): void => {
    setError(null);
    const existing = attemptsByQuiz[quiz.id];
    setActiveQuiz(quiz);
    setCurrentIdx(0);
    if (existing) {
      setViewResult(existing);
    } else {
      setViewResult(null);
      setAnswers({});
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitQuiz = async (): Promise<void> => {
    if (!activeQuiz) return;
    const firstUnanswered = activeQuiz.questions.findIndex((q) => typeof answers[q.id] !== 'number');
    if (firstUnanswered >= 0) {
      setCurrentIdx(firstUnanswered);
      setError(`Répondez à la question ${firstUnanswered + 1} avant de voir votre résultat.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      // Answer key is fetched ONLY after the student finishes all questions.
      const keySnap = await getDoc(doc(db, 'quiz_answer_keys', activeQuiz.id));
      if (!keySnap.exists()) {
        setError('Le corrigé de ce quiz n’est pas disponible pour le moment.');
        setSubmitting(false);
        return;
      }
      const keyAnswers = Array.isArray(keySnap.data().answers)
        ? (keySnap.data().answers as QuizAnswerKeyItem[])
        : [];
      const graded = gradeQuizAttempt(activeQuiz.questions, keyAnswers, answers);

      const attemptId = `${activeQuiz.id}_${profile.id}`.replace(/[^a-zA-Z0-9_-]/g, '_');
      await setDoc(doc(db, 'quiz_attempts', attemptId), {
        quiz_id: activeQuiz.id,
        class_id: activeQuiz.class_id,
        student_id: profile.id,
        student_name: profile.full_name,
        score: graded.score,
        total_points: graded.totalPoints,
        grade_on_20: graded.gradeOn20,
        correct_count: graded.correctCount,
        question_count: graded.questionCount,
        details: graded.details,
        created_at: serverTimestamp(),
      });

      const savedAttempt: QuizAttempt = {
        id: attemptId,
        quiz_id: activeQuiz.id,
        class_id: activeQuiz.class_id,
        student_id: profile.id,
        student_name: profile.full_name,
        score: graded.score,
        total_points: graded.totalPoints,
        grade_on_20: graded.gradeOn20,
        correct_count: graded.correctCount,
        question_count: graded.questionCount,
        details: graded.details,
        created_at: new Date().toISOString(),
      };
      setAttemptsByQuiz((cur) => ({ ...cur, [activeQuiz.id]: savedAttempt }));
      setViewResult(savedAttempt);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError('Impossible d’enregistrer vos réponses. Réessayez.');
    } finally {
      setSubmitting(false);
    }
  };

  const doneCount = useMemo(
    () => quizzes.filter((q) => Boolean(attemptsByQuiz[q.id])).length,
    [quizzes, attemptsByQuiz],
  );
  const todoCount = quizzes.length - doneCount;

  const filteredQuizzes = useMemo(() => {
    if (filter === 'done') return quizzes.filter((q) => Boolean(attemptsByQuiz[q.id]));
    if (filter === 'todo') return quizzes.filter((q) => !attemptsByQuiz[q.id]);
    return quizzes;
  }, [quizzes, attemptsByQuiz, filter]);

  /* --------------------------------------------------------------
     Student Result & Full Correction View
     -------------------------------------------------------------- */
  if (activeQuiz && viewResult) {
    const detailById = new Map(viewResult.details.map((d) => [d.question_id, d]));
    const errorCount = viewResult.question_count - viewResult.correct_count;

    return (
      <div className="qz-narrow qz-step-panel">
        <button
          type="button"
          className="class-back-link"
          onClick={() => {
            setActiveQuiz(null);
            setViewResult(null);
          }}
        >
          <ArrowLeft size={14} /> Tous les quiz
        </button>

        <div className="quiz-result-hero">
          <div className="quiz-result-icon">
            <Trophy size={26} />
          </div>
          <div>
            <h2>{activeQuiz.title}</h2>
            <p>
              Votre note et la correction détaillée de chaque question sont disponibles ci-dessous.
            </p>
          </div>
          <div className="quiz-result-grade">
            <strong>{viewResult.grade_on_20.toFixed(1)}</strong>
            <span>/ 20</span>
          </div>
        </div>

        <KpiStrip
          items={[
            { label: 'Score', value: `${viewResult.score} / ${viewResult.total_points}` },
            { label: 'Bonnes réponses', value: viewResult.correct_count },
            { label: 'Erreurs', value: errorCount },
          ]}
        />

        <div className="quiz-preview-list">
          {activeQuiz.questions.map((q, idx) => {
            const det = detailById.get(q.id);
            const isCorrect = det?.is_correct ?? false;
            return (
              <article className="quiz-question-card" key={q.id}>
                <div className="quiz-question-head">
                  <span className="quiz-q-num">Question {idx + 1}</span>
                  <span className={`qz-status ${isCorrect ? 'is-published' : 'is-danger'}`}>
                    <span className="qz-status-dot" aria-hidden="true" />
                    {isCorrect
                      ? `Correct (+${det?.points_earned ?? 0} pt)`
                      : `Erreur (0/${det?.max_points ?? q.points} pt)`}
                  </span>
                </div>
                <div className="quiz-q-prompt">
                  <LatexText text={q.prompt} block />
                </div>
                <div className="quiz-options-grid">
                  {q.options.map((opt, oi) => {
                    const isPicked = det?.selected_index === oi;
                    const isRight = det?.correct_index === oi;
                    const cls = isRight ? 'is-correct' : isPicked && !isRight ? 'is-wrong' : '';
                    return (
                      <div key={oi} className={`quiz-option-item ${cls}`.trim()}>
                        <span className="quiz-option-letter">{OPTION_LETTERS[oi]}</span>
                        <div className="quiz-option-text">
                          <LatexText text={opt} />
                        </div>
                        {isRight && <CheckCircle2 size={16} className="quiz-correct-icon" />}
                        {isPicked && !isRight && <XCircle size={16} className="quiz-wrong-icon" />}
                      </div>
                    );
                  })}
                </div>
                {det?.explanation && (
                  <div className="quiz-explanation-box">
                    <strong>Explication :</strong> <LatexText text={det.explanation} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------------
     Student Step-by-Step Full-Page Quiz Runner
     -------------------------------------------------------------- */
  if (activeQuiz) {
    const totalCount = activeQuiz.questions.length;
    const safeIdx = Math.min(currentIdx, Math.max(0, totalCount - 1));
    const currentQ = activeQuiz.questions[safeIdx];
    const answeredCount = activeQuiz.questions.filter((q) => typeof answers[q.id] === 'number').length;
    const allAnswered = answeredCount === totalCount;
    const isLast = safeIdx >= totalCount - 1;

    return (
      <div className="qz-wizard">
        <header className="qz-wizard-head">
          <div className="qz-narrow">
            <button type="button" className="class-back-link" onClick={() => setActiveQuiz(null)}>
              <ArrowLeft size={14} /> Quitter le quiz
            </button>
            <div className="qz-wizard-head-row">
              <div>
                <h1 className="qz-wizard-title">{activeQuiz.title}</h1>
                <p className="qz-wizard-sub">
                  {answeredCount} sur {totalCount} répondue{answeredCount > 1 ? 's' : ''} · Résultat
                  affiché uniquement après validation complète.
                </p>
              </div>
              <span className="muted tabular-nums" style={{ fontSize: 13 }}>
                Question {safeIdx + 1} / {totalCount}
              </span>
            </div>
          </div>
        </header>

        <div className="qz-wizard-body">
          <div className="qz-narrow">
            <div className="quiz-progress-track" aria-hidden="true">
              <div
                className="quiz-progress-fill"
                style={{ width: `${Math.round((answeredCount / Math.max(1, totalCount)) * 100)}%` }}
              />
            </div>

            {currentQ && (
              <article key={currentQ.id} className="qz-runner-card qz-step-panel">
                <div className="quiz-question-head">
                  <span className="quiz-q-num">
                    Question {safeIdx + 1} sur {totalCount}
                  </span>
                  <span className="quiz-q-pts">
                    {currentQ.points} pt{currentQ.points > 1 ? 's' : ''}
                  </span>
                </div>

                {activeQuiz.description && safeIdx === 0 && (
                  <p className="muted" style={{ fontSize: 13.5, lineHeight: 1.5 }}>
                    <LatexText text={activeQuiz.description} />
                  </p>
                )}

                <div className="qz-runner-prompt">
                  <LatexText text={currentQ.prompt} block />
                </div>

                <div className="quiz-options-grid is-single-col">
                  {currentQ.options.map((opt, oi) => {
                    const picked = answers[currentQ.id] === oi;
                    return (
                      <button
                        type="button"
                        key={oi}
                        className={`quiz-option-btn${picked ? ' is-selected' : ''}`}
                        onClick={() => {
                          setAnswers((cur) => ({ ...cur, [currentQ.id]: oi }));
                          setError(null);
                        }}
                      >
                        <span className="quiz-option-letter">{OPTION_LETTERS[oi]}</span>
                        <div className="quiz-option-text">
                          <LatexText text={opt} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </article>
            )}

            {error && (
              <div className="form-error" role="alert" style={{ marginTop: 14 }}>
                {error}
              </div>
            )}
          </div>
        </div>

        <footer className="qz-sticky-bar qz-narrow">
          <button
            type="button"
            className="btn"
            disabled={safeIdx === 0 || submitting}
            onClick={() => {
              setError(null);
              setCurrentIdx(Math.max(0, safeIdx - 1));
            }}
          >
            <ArrowLeft size={15} /> Précédente
          </button>

          <div className="qz-sticky-actions">
            {!isLast ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  if (!currentQ || typeof answers[currentQ.id] !== 'number') {
                    setError('Répondez à cette question avant de passer à la suivante.');
                    return;
                  }
                  setError(null);
                  setCurrentIdx(Math.min(totalCount - 1, safeIdx + 1));
                }}
              >
                Suivante <ArrowRight size={15} />
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                disabled={submitting || !allAnswered}
                onClick={() => void submitQuiz()}
              >
                {submitting
                  ? 'Correction en cours…'
                  : allAnswered
                    ? 'Terminer et voir ma note'
                    : 'Choisissez une réponse'}
              </button>
            )}
          </div>
        </footer>
      </div>
    );
  }

  /* --------------------------------------------------------------
     Student Quiz Hub (List)
     -------------------------------------------------------------- */
  return (
    <div className="qz-step-panel">
      <PageHeader
        title="Quiz"
        subtitle="Avancez question par question pour découvrir votre note et la correction complète."
      />

      {!loading && quizzes.length > 0 && (
        <div className="qz-toolbar">
          <FilterTabs
            label="Filtrer les quiz"
            value={filter}
            onChange={setFilter}
            options={[
              { id: 'all', label: 'Tous', count: quizzes.length },
              { id: 'todo', label: 'À faire', count: todoCount },
              { id: 'done', label: 'Terminés', count: doneCount },
            ]}
          />
        </div>
      )}

      {loading ? (
        <div className="panel" style={{ padding: 28, color: 'var(--muted)' }}>
          Chargement des quiz…
        </div>
      ) : quizzes.length === 0 ? (
        <EmptyState
          icon={<IconQuiz size={24} />}
          title="Aucun quiz disponible"
          hint="Les quiz publiés par vos professeurs apparaîtront ici."
        />
      ) : filteredQuizzes.length === 0 ? (
        <EmptyState
          icon={<IconQuiz size={24} />}
          title="Aucun quiz dans cette catégorie"
          hint="Changez de filtre pour voir tous vos quiz."
        />
      ) : (
        <div className="qz-grid">
          {filteredQuizzes.map((q) => {
            const attempt = attemptsByQuiz[q.id];
            const tone = attempt
              ? attempt.grade_on_20 >= 14
                ? 'is-published'
                : attempt.grade_on_20 >= 10
                  ? 'is-info'
                  : 'is-danger'
              : 'is-draft';
            return (
              <article className="qz-card" key={q.id}>
                <div className="qz-card-top">
                  <span className={`qz-status ${tone} tabular-nums`}>
                    <span className="qz-status-dot" aria-hidden="true" />
                    {attempt ? `Terminé · ${attempt.grade_on_20.toFixed(1)}/20` : 'À faire'}
                  </span>
                  <span className="muted" style={{ fontSize: 12 }}>
                    {formatDate(q.created_at)}
                  </span>
                </div>

                <button type="button" className="qz-card-title" onClick={() => startQuiz(q)}>
                  {q.title}
                </button>

                {q.description && (
                  <p className="qz-card-desc">
                    <LatexText text={q.description} />
                  </p>
                )}

                <MetaLine
                  items={[
                    q.subject,
                    `${q.questions.length} question${q.questions.length > 1 ? 's' : ''}`,
                    `${q.total_points} pts`,
                  ]}
                />

                <div className="qz-card-footer">
                  <span />
                  <button className="btn btn-primary btn-small" type="button" onClick={() => startQuiz(q)}>
                    {attempt ? 'Voir ma correction' : 'Commencer'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
