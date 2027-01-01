import type { QuizAnswerKeyItem, QuizAttemptDetail, QuizQuestion } from '@/types';

export type GradedQuizResult = {
  score: number;
  totalPoints: number;
  gradeOn20: number;
  correctCount: number;
  questionCount: number;
  details: QuizAttemptDetail[];
};

export function gradeQuizAttempt(
  questions: QuizQuestion[],
  answerKey: QuizAnswerKeyItem[],
  selections: Record<string, number>,
): GradedQuizResult {
  const keyById = new Map(answerKey.map((item) => [item.question_id, item]));
  let score = 0;
  let totalPoints = 0;
  let correctCount = 0;

  const details: QuizAttemptDetail[] = questions.map((q) => {
    const key = keyById.get(q.id);
    const maxPoints = Number(key?.points ?? q.points ?? 1) || 1;
    const correctIndex = key ? Number(key.correct_index) : 0;
    const selectedIndex = typeof selections[q.id] === 'number' ? selections[q.id] : -1;
    const isCorrect = selectedIndex === correctIndex;
    const earned = isCorrect ? maxPoints : 0;
    score += earned;
    totalPoints += maxPoints;
    if (isCorrect) correctCount += 1;

    return {
      question_id: q.id,
      selected_index: selectedIndex,
      correct_index: correctIndex,
      is_correct: isCorrect,
      explanation: key?.explanation ?? '',
      points_earned: earned,
      max_points: maxPoints,
    };
  });

  const safeTotal = totalPoints > 0 ? totalPoints : 1;
  const gradeOn20 = Math.round((score / safeTotal) * 20 * 100) / 100;

  return {
    score: Math.round(score * 100) / 100,
    totalPoints: Math.round(totalPoints * 100) / 100,
    gradeOn20: Math.max(0, Math.min(20, gradeOn20)),
    correctCount,
    questionCount: questions.length,
    details,
  };
}
