import type { CourseItem, CourseProgram, PracticeExercise, ProgramItem } from '@/types';

export function normalizeChapterText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips a redundant leading "Chapitre 1 — " / "01. " prefix so UI can display
 * a consistent "Chapitre N" label next to the clean topic name.
 */
export function cleanChapterTopic(rawTitle: string): string {
  const trimmed = rawTitle.trim().replace(/\s+/g, ' ');
  const stripped = trimmed
    .replace(/^(?:chapitre|chap\.?)\s*\d+\s*[:—–.-]\s*/i, '')
    .replace(/^\d{1,2}\s*[.)—–:-]\s*/, '')
    .trim();
  return stripped || trimmed;
}

/**
 * Formats the official exercise series title for a given chapter.
 */
export function exerciseSeriesTitleForChapter(rawChapterTitle: string): string {
  const topic = cleanChapterTopic(rawChapterTitle);
  return `Série d’exercices sur ${topic}`;
}

export function formatChapterLabel(indexZeroBased: number): string {
  return `Chapitre ${indexZeroBased + 1}`;
}

export function resourceMatchesChapter(
  resource: Pick<CourseItem | PracticeExercise, 'class_id' | 'subject' | 'title'>,
  classId: string,
  subject: string,
  chapter: ProgramItem,
  kind: 'course' | 'practice',
): boolean {
  if (resource.class_id !== classId) return false;
  if (resource.subject && subject) {
    if (normalizeChapterText(resource.subject) !== normalizeChapterText(subject)) {
      return false;
    }
  } else if (subject && !resource.subject) {
    return false;
  }

  const resNorm = normalizeChapterText(resource.title);
  const fullNorm = normalizeChapterText(chapter.title);
  const topicNorm = normalizeChapterText(cleanChapterTopic(chapter.title));
  const seriesNorm = normalizeChapterText(exerciseSeriesTitleForChapter(chapter.title));

  if (!resNorm) return false;
  if (kind === 'practice' && (resNorm === seriesNorm || resNorm.includes(seriesNorm))) {
    return true;
  }
  if (resNorm === fullNorm) return true;
  if (topicNorm.length >= 3 && (resNorm === topicNorm || resNorm.includes(topicNorm))) {
    return true;
  }
  return false;
}

export type ChapterMatchGroup<T extends CourseItem | PracticeExercise> = {
  chapter: ProgramItem;
  index: number;
  chapterLabel: string;
  cleanTopic: string;
  seriesTitle: string;
  resources: T[];
};

export function groupResourcesByProgram<T extends CourseItem | PracticeExercise>(params: {
  classId: string;
  subject: string;
  items: ProgramItem[];
  resources: T[];
  kind: 'course' | 'practice';
}): {
  groups: ChapterMatchGroup<T>[];
  unmatched: T[];
} {
  const { classId, subject, items, resources, kind } = params;
  const scoped = resources.filter(
    (r) =>
      r.class_id === classId &&
      Boolean(r.subject) &&
      normalizeChapterText(r.subject ?? '') === normalizeChapterText(subject),
  );
  const usedIds = new Set<string>();

  const groups: ChapterMatchGroup<T>[] = items.map((chapter, index) => {
    const matched = scoped.filter((res) =>
      resourceMatchesChapter(res, classId, subject, chapter, kind),
    );
    for (const res of matched) usedIds.add(res.id);
    return {
      chapter,
      index,
      chapterLabel: formatChapterLabel(index),
      cleanTopic: cleanChapterTopic(chapter.title),
      seriesTitle: exerciseSeriesTitleForChapter(chapter.title),
      resources: matched,
    };
  });

  const unmatched = scoped.filter((r) => !usedIds.has(r.id));
  return { groups, unmatched };
}

export function subjectsForClassView(params: {
  classId: string;
  affiliatedSubjects: string[];
  programs: CourseProgram[];
  resources: Array<Pick<CourseItem | PracticeExercise, 'class_id' | 'subject'>>;
  defaultSubject?: string | null;
}): string[] {
  const { classId, affiliatedSubjects, programs, resources, defaultSubject } = params;
  const map = new Map<string, string>();
  const add = (raw?: string | null) => {
    const clean = (raw ?? '').trim().replace(/\s+/g, ' ');
    if (!clean) return;
    const key = normalizeChapterText(clean);
    if (!map.has(key)) map.set(key, clean);
  };
  for (const s of affiliatedSubjects) add(s);
  for (const p of programs) {
    if (p.class_id === classId) add(p.subject);
  }
  for (const r of resources) {
    if (r.class_id === classId) add(r.subject);
  }
  if (defaultSubject) add(defaultSubject);
  return [...map.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}
