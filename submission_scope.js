// submission_scope.js – Shared ownership filtering for student-facing submissions
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.PortalSubmissionScope = factory();
  }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  const USER_STORAGE_KEY = 'learning_portal_user';
  const DELETED_STORAGE_KEY = 'dmat_deleted_ids';
  const SUBMISSIONS_STORAGE_KEY = 'dmat_submissions';

  function normalizeText(value) {
    return String(value || '')
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  function normalizeEmail(value) {
    return String(value || '').trim().toLowerCase();
  }

  function getSubmissionEmail(sub) {
    if (!sub || typeof sub !== 'object') return '';
    return normalizeEmail(sub.candidateEmail || sub.userEmail || sub.email || '');
  }

  function getOwnerId(obj) {
    if (!obj || typeof obj !== 'object') return '';
    return String(obj.ownerId || obj.userId || obj.id || '').trim();
  }

  function getDeletedIds(storage) {
    try {
      const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!store) return [];
      const raw = store.getItem(DELETED_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function getCurrentUser(options) {
    const opts = options || {};
    const authManager = opts.authManager || (typeof AuthManager !== 'undefined' ? AuthManager : (typeof window !== 'undefined' ? window.AuthManager : null));
    if (authManager && typeof authManager.getUser === 'function') {
      try {
        const u = authManager.getUser();
        if (u && typeof u === 'object') return u;
      } catch (e) {}
    }
    try {
      const store = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!store) return null;
      const raw = store.getItem(USER_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function isSampleRecord(sub, deletedIds) {
    if (!sub || typeof sub !== 'object' || !sub.id) return true;
    const id = String(sub.id);
    if (id.startsWith('sub-live-')) return true;
    if (Array.isArray(deletedIds) && deletedIds.includes(sub.id)) return true;
    return false;
  }

  function isSampleSubmission(sub) {
    if (!sub || typeof sub !== 'object') return false;
    const dk = String(sub.difficultyKey || '').toLowerCase();
    const df = String(sub.difficulty || '').toLowerCase();
    return dk.startsWith('sample') || df.includes('free sample');
  }

  function isOwnSubmission(sub, user) {
    if (!sub || typeof sub !== 'object' || !user || typeof user !== 'object') return false;

    const subOwnerId = String(sub.ownerId || sub.userId || '').trim();
    const userId = String(user.id || '').trim();
    if (subOwnerId && userId) {
      return subOwnerId === userId;
    }

    const subEmail = getSubmissionEmail(sub);
    const userEmail = normalizeEmail(user.email);
    if (subEmail) {
      return !!userEmail && subEmail === userEmail;
    }

    const subName = normalizeText(sub.candidateName);
    const userName = normalizeText(user.name);
    if (!subName || !userName) return false;
    return subName === userName;
  }

  function filterUserSubmissions(list, user, options) {
    if (!Array.isArray(list) || !user) return [];
    const opts = options || {};
    const deletedIds = Array.isArray(opts.deletedIds) ? opts.deletedIds : getDeletedIds(opts.storage);
    const excludeSamples = opts.excludeSamples !== false;

    return list.filter((sub) => {
      if (isSampleRecord(sub, deletedIds)) return false;
      if (excludeSamples && isSampleSubmission(sub)) return false;
      return isOwnSubmission(sub, user);
    });
  }

  function countUserSubmissions(list, user, options) {
    return filterUserSubmissions(list, user, options).length;
  }

  function stampSubmissionOwner(sub, user) {
    if (!sub || typeof sub !== 'object') return sub;
    const resolvedUser = user || getCurrentUser();
    const out = Object.assign({}, sub);
    if (resolvedUser && typeof resolvedUser === 'object') {
      const email = normalizeEmail(resolvedUser.email);
      if (email && !getSubmissionEmail(out)) {
        out.candidateEmail = email;
      } else if (out.candidateEmail) {
        out.candidateEmail = normalizeEmail(out.candidateEmail);
      }
      const uid = getOwnerId(resolvedUser);
      if (uid && !out.ownerId) {
        out.ownerId = uid;
      }
    } else if (out.candidateEmail) {
      out.candidateEmail = normalizeEmail(out.candidateEmail);
    }
    return out;
  }

  function readAllLocalSubmissions(storage) {
    try {
      const store = storage || (typeof localStorage !== 'undefined' ? localStorage : null);
      if (!store) return [];
      const raw = store.getItem(SUBMISSIONS_STORAGE_KEY) || store.getItem('dmat_submissions_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  return {
    normalizeText,
    normalizeEmail,
    getSubmissionEmail,
    getDeletedIds,
    getCurrentUser,
    isSampleRecord,
    isSampleSubmission,
    isOwnSubmission,
    filterUserSubmissions,
    countUserSubmissions,
    stampSubmissionOwner,
    readAllLocalSubmissions
  };
});
