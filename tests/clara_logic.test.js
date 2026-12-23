'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  isExamStateActive,
  splitTeacherSentences,
  tokenizeCaptionWords,
  estimateWordTimings,
  scorePronunciation,
  pickBestGermanVoice,
  computeMissionProgress,
  getDailySpeakingState
} = require('../clara_logic.js');

test('isExamStateActive locks during active exam, transition break, and unrevealed assessment', () => {
  assert.equal(isExamStateActive({ viewExamVisible: true }).locked, true);
  assert.equal(isExamStateActive({ viewExamVisible: true }).reason, 'exam');

  assert.equal(isExamStateActive({ viewTransitionVisible: true }).locked, true);
  assert.equal(isExamStateActive({ viewTransitionVisible: true }).reason, 'transition');

  assert.equal(isExamStateActive({ assessViewVisible: true, assessAnswersRevealed: false }).locked, true);
  assert.equal(isExamStateActive({ assessViewVisible: true, assessAnswersRevealed: false }).reason, 'assessment');

  assert.equal(isExamStateActive({ assessViewVisible: true, assessAnswersRevealed: true }).locked, false);
  assert.equal(isExamStateActive({ viewExamVisible: false, viewTransitionVisible: false, assessViewVisible: false }).locked, false);
});

test('splitTeacherSentences chunks naturally and preserves German abbreviations', () => {
  const chunks = splitTeacherSentences('Hallo! Das ist z.B. ein Kaffee. Möchtest du noch etwas?');
  assert.deepEqual(chunks, [
    'Hallo!',
    'Das ist z.B. ein Kaffee.',
    'Möchtest du noch etwas?'
  ]);
  assert.deepEqual(splitTeacherSentences(''), []);
  assert.deepEqual(splitTeacherSentences('Wunderbar... weiter geht es!'), ['Wunderbar...', 'weiter geht es!']);
});

test('tokenizeCaptionWords produces clickable tokens with exact char offsets', () => {
  const src = 'Ich hätte gern Kaffee, bitte!';
  const tokens = tokenizeCaptionWords(src);
  assert.equal(tokens.length, 5);
  assert.equal(tokens[0].clean, 'Ich');
  assert.equal(tokens[3].raw, 'Kaffee,');
  assert.equal(tokens[3].clean, 'Kaffee');
  assert.equal(src.slice(tokens[3].start, tokens[3].end), 'Kaffee,');
});

test('estimateWordTimings scales smoothly by speech rate and pauses on punctuation', () => {
  const tokens = tokenizeCaptionWords('Hallo, wie geht es dir?');
  const normal = estimateWordTimings(tokens, 0.94);
  const slow = estimateWordTimings(tokens, 0.72);
  assert.equal(normal.length, tokens.length);
  assert.ok(slow[slow.length - 1].endMs > normal[normal.length - 1].endMs);
  assert.ok(normal[0].durationMs > 200); // comma pause included
});

test('scorePronunciation handles exact matches, umlaut near-matches, ß/ss, and misses', () => {
  const perfect = scorePronunciation('Ich möchte heißen Kaffee!', 'ich moechte heissen kaffee');
  assert.equal(perfect.pct, 100);
  assert.equal(perfect.missed.length, 0);

  const partial = scorePronunciation('Die Küche ist schön.', 'die kuche ist');
  assert.equal(partial.words[0].status, 'ok');
  assert.equal(partial.words[1].status, 'close');
  assert.equal(partial.words[2].status, 'ok');
  assert.equal(partial.words[3].status, 'miss');
  assert.ok(partial.pct > 50 && partial.pct < 90);
});

test('pickBestGermanVoice prefers natural neural voices matching gender', () => {
  const voices = [
    { name: 'English US', lang: 'en-US', localService: true },
    { name: 'Anna', lang: 'de-DE', localService: true },
    { name: 'Microsoft Katja Online (Natural)', lang: 'de-DE', localService: false },
    { name: 'Microsoft Conrad Online (Natural)', lang: 'de-DE', localService: false }
  ];
  assert.equal(pickBestGermanVoice(voices, 'female').name, 'Microsoft Katja Online (Natural)');
  assert.equal(pickBestGermanVoice(voices, 'male').name, 'Microsoft Conrad Online (Natural)');
  assert.equal(pickBestGermanVoice([{ name: 'English US', lang: 'en-US' }], 'female'), null);
});

test('computeMissionProgress tracks 4-step scenario completion cleanly', () => {
  const start = computeMissionProgress('cafe', 0);
  assert.equal(start.completedSteps, 0);
  assert.equal(start.totalSteps, 4);
  assert.equal(start.done, false);
  assert.equal(start.pct, 0);

  const mid = computeMissionProgress('cafe', 2);
  assert.equal(mid.completedSteps, 2);
  assert.equal(mid.pct, 50);

  const done = computeMissionProgress('cafe', 5);
  assert.equal(done.completedSteps, 4);
  assert.equal(done.done, true);
  assert.equal(done.pct, 100);
});

test('getDailySpeakingState rolls over on a new day and marks completion at goal', () => {
  const fresh = getDailySpeakingState({ date: '2026-12-22', turns: 5 }, '2026-12-23', 5);
  assert.equal(fresh.turns, 0);
  assert.equal(fresh.completed, false);

  const complete = getDailySpeakingState({ date: '2026-12-23', turns: 5 }, '2026-12-23', 5);
  assert.equal(complete.turns, 5);
  assert.equal(complete.completed, true);
  assert.equal(complete.pct, 100);
});
