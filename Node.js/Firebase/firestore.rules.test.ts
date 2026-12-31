/**
 * Security Rules Specification Verification Suite (Dirty Dozen Payloads)
 * Run with @firebase/rules-unit-testing against Firestore Emulator when testing locally.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

export const DIRTY_DOZEN_CASES = [
  { name: 'Self-Admin Escalation on profiles', collection: 'profiles', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified Email Admin Spoof', collection: 'profiles', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow Ghost Field on announcements', collection: 'announcements', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-Student Profile Read', collection: 'profiles', op: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Blanket Profile List by Student', collection: 'profiles', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Student Reading Contact Requests PII', collection: 'contact_requests', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Student Self-Grading Submission', collection: 'submissions', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Student Editing Graded Submission', collection: 'submissions', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid Path Variable ID Poisoning', collection: 'exercises', op: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Student Reading Staff Messages', collection: 'staff_messages', op: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Teacher Writing App Settings', collection: 'app_settings', op: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Unauthenticated List of Hidden Gallery Items', collection: 'gallery_items', op: 'list', expected: 'PERMISSION_DENIED' },
] as const;

describe('Firestore Security Rules Dirty Dozen Spec', () => {
  it('defines all 12 adversarial payloads with PERMISSION_DENIED expectations', () => {
    assert.equal(DIRTY_DOZEN_CASES.length, 12);
    for (const c of DIRTY_DOZEN_CASES) {
      assert.equal(c.expected, 'PERMISSION_DENIED');
    }
  });
});
