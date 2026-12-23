const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeSlideIndex,
  nextSlideIndex,
  formatCounter,
  getSwipeDirection
} = require('../hero_motion.js');

test('normalizeSlideIndex wraps positive and negative values safely', () => {
  assert.equal(normalizeSlideIndex(0, 4), 0);
  assert.equal(normalizeSlideIndex(4, 4), 0);
  assert.equal(normalizeSlideIndex(5, 4), 1);
  assert.equal(normalizeSlideIndex(-1, 4), 3);
  assert.equal(normalizeSlideIndex(-5, 4), 3);
  assert.equal(normalizeSlideIndex(2, 0), 0);
});

test('nextSlideIndex advances forward and backward seamlessly', () => {
  assert.equal(nextSlideIndex(0, 4, 1), 1);
  assert.equal(nextSlideIndex(3, 4, 1), 0);
  assert.equal(nextSlideIndex(0, 4, -1), 3);
  assert.equal(nextSlideIndex(2, 4, -1), 1);
});

test('formatCounter zero-pads current and total slide numbers', () => {
  assert.deepEqual(formatCounter(0, 4), { current: '01', total: '04' });
  assert.deepEqual(formatCounter(3, 4), { current: '04', total: '04' });
  assert.deepEqual(formatCounter(9, 12), { current: '10', total: '12' });
});

test('getSwipeDirection detects deliberate horizontal swipes and ignores vertical scroll', () => {
  assert.equal(getSwipeDirection(200, 120, 100, 108, 44), 1);
  assert.equal(getSwipeDirection(100, 190, 100, 96, 44), -1);
  assert.equal(getSwipeDirection(150, 130, 100, 105, 44), 0);
  assert.equal(getSwipeDirection(200, 130, 100, 210, 44), 0);
});
