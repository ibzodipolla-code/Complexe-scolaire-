import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cleanChapterTopic,
  exerciseSeriesTitleForChapter,
  formatChapterLabel,
  groupResourcesByProgram,
  subjectsForClassView,
} from './chapters.ts';
import type { CourseItem, CourseProgram, ProgramItem } from '../types.ts';

describe('chapters helpers', () => {
  it('strips redundant chapter prefixes and keeps clean topic', () => {
    assert.equal(cleanChapterTopic('Chapitre 1 — Limites et continuité'), 'Limites et continuité');
    assert.equal(cleanChapterTopic('Chap. 2: Dérivation'), 'Dérivation');
    assert.equal(cleanChapterTopic('03. Suites numériques'), 'Suites numériques');
    assert.equal(cleanChapterTopic('Fonctions exponentielles'), 'Fonctions exponentielles');
  });

  it('builds official exercise series titles from chapters', () => {
    assert.equal(
      exerciseSeriesTitleForChapter('Chapitre 1 — Limites et continuité'),
      'Série d’exercices sur Limites et continuité',
    );
    assert.equal(
      exerciseSeriesTitleForChapter('Nombres complexes'),
      'Série d’exercices sur Nombres complexes',
    );
  });

  it('formats chapter labels sequentially', () => {
    assert.equal(formatChapterLabel(0), 'Chapitre 1');
    assert.equal(formatChapterLabel(4), 'Chapitre 5');
  });

  it('groups courses and practice series under matching chapters', () => {
    const items: ProgramItem[] = [
      { id: 'c1', title: 'Chapitre 1 — Limites et continuité', done: true },
      { id: 'c2', title: 'Fonctions logarithmes', done: false },
    ];
    const resources: CourseItem[] = [
      {
        id: 'r1',
        class_id: 'cls-1',
        teacher_id: 't1',
        subject: 'Mathématiques',
        title: 'Série d’exercices sur Limites et continuité',
        description: null,
        attachment_url: 'media:abc',
        attachment_name: 'serie1.pdf',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'r2',
        class_id: 'cls-1',
        teacher_id: 't1',
        subject: 'Mathématiques',
        title: 'Devoir bonus hors programme',
        description: null,
        attachment_url: 'media:xyz',
        attachment_name: 'bonus.pdf',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      {
        id: 'r3',
        class_id: 'cls-other',
        teacher_id: 't1',
        subject: 'Mathématiques',
        title: 'Série d’exercices sur Fonctions logarithmes',
        description: null,
        attachment_url: 'media:zzz',
        attachment_name: 'log.pdf',
        created_at: '2026-01-01T00:00:00.000Z',
      },
    ];

    const grouped = groupResourcesByProgram({
      classId: 'cls-1',
      subject: 'Mathématiques',
      items,
      resources,
      kind: 'practice',
    });

    assert.equal(grouped.groups.length, 2);
    assert.equal(grouped.groups[0].resources.length, 1);
    assert.equal(grouped.groups[0].resources[0].id, 'r1');
    assert.equal(grouped.groups[1].resources.length, 0);
    assert.equal(grouped.unmatched.length, 1);
    assert.equal(grouped.unmatched[0].id, 'r2');
  });

  it('deduplicates subjects across affiliated list, programs, and resources', () => {
    const programs: CourseProgram[] = [
      {
        id: 'cls-1__physique',
        class_id: 'cls-1',
        subject: 'Physique-Chimie',
        items: [],
        updated_by: 't1',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ];
    const result = subjectsForClassView({
      classId: 'cls-1',
      affiliatedSubjects: ['Mathématiques', 'Physique-Chimie'],
      programs,
      resources: [{ class_id: 'cls-1', subject: 'SVT' }],
      defaultSubject: 'mathematiques',
    });
    assert.deepEqual(result, ['Mathématiques', 'Physique-Chimie', 'SVT']);
  });
});
