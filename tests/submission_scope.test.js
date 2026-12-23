const test = require('node:test');
const assert = require('node:assert/strict');
const scope = require('../submission_scope.js');

test('returns empty list when no user is signed in', () => {
  const subs = [
    { id: 'sub-1', candidateName: 'Alice', candidateEmail: 'alice@example.com', difficulty: 'Equations – Set 1' }
  ];
  assert.deepEqual(scope.filterUserSubmissions(subs, null), []);
  assert.equal(scope.countUserSubmissions(subs, undefined), 0);
});

test('strictly isolates records by candidateEmail even when names match', () => {
  const subs = [
    { id: 'sub-1', candidateName: 'Kishore', candidateEmail: 'kishore.a@example.com', difficulty: 'Equations – Set 1' },
    { id: 'sub-2', candidateName: 'Kishore', candidateEmail: 'kishore.b@example.com', difficulty: 'Figures – Hard' },
    { id: 'sub-3', candidateName: 'Kishore', difficulty: 'Latin – Easy' }
  ];
  const userA = { name: 'Kishore', email: 'KISHORE.A@example.com' };
  const result = scope.filterUserSubmissions(subs, userA, { deletedIds: [] });
  assert.deepEqual(result.map((s) => s.id), ['sub-1', 'sub-3']);
});

test('matches legacy records without email by normalized candidateName', () => {
  const subs = [
    { id: 'sub-leg-1', candidateName: '  Kaviyan   A ', difficulty: 'Official Exam' },
    { id: 'sub-leg-2', candidateName: 'Sankara', difficulty: 'Equations – Set 2' }
  ];
  const user = { name: 'kaviyan a', email: 'kaviyan@example.com' };
  const result = scope.filterUserSubmissions(subs, user, { deletedIds: [] });
  assert.deepEqual(result.map((s) => s.id), ['sub-leg-1']);
});

test('prefers ownerId match when both submission and user include an id', () => {
  const subs = [
    { id: 'sub-1', ownerId: 'u-100', candidateName: 'Alice', candidateEmail: 'old@example.com', difficulty: 'Equations' },
    { id: 'sub-2', ownerId: 'u-200', candidateName: 'Alice', candidateEmail: 'new@example.com', difficulty: 'Figures' }
  ];
  const user = { id: 'u-100', name: 'Alice', email: 'new@example.com' };
  assert.deepEqual(scope.filterUserSubmissions(subs, user, { deletedIds: [] }).map((s) => s.id), ['sub-1']);
});

test('excludes deleted ids, live temp records, and free sample submissions', () => {
  const subs = [
    { id: 'sub-keep', candidateName: 'Maya', candidateEmail: 'maya@example.com', difficulty: 'Figures – Medium', difficultyKey: 'medium' },
    { id: 'sub-del', candidateName: 'Maya', candidateEmail: 'maya@example.com', difficulty: 'Figures – Hard', difficultyKey: 'hard' },
    { id: 'sub-live-99', candidateName: 'Maya', candidateEmail: 'maya@example.com', difficulty: 'Figures – Easy', difficultyKey: 'easy' },
    { id: 'sub-sample', candidateName: 'Maya', candidateEmail: 'maya@example.com', difficulty: 'Free Sample Test', difficultyKey: 'sample_1' }
  ];
  const user = { name: 'Maya', email: 'maya@example.com' };
  const result = scope.filterUserSubmissions(subs, user, { deletedIds: ['sub-del'], excludeSamples: true });
  assert.deepEqual(result.map((s) => s.id), ['sub-keep']);
});

test('stampSubmissionOwner attaches normalized email and ownerId without losing fields', () => {
  const stamped = scope.stampSubmissionOwner(
    { id: 'sub-new', candidateName: 'Nadia', score: 18, total: 20 },
    { id: 'uid-7', name: 'Nadia', email: ' Nadia@Example.COM ' }
  );
  assert.equal(stamped.candidateEmail, 'nadia@example.com');
  assert.equal(stamped.ownerId, 'uid-7');
  assert.equal(stamped.score, 18);
  assert.equal(stamped.total, 20);
});

test('switching active user immediately changes visible submissions', () => {
  const subs = [
    { id: 'sub-a', candidateName: 'User A', candidateEmail: 'a@example.com', difficulty: 'Figures – Easy' },
    { id: 'sub-b', candidateName: 'User B', candidateEmail: 'b@example.com', difficulty: 'Math – Set 1' },
    { id: 'sub-other', candidateName: 'Sankara', difficulty: 'Latin – Hard' }
  ];
  assert.deepEqual(scope.filterUserSubmissions(subs, { name: 'User A', email: 'a@example.com' }).map((s) => s.id), ['sub-a']);
  assert.deepEqual(scope.filterUserSubmissions(subs, { name: 'User B', email: 'b@example.com' }).map((s) => s.id), ['sub-b']);
  assert.deepEqual(scope.filterUserSubmissions(subs, { name: 'User C', email: 'c@example.com' }).map((s) => s.id), []);
});
