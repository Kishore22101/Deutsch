const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../portal_progress.js');

test('scopes A1 storage key per user email and falls back to guest', () => {
  assert.equal(P.getA1StorageKey({ email: 'Alice@Example.com' }), 'lp_a1_progress_v1:alice@example.com');
  assert.equal(P.getA1StorageKey(null), 'lp_a1_progress_v1:guest');
  assert.equal(P.getA1StorageKey({ id: 'u123' }), 'lp_a1_progress_v1:id:u123');
});

test('marks and toggles lessons cleanly with dedupe and sorted order', () => {
  let state = P.createEmptyA1State();
  state = P.markLessonCompleteState(state, 3, { now: '2026-12-20T10:00:00Z' });
  state = P.markLessonCompleteState(state, 1, { now: '2026-12-20T12:00:00Z' });
  state = P.markLessonCompleteState(state, 3, { now: '2026-12-20T13:00:00Z' });
  assert.deepEqual(state.completed, [1, 3]);
  assert.equal(state.activeDays.length, 1);

  const summary = P.computeA1Summary(state, 65);
  assert.equal(summary.completedCount, 2);
  assert.equal(summary.totalLessons, 65);
  assert.equal(summary.percent, 3);
  assert.equal(summary.nextLessonId, 2);
  assert.equal(summary.continueUrl, '/learn#lesson-2');
  assert.equal(summary.xpFromA1, 30);

  state = P.toggleLessonCompleteState(state, 1, { now: '2026-12-21T10:00:00Z' });
  assert.deepEqual(state.completed, [3]);
});

test('computes real consecutive day streak accurately', () => {
  const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24'];
  assert.equal(P.computeDayStreak(days, '2026-12-24T12:00:00Z'), 4);
  // Broken streak returns 0 when last active day was 2+ days ago
  assert.equal(P.computeDayStreak(['2026-12-20', '2026-12-21'], '2026-12-24T12:00:00Z'), 0);
  // Still counts streak if last activity was yesterday
  assert.equal(P.computeDayStreak(['2026-12-22', '2026-12-23'], '2026-12-24T08:00:00Z'), 2);
});

test('computes dMAT stats and dashboard resume target honestly without fake data', () => {
  const emptySnap = P.buildDashboardSnapshot({
    a1State: null,
    submissions: [],
    claraXp: 0,
    claraStreak: 0,
    now: '2026-12-24T12:00:00Z'
  });
  assert.equal(emptySnap.a1.completedCount, 0);
  assert.equal(emptySnap.dmat.attempts, 0);
  assert.equal(emptySnap.dmat.lastScoreLabel, '—');
  assert.equal(emptySnap.dmat.bestScoreLabel, '—');
  assert.equal(emptySnap.xp, 0);
  assert.equal(emptySnap.streak, 0);
  assert.equal(emptySnap.continueLearning.url, '/learn#lesson-1');

  const activeSnap = P.buildDashboardSnapshot({
    a1State: {
      completed: [1, 2, 3],
      lastLessonId: 3,
      activeDays: ['2026-12-23', '2026-12-24']
    },
    submissions: [
      { id: 's1', difficulty: 'Equations – Easy', score: 15, total: 20, percentage: 75, submittedAt: '2026-12-22 10:00' },
      { id: 's2', difficulty: 'Latin Squares – Medium', score: 18, total: 20, percentage: 90, submittedAt: '2026-12-24 09:00' }
    ],
    claraXp: 40,
    claraStreak: 1,
    now: '2026-12-24T12:00:00Z'
  });
  assert.equal(activeSnap.a1.completedCount, 3);
  assert.equal(activeSnap.a1.nextLessonId, 4);
  assert.equal(activeSnap.dmat.attempts, 2);
  assert.equal(activeSnap.dmat.lastScore, 90);
  assert.equal(activeSnap.dmat.bestScore, 90);
  assert.equal(activeSnap.xp, 85); // 3 * 15 + 40
  assert.equal(activeSnap.streak, 3); // Dec 22 (dMAT) + Dec 23 & 24 (A1)
  assert.equal(activeSnap.continueLearning.url, '/learn#lesson-4');
  assert.equal(activeSnap.continueLearning.ctaLabel, 'Resume Lesson');
});
