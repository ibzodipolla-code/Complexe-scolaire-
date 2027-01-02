import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { getMobileDockLabel, selectMobileDockEntries, selectMobileOverflowEntries } from './mobileNav.ts';

describe('Mobile Thumb-Zone Dock Selection', () => {
  it('picks 4 priority routes for Admin preserving sidebar order', () => {
    const adminNav = [
      { id: 'overview', label: 'Vue générale' },
      { id: 'messenger', label: 'Messagerie' },
      { id: 'mailbox', label: 'Boîte mail' },
      { id: 'accounts', label: 'Comptes' },
      { id: 'classes', label: 'Classes' },
      { id: 'requests', label: 'Demandes' },
      { id: 'announcements', label: 'Annonces' },
    ];
    const picked = selectMobileDockEntries(adminNav, 4);
    assert.deepEqual(
      picked.map((p) => p.id),
      ['overview', 'messenger', 'accounts', 'classes'],
    );
    assert.deepEqual(
      picked.map((p) => getMobileDockLabel(p)),
      ['Accueil', 'Messages', 'Comptes', 'Classes'],
    );
    const overflow = selectMobileOverflowEntries(adminNav, 4);
    assert.deepEqual(
      overflow.map((p) => p.id),
      ['mailbox', 'requests'],
    );
  });

  it('picks 4 priority routes for Teacher including Quiz & Rendus', () => {
    const teacherNav = [
      { id: 'overview', label: 'Vue générale' },
      { id: 'messenger', label: 'Messagerie' },
      { id: 'mailbox', label: 'Boîte mail' },
      { id: 'courses', label: 'Cours' },
      { id: 'practice', label: 'Exercices' },
      { id: 'exercises', label: 'Exercices à rendre' },
      { id: 'quizzes', label: 'Quiz' },
      { id: 'submissions', label: 'Rendus' },
    ];
    const picked = selectMobileDockEntries(teacherNav, 4);
    assert.deepEqual(
      picked.map((p) => p.id),
      ['overview', 'messenger', 'courses', 'quizzes'],
    );
    const overflow = selectMobileOverflowEntries(teacherNav, 4);
    assert.deepEqual(
      overflow.map((p) => p.id),
      ['mailbox', 'practice', 'exercises', 'submissions'],
    );
  });

  it('picks 4 priority routes for Student including Quiz, Cours & Devoirs', () => {
    const studentNav = [
      { id: 'overview', label: 'Vue d’ensemble' },
      { id: 'mailbox', label: 'Boîte mail' },
      { id: 'courses', label: 'Cours' },
      { id: 'practice', label: 'Exercices' },
      { id: 'quizzes', label: 'Quiz' },
      { id: 'exercises', label: 'Exercices à rendre' },
      { id: 'submissions', label: 'Mes rendus' },
      { id: 'announcements', label: 'Annonces' },
    ];
    const picked = selectMobileDockEntries(studentNav, 4);
    assert.deepEqual(
      picked.map((p) => p.id),
      ['overview', 'courses', 'quizzes', 'exercises'],
    );
    assert.deepEqual(
      picked.map((p) => getMobileDockLabel(p)),
      ['Accueil', 'Cours', 'Quiz', 'Devoirs'],
    );
    const overflow = selectMobileOverflowEntries(studentNav, 4);
    assert.deepEqual(
      overflow.map((p) => p.id),
      ['mailbox', 'practice', 'submissions'],
    );
  });
});
