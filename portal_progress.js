// portal_progress.js – Shared real-progress helper for A1 lessons, dMAT stats, streak & XP.
// Works both in the browser (window.PortalProgress) and Node.js (module.exports) for unit tests.

(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.PortalProgress = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TOTAL_A1_LESSONS = 65;
  const A1_XP_PER_LESSON = 15;
  const A1_STORAGE_PREFIX = 'lp_a1_progress_v1:';
  const CLARA_PROFILE_KEY = 'lp_muse_profile_v1';
  const USER_STORAGE_KEY = 'learning_portal_user';
  const SUBMISSIONS_KEYS = ['dmat_submissions', 'dmat_submissions_v1'];
  const DELETED_IDS_KEY = 'dmat_deleted_ids';

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function getUserScopeKey(user) {
    const email = normalizeEmail(user && user.email);
    if (email) return email;
    const id = String((user && user.id) || '').trim().toLowerCase();
    if (id) return 'id:' + id;
    return 'guest';
  }

  function getA1StorageKey(user) {
    return A1_STORAGE_PREFIX + getUserScopeKey(user);
  }

  function toDayString(dateInput) {
    const d = dateInput ? new Date(dateInput) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function shiftDayString(dayStr, deltaDays) {
    const parts = String(dayStr || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return '';
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    d.setDate(d.getDate() + deltaDays);
    return toDayString(d);
  }

  function sanitizeLessonId(id, total) {
    const max = Number(total) || TOTAL_A1_LESSONS;
    const n = parseInt(id, 10);
    if (!Number.isFinite(n) || n < 1 || n > max) return null;
    return n;
  }

  function createEmptyA1State() {
    return {
      completed: [],
      lastLessonId: 1,
      activeDays: [],
      updatedAt: ''
    };
  }

  function normalizeA1State(raw, total) {
    const max = Number(total) || TOTAL_A1_LESSONS;
    const src = raw && typeof raw === 'object' ? raw : {};
    const seen = new Set();
    const completed = [];
    if (Array.isArray(src.completed)) {
      src.completed.forEach(item => {
        const clean = sanitizeLessonId(item, max);
        if (clean !== null && !seen.has(clean)) {
          seen.add(clean);
          completed.push(clean);
        }
      });
    }
    completed.sort((a, b) => a - b);

    const daySet = new Set();
    const activeDays = [];
    if (Array.isArray(src.activeDays)) {
      src.activeDays.forEach(d => {
        const s = String(d || '').trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(s) && !daySet.has(s)) {
          daySet.add(s);
          activeDays.push(s);
        }
      });
    }
    activeDays.sort();

    const lastLessonId = sanitizeLessonId(src.lastLessonId, max) || 1;
    return {
      completed,
      lastLessonId,
      activeDays,
      updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : ''
    };
  }

  function getNextLessonId(completed, total, fallbackLastLessonId) {
    const max = Number(total) || TOTAL_A1_LESSONS;
    const done = new Set(Array.isArray(completed) ? completed : []);
    const last = sanitizeLessonId(fallbackLastLessonId, max);
    if (last && !done.has(last)) return last;
    for (let i = 1; i <= max; i++) {
      if (!done.has(i)) return i;
    }
    return max;
  }

  function computeA1Summary(rawState, total) {
    const max = Number(total) || TOTAL_A1_LESSONS;
    const state = normalizeA1State(rawState, max);
    const completedCount = state.completed.length;
    const percent = max > 0 ? Math.round((completedCount / max) * 100) : 0;
    const nextLessonId = getNextLessonId(state.completed, max, state.lastLessonId);
    const allDone = completedCount >= max;
    return {
      completed: state.completed,
      completedCount,
      totalLessons: max,
      percent,
      lastLessonId: state.lastLessonId,
      nextLessonId,
      allDone,
      continueUrl: `/learn#lesson-${nextLessonId}`,
      xpFromA1: completedCount * A1_XP_PER_LESSON,
      activeDays: state.activeDays,
      updatedAt: state.updatedAt
    };
  }

  function markLessonCompleteState(rawState, lessonId, opts) {
    const options = opts || {};
    const max = Number(options.total) || TOTAL_A1_LESSONS;
    const state = normalizeA1State(rawState, max);
    const cleanId = sanitizeLessonId(lessonId, max);
    if (cleanId === null) return state;
    if (!state.completed.includes(cleanId)) {
      state.completed.push(cleanId);
      state.completed.sort((a, b) => a - b);
    }
    const today = toDayString(options.now);
    if (today && !state.activeDays.includes(today)) {
      state.activeDays.push(today);
      state.activeDays.sort();
    }
    state.lastLessonId = cleanId;
    state.updatedAt = options.now ? new Date(options.now).toISOString() : new Date().toISOString();
    return state;
  }

  function toggleLessonCompleteState(rawState, lessonId, opts) {
    const options = opts || {};
    const max = Number(options.total) || TOTAL_A1_LESSONS;
    const state = normalizeA1State(rawState, max);
    const cleanId = sanitizeLessonId(lessonId, max);
    if (cleanId === null) return state;
    if (state.completed.includes(cleanId)) {
      state.completed = state.completed.filter(id => id !== cleanId);
      state.lastLessonId = cleanId;
      state.updatedAt = options.now ? new Date(options.now).toISOString() : new Date().toISOString();
      return state;
    }
    return markLessonCompleteState(state, cleanId, options);
  }

  function setLastLessonState(rawState, lessonId, total) {
    const max = Number(total) || TOTAL_A1_LESSONS;
    const state = normalizeA1State(rawState, max);
    const cleanId = sanitizeLessonId(lessonId, max);
    if (cleanId !== null) {
      state.lastLessonId = cleanId;
    }
    return state;
  }

  function extractSubmissionDay(sub) {
    if (!sub || !sub.submittedAt) return '';
    const m = String(sub.submittedAt).trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : '';
  }

  function computeDayStreak(dayStrings, now) {
    const unique = new Set();
    (Array.isArray(dayStrings) ? dayStrings : []).forEach(d => {
      const s = String(d || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) unique.add(s);
    });
    if (unique.size === 0) return 0;

    const today = toDayString(now);
    const yesterday = shiftDayString(today, -1);
    let cursor = unique.has(today) ? today : (unique.has(yesterday) ? yesterday : '');
    if (!cursor) return 0;

    let streak = 0;
    while (unique.has(cursor)) {
      streak += 1;
      cursor = shiftDayString(cursor, -1);
    }
    return streak;
  }

  function computeDmatStats(submissions) {
    const list = Array.isArray(submissions) ? submissions.filter(Boolean) : [];
    if (list.length === 0) {
      return {
        attempts: 0,
        lastScore: null,
        lastScoreLabel: '—',
        bestScore: null,
        bestScoreLabel: '—',
        lastTitle: '',
        lastDate: '',
        activeDays: [],
        recent: []
      };
    }

    const getPct = (s) => {
      if (typeof s.percentage === 'number' && Number.isFinite(s.percentage)) return Math.round(s.percentage);
      const total = Number(s.total) || 0;
      const score = Number(s.score) || 0;
      return total > 0 ? Math.round((score / total) * 100) : 0;
    };

    const sorted = list.slice().sort((a, b) => {
      const ta = String(a.submittedAt || '');
      const tb = String(b.submittedAt || '');
      return tb.localeCompare(ta);
    });

    const latest = sorted[0];
    const lastPct = getPct(latest);
    let bestPct = -1;
    let bestItem = latest;
    const days = [];
    sorted.forEach(s => {
      const pct = getPct(s);
      if (pct > bestPct) {
        bestPct = pct;
        bestItem = s;
      }
      const d = extractSubmissionDay(s);
      if (d) days.push(d);
    });

    return {
      attempts: sorted.length,
      lastScore: lastPct,
      lastScoreLabel: `${lastPct}% (${Number(latest.score) || 0}/${Number(latest.total) || 0})`,
      bestScore: bestPct,
      bestScoreLabel: `${bestPct}% (${Number(bestItem.score) || 0}/${Number(bestItem.total) || 0})`,
      lastTitle: String(latest.difficulty || 'dMAT Practice'),
      lastDate: String(latest.submittedAt || ''),
      activeDays: days,
      recent: sorted.slice(0, 5)
    };
  }

  function buildDashboardSnapshot(input) {
    const opts = input || {};
    const a1 = computeA1Summary(opts.a1State, opts.totalLessons);
    const dmat = computeDmatStats(opts.submissions);
    const claraXp = Math.max(0, Number(opts.claraXp) || 0);
    const claraStreak = Math.max(0, Number(opts.claraStreak) || 0);
    const dayStreak = computeDayStreak([].concat(a1.activeDays, dmat.activeDays), opts.now);
    const streak = Math.max(dayStreak, claraStreak > 0 ? 1 : 0);
    const totalXp = a1.xpFromA1 + claraXp;

    let continueLearning;
    if (a1.completedCount > 0 && !a1.allDone) {
      continueLearning = {
        track: 'German A1',
        title: `Lesson ${a1.nextLessonId} of ${a1.totalLessons}`,
        subtitle: `${a1.completedCount} / ${a1.totalLessons} lessons completed (${a1.percent}%). Pick up where you left off.`,
        url: a1.continueUrl,
        ctaLabel: 'Resume Lesson'
      };
    } else if (a1.completedCount === 0 && dmat.attempts > 0) {
      continueLearning = {
        track: 'dMAT Preparation',
        title: dmat.lastTitle || 'Continue dMAT Practice',
        subtitle: `Last score: ${dmat.lastScoreLabel}. Try another timed set or review your mistakes.`,
        url: '/dmat',
        ctaLabel: 'Resume dMAT'
      };
    } else if (a1.allDone) {
      continueLearning = {
        track: 'German A1',
        title: 'All 65 A1 lessons completed',
        subtitle: 'Practice vocabulary or test yourself with the A1 written assessment.',
        url: '/assessment',
        ctaLabel: 'Resume Assessment'
      };
    } else {
      continueLearning = {
        track: 'German A1',
        title: 'Lesson 1: Start your A1 course',
        subtitle: 'Begin with greetings, vocabulary, and audio — or try a free dMAT sample.',
        url: '/learn#lesson-1',
        ctaLabel: 'Resume'
      };
    }

    return {
      a1,
      dmat,
      xp: totalXp,
      claraXp,
      streak,
      dayStreak,
      continueLearning
    };
  }

  // ── Browser localStorage helpers ──
  function getStorage() {
    try {
      return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
    } catch (e) {
      return null;
    }
  }

  function getCurrentUser() {
    const ls = getStorage();
    if (!ls) return null;
    try {
      const raw = ls.getItem(USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function readA1State(user) {
    const ls = getStorage();
    if (!ls) return createEmptyA1State();
    const u = user !== undefined ? user : getCurrentUser();
    try {
      const raw = ls.getItem(getA1StorageKey(u));
      return normalizeA1State(raw ? JSON.parse(raw) : null, TOTAL_A1_LESSONS);
    } catch (e) {
      return createEmptyA1State();
    }
  }

  function writeA1State(nextState, user) {
    const ls = getStorage();
    if (!ls) return nextState;
    const u = user !== undefined ? user : getCurrentUser();
    const clean = normalizeA1State(nextState, TOTAL_A1_LESSONS);
    try {
      ls.setItem(getA1StorageKey(u), JSON.stringify(clean));
    } catch (e) {}
    try {
      if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
        window.dispatchEvent(new CustomEvent('lp-progress-updated', { detail: computeA1Summary(clean) }));
      }
    } catch (e) {}
    return clean;
  }

  function markLessonComplete(lessonId) {
    const next = markLessonCompleteState(readA1State(), lessonId);
    writeA1State(next);
    return computeA1Summary(next);
  }

  function toggleLessonComplete(lessonId) {
    const next = toggleLessonCompleteState(readA1State(), lessonId);
    writeA1State(next);
    return computeA1Summary(next);
  }

  function setLastLesson(lessonId) {
    const next = setLastLessonState(readA1State(), lessonId);
    writeA1State(next);
    return computeA1Summary(next);
  }

  function getA1Summary() {
    return computeA1Summary(readA1State(), TOTAL_A1_LESSONS);
  }

  function readScopedSubmissions(user) {
    const ls = getStorage();
    if (!ls) return [];
    const u = user !== undefined ? user : getCurrentUser();
    if (!u) return [];
    let list = [];
    for (let i = 0; i < SUBMISSIONS_KEYS.length; i++) {
      try {
        const raw = ls.getItem(SUBMISSIONS_KEYS[i]);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            list = parsed;
            break;
          }
        }
      } catch (e) {}
    }
    let deleted = [];
    try {
      deleted = JSON.parse(ls.getItem(DELETED_IDS_KEY) || '[]');
      if (!Array.isArray(deleted)) deleted = [];
    } catch (e) {}

    if (typeof window !== 'undefined' && window.PortalSubmissionScope && typeof window.PortalSubmissionScope.filterUserSubmissions === 'function') {
      return window.PortalSubmissionScope.filterUserSubmissions(list, u, { deletedIds: deleted, excludeSamples: false });
    }
    const email = normalizeEmail(u.email);
    const id = String(u.id || '').trim();
    return list.filter(s => {
      if (!s || !s.id || String(s.id).startsWith('sub-live-') || deleted.includes(s.id)) return false;
      const ownerId = String(s.ownerId || s.userId || '').trim();
      if (ownerId && id) return ownerId === id;
      const subEmail = normalizeEmail(s.candidateEmail || s.userEmail || s.email);
      if (subEmail && email) return subEmail === email;
      return false;
    });
  }

  function readClaraStats() {
    const ls = getStorage();
    if (!ls) return { xp: 0, streak: 0 };
    try {
      const raw = ls.getItem(CLARA_PROFILE_KEY);
      if (!raw) return { xp: 0, streak: 0 };
      const parsed = JSON.parse(raw);
      return {
        xp: Math.max(0, Number(parsed && parsed.xp) || 0),
        streak: Math.max(0, Number(parsed && parsed.streak) || 0)
      };
    } catch (e) {
      return { xp: 0, streak: 0 };
    }
  }

  function getDashboardSnapshot(user) {
    const u = user !== undefined ? user : getCurrentUser();
    const clara = readClaraStats();
    return buildDashboardSnapshot({
      a1State: readA1State(u),
      submissions: readScopedSubmissions(u),
      claraXp: clara.xp,
      claraStreak: clara.streak
    });
  }

  return {
    TOTAL_A1_LESSONS,
    A1_XP_PER_LESSON,
    getUserScopeKey,
    getA1StorageKey,
    createEmptyA1State,
    normalizeA1State,
    getNextLessonId,
    computeA1Summary,
    markLessonCompleteState,
    toggleLessonCompleteState,
    setLastLessonState,
    computeDayStreak,
    computeDmatStats,
    buildDashboardSnapshot,
    getA1Summary,
    readA1State,
    markLessonComplete,
    toggleLessonComplete,
    setLastLesson,
    readScopedSubmissions,
    readClaraStats,
    getDashboardSnapshot
  };
});
