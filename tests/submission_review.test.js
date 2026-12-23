const test = require('node:test');
const assert = require('node:assert/strict');
const review = require('../submission_review.js');

test('isEmptyValue treats blanks, dashes, undefined strings, and null as empty', () => {
  assert.equal(review.isEmptyValue(''), true);
  assert.equal(review.isEmptyValue('   '), true);
  assert.equal(review.isEmptyValue('—'), true);
  assert.equal(review.isEmptyValue('-'), true);
  assert.equal(review.isEmptyValue('undefined'), true);
  assert.equal(review.isEmptyValue('null'), true);
  assert.equal(review.isEmptyValue(null), true);
  assert.equal(review.isEmptyValue(undefined), true);
  assert.equal(review.isEmptyValue('5'), false);
  assert.equal(review.isEmptyValue(0), false);
});

test('classifies math questions into correct, wrong (attended), and skipped accurately', () => {
  const sub = {
    subtest: 'math',
    difficulty: 'Equations – Set 1',
    details: [
      { userAnswer: { A: '4', B: '2', C: '9', D: 'undefined' }, solution: { A: 4, B: 2, C: 9 }, isCorrect: true },
      { userAnswer: { A: '4', B: '99', C: '9' }, solution: { A: 4, B: 2, C: 9 }, isCorrect: false },
      { userAnswer: { A: '', B: '', C: '', D: 'undefined' }, solution: { A: 1, B: 2, C: 3 }, isCorrect: false }
    ]
  };
  const summary = review.computeAttemptSummary(sub);
  assert.equal(summary.hasDetails, true);
  assert.equal(summary.total, 3);
  assert.equal(summary.attended, 2);
  assert.equal(summary.correct, 1);
  assert.equal(summary.wrong, 1);
  assert.equal(summary.skipped, 1);
});

test('classifies figure sequences and latin squares including unattempted items', () => {
  const figSub = {
    subtest: 'figures',
    details: [
      { u: { m5: '1', m6: '3' }, s: { m5: 1, m6: 3 }, c: true },
      { u: { m5: '2', m6: '' }, s: { m5: 1, m6: 3 }, c: false },
      { u: { m5: '', m6: '' }, s: { m5: 1, m6: 3 }, c: false }
    ]
  };
  assert.deepEqual(review.computeAttemptSummary(figSub), {
    hasDetails: true,
    total: 3,
    attended: 2,
    correct: 1,
    wrong: 1,
    skipped: 1
  });

  const latinSub = {
    subtest: 'latin',
    details: [
      { userAnswer: 'γ', solution: 'γ', isCorrect: true },
      { userAnswer: 'α', solution: 'β', isCorrect: false },
      { userAnswer: '—', solution: 'δ', isCorrect: false }
    ]
  };
  assert.deepEqual(review.computeAttemptSummary(latinSub), {
    hasDetails: true,
    total: 3,
    attended: 2,
    correct: 1,
    wrong: 1,
    skipped: 1
  });
});

test('detects official 60Q module boundaries and filters mistakes vs attended vs skipped', () => {
  const details = Array.from({ length: 60 }, (_, idx) => {
    if (idx === 2) return { u: { m5: '2', m6: '2' }, s: { m5: 1, m6: 3 }, c: false };
    if (idx === 25) return { u: { A: '9', B: '1' }, s: { A: 5, B: 1 }, c: false };
    if (idx === 50) return { u: '—', s: 'α', c: false };
    if (idx < 20) return { u: { m5: '1', m6: '3' }, s: { m5: 1, m6: 3 }, c: true };
    if (idx < 40) return { u: { A: '5', B: '1' }, s: { A: 5, B: 1 }, c: true };
    return { u: 'α', s: 'α', c: true };
  });
  const sub = { subtest: 'official', difficulty: 'Official Exam', details };
  const items = review.normalizeReviewItems(sub);
  assert.equal(items[2].subtest, 'figures');
  assert.equal(items[25].subtest, 'math');
  assert.equal(items[50].subtest, 'latin');
  assert.deepEqual(review.filterQuestionItems(items, 'mistakes').map((i) => i.questionNumber), [3, 26]);
  assert.deepEqual(review.filterQuestionItems(items, 'skipped').map((i) => i.questionNumber), [51]);
  assert.equal(review.filterQuestionItems(items, 'attended').length, 59);
  assert.equal(review.filterQuestionItems(items, 'correct').length, 57);
});

test('handles submissions without stored details gracefully', () => {
  const summary = review.computeAttemptSummary({ score: 15, total: 20, details: [] });
  assert.equal(summary.hasDetails, false);
  assert.equal(summary.total, 20);
  assert.equal(summary.correct, 15);
  assert.equal(summary.attended, null);
  assert.equal(summary.wrong, null);
  assert.equal(summary.skipped, null);
});
