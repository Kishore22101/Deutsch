// submission_review.js – Global modal scroll lock & student Answer Sheet mistake reviewer
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.PortalSubmissionReview = factory();
    if (typeof document !== 'undefined') {
      root.PortalSubmissionReview.init();
    }
  }
})(typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isEmptyValue(v) {
    if (v === null || v === undefined) return true;
    const s = String(v).trim().toLowerCase();
    return s === '' || s === '—' || s === '-' || s === 'undefined' || s === 'null';
  }

  function detectItemSubtest(sub, detail, idx) {
    const subKey = String((sub && sub.subtest) || '').toLowerCase();
    const detailsLen = (sub && Array.isArray(sub.details)) ? sub.details.length : 0;
    if (subKey === 'official' && detailsLen === 60) {
      if (idx < 20) return 'figures';
      if (idx < 40) return 'math';
      return 'latin';
    }
    const dKey = String((detail && detail.subtest) || '').toLowerCase();
    if (dKey === 'figures' || dKey === 'math' || dKey === 'latin') return dKey;
    if (subKey === 'figures' || subKey === 'math' || subKey === 'latin') return subKey;
    const diff = String((sub && sub.difficulty) || '').toLowerCase();
    if (diff.includes('figure')) return 'figures';
    if (diff.includes('latin')) return 'latin';
    return 'math';
  }

  function getLatinAnswer(val) {
    if (typeof val === 'string') return isEmptyValue(val) ? '' : val.trim();
    if (val && typeof val === 'object' && typeof val.val === 'string') {
      return isEmptyValue(val.val) ? '' : val.val.trim();
    }
    return '';
  }

  function hasUserAnswer(detail, subtest) {
    if (!detail || typeof detail !== 'object') return false;
    const ua = detail.userAnswer !== undefined ? detail.userAnswer : detail.u;
    if (subtest === 'latin') {
      return !!getLatinAnswer(ua);
    }
    if (subtest === 'figures') {
      if (!ua || typeof ua !== 'object') return !isEmptyValue(ua);
      return !isEmptyValue(ua.m5) || !isEmptyValue(ua.m6);
    }
    if (ua && typeof ua === 'object') {
      return ['A', 'B', 'C', 'D'].some((k) => !isEmptyValue(ua[k]));
    }
    return !isEmptyValue(ua);
  }

  function classifyQuestionStatus(detail, subtest) {
    if (!detail || typeof detail !== 'object') return 'skipped';
    const isCorrect = typeof detail.isCorrect === 'boolean'
      ? detail.isCorrect
      : (typeof detail.c === 'boolean' ? detail.c : false);
    if (isCorrect) return 'correct';
    if (!hasUserAnswer(detail, subtest)) return 'skipped';
    return 'wrong';
  }

  function normalizeReviewItems(sub) {
    if (!sub || !Array.isArray(sub.details)) return [];
    return sub.details.map((d, idx) => {
      const subtest = detectItemSubtest(sub, d, idx);
      const status = classifyQuestionStatus(d, subtest);
      const attended = status === 'correct' || status === 'wrong';
      return {
        index: idx,
        questionNumber: idx + 1,
        subtest: subtest,
        status: status,
        attended: attended,
        moduleLabel: (String(sub.subtest || '').toLowerCase() === 'official' && sub.details.length === 60)
          ? (idx < 20 ? 'Module 1 · Figures' : (idx < 40 ? 'Module 2 · Math' : 'Module 3 · Latin'))
          : (subtest === 'figures' ? 'Figure Sequences' : (subtest === 'latin' ? 'Latin Squares' : 'Mathematic Equations')),
        detail: d
      };
    });
  }

  function computeAttemptSummary(sub) {
    const items = normalizeReviewItems(sub);
    if (items.length === 0) {
      return {
        hasDetails: false,
        total: (sub && (sub.rawTotal || sub.total || sub.questionCount)) || 0,
        attended: null,
        correct: (sub && typeof sub.rawScore === 'number') ? sub.rawScore : ((sub && typeof sub.score === 'number') ? sub.score : 0),
        wrong: null,
        skipped: null
      };
    }
    let attended = 0;
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    items.forEach((item) => {
      if (item.attended) attended++;
      if (item.status === 'correct') correct++;
      else if (item.status === 'wrong') wrong++;
      else skipped++;
    });
    return {
      hasDetails: true,
      total: items.length,
      attended: attended,
      correct: correct,
      wrong: wrong,
      skipped: skipped
    };
  }

  function filterQuestionItems(items, filter) {
    if (!Array.isArray(items)) return [];
    const f = String(filter || 'all').toLowerCase();
    if (f === 'mistakes' || f === 'wrong') return items.filter((it) => it.status === 'wrong');
    if (f === 'attended') return items.filter((it) => it.attended);
    if (f === 'correct') return items.filter((it) => it.status === 'correct');
    if (f === 'skipped') return items.filter((it) => it.status === 'skipped');
    return items;
  }

  /* ───── GLOBAL MODAL SCROLL LOCK ───── */
  let _scrollLockInitialized = false;
  let _touchStartY = 0;
  let _lastLockedState = false;
  let _observer = null;

  function isElementVisible(el) {
    if (!el || !el.classList) return false;
    if (el.classList.contains('hidden')) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    return true;
  }

  function hasOpenModal() {
    const overlays = document.querySelectorAll('.dmat-modal-overlay, .auth-modal-backdrop.active');
    for (let i = 0; i < overlays.length; i++) {
      if (isElementVisible(overlays[i])) return true;
    }
    return false;
  }

  function getActiveOverlay(target) {
    if (!target || typeof target.closest !== 'function') return null;
    const hit = target.closest('.dmat-modal-overlay, .auth-modal-backdrop.active');
    return (hit && isElementVisible(hit)) ? hit : null;
  }

  function findScrollableInside(target, boundary) {
    let el = target;
    while (el && el !== boundary && el !== document.body && el !== document.documentElement) {
      if (el.nodeType === 1) {
        const style = window.getComputedStyle(el);
        const overflowY = style.overflowY;
        const canScrollY = (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
          (el.scrollHeight > el.clientHeight + 1);
        if (canScrollY) return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function syncModalScrollLock() {
    if (typeof document === 'undefined' || !document.body) return;
    const shouldLock = hasOpenModal();
    if (shouldLock === _lastLockedState) return;
    _lastLockedState = shouldLock;

    if (shouldLock) {
      const scrollbarW = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
      document.documentElement.classList.add('portal-modal-open');
      document.body.classList.add('portal-modal-open');
      if (scrollbarW > 0) {
        document.body.style.paddingRight = scrollbarW + 'px';
      }
    } else {
      document.documentElement.classList.remove('portal-modal-open');
      document.body.classList.remove('portal-modal-open');
      document.body.style.paddingRight = '';
    }
  }

  function handleWheelLock(e) {
    if (!hasOpenModal()) return;
    const overlay = getActiveOverlay(e.target);
    if (!overlay) {
      e.preventDefault();
      return;
    }
    const scrollable = findScrollableInside(e.target, overlay);
    if (!scrollable) {
      e.preventDefault();
      return;
    }
    const delta = e.deltaY;
    if (delta === 0) return;
    const atTop = scrollable.scrollTop <= 0;
    const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
    if ((delta < 0 && atTop) || (delta > 0 && atBottom)) {
      e.preventDefault();
    }
  }

  function handleTouchStart(e) {
    if (e.touches && e.touches.length) {
      _touchStartY = e.touches[0].clientY;
    }
  }

  function handleTouchMove(e) {
    if (!hasOpenModal()) return;
    const overlay = getActiveOverlay(e.target);
    if (!overlay) {
      e.preventDefault();
      return;
    }
    const scrollable = findScrollableInside(e.target, overlay);
    if (!scrollable) {
      e.preventDefault();
      return;
    }
    if (!e.touches || !e.touches.length) return;
    const currentY = e.touches[0].clientY;
    const movingUp = currentY < _touchStartY; // scrolling down toward bottom
    const movingDown = currentY > _touchStartY; // scrolling up toward top
    const atTop = scrollable.scrollTop <= 0;
    const atBottom = scrollable.scrollTop + scrollable.clientHeight >= scrollable.scrollHeight - 1;
    if ((movingDown && atTop) || (movingUp && atBottom)) {
      e.preventDefault();
    }
  }

  function injectStyles() {
    if (typeof document === 'undefined' || document.getElementById('portal-sub-review-styles')) return;
    const style = document.createElement('style');
    style.id = 'portal-sub-review-styles';
    style.textContent = `
      html.portal-modal-open,
      body.portal-modal-open {
        overflow: hidden !important;
        overscroll-behavior: none !important;
      }
      .dmat-modal-overlay {
        overscroll-behavior: contain;
        overflow: hidden;
      }
      .dmat-modal-card {
        max-height: calc(100vh - 40px);
        max-height: calc(100dvh - 40px);
        display: flex;
        flex-direction: column;
      }
      .dmat-modal-card > .modal-header,
      .dmat-modal-card > .modal-footer {
        flex-shrink: 0;
      }
      .dmat-modal-card > .modal-body {
        overflow-y: auto;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        min-height: 0;
        flex: 1 1 auto;
      }
      .sub-table-wrap {
        overflow-y: auto;
        overflow-x: auto;
        overscroll-behavior: contain;
        -webkit-overflow-scrolling: touch;
        max-height: min(460px, calc(100dvh - 280px));
      }
      .sub-table tbody tr.sub-row-clickable {
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .sub-table tbody tr.sub-row-clickable:hover {
        background: rgba(255, 255, 255, 0.06);
      }
      .sub-attempt-mini {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
        font-size: 12px;
      }
      .sub-mini-pill {
        display: inline-flex;
        align-items: center;
        padding: 2px 8px;
        border-radius: 999px;
        font-weight: 700;
        font-size: 11px;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: rgba(255, 255, 255, 0.05);
        color: #e4e4e7;
        white-space: nowrap;
      }
      .sub-mini-pill.is-mistake {
        border-color: rgba(239, 68, 68, 0.35);
        background: rgba(239, 68, 68, 0.12);
        color: #fca5a5;
      }
      .sub-mini-pill.is-perfect {
        border-color: rgba(16, 185, 129, 0.35);
        background: rgba(16, 185, 129, 0.12);
        color: #6ee7b7;
      }
      .sub-review-btn {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        padding: 6px 12px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: #ffffff;
        color: #09090b;
        font-size: 11px;
        font-weight: 800;
        cursor: pointer;
        white-space: nowrap;
        transition: opacity 0.15s ease, transform 0.15s ease;
      }
      .sub-review-btn:hover {
        opacity: 0.9;
        transform: translateY(-1px);
      }

      /* Answer Sheet Review Modal */
      #modal-sub-review {
        z-index: 620;
      }
      #modal-sub-review .dmat-modal-card {
        max-width: 940px;
        width: 100%;
        background: #09090b;
        border: 1px solid rgba(255, 255, 255, 0.14);
      }
      .sr-summary-grid {
        display: grid;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 10px;
        margin-bottom: 14px;
      }
      .sr-stat {
        background: #111114;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 12px;
        padding: 10px 12px;
        text-align: center;
      }
      .sr-stat-val {
        font-size: 18px;
        font-weight: 900;
        color: #ffffff;
        line-height: 1.2;
      }
      .sr-stat-val.is-green { color: #34d399; }
      .sr-stat-val.is-red { color: #f87171; }
      .sr-stat-val.is-muted { color: #a1a1aa; }
      .sr-stat-lbl {
        margin-top: 3px;
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: #a1a1aa;
      }
      .sr-filter-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        margin-bottom: 14px;
        padding-bottom: 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      }
      .sr-filter-tab {
        padding: 7px 14px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.14);
        background: #141418;
        color: #d4d4d8;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .sr-filter-tab:hover {
        border-color: rgba(255, 255, 255, 0.35);
        color: #ffffff;
      }
      .sr-filter-tab.active {
        background: #ffffff;
        border-color: #ffffff;
        color: #09090b;
      }
      .sr-filter-tab.tab-mistakes.active {
        background: #ef4444;
        border-color: #ef4444;
        color: #ffffff;
      }
      .sr-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .sr-card {
        background: #111114;
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-left: 3px solid #71717a;
        border-radius: 12px;
        padding: 14px 16px;
      }
      .sr-card.status-correct { border-left-color: #10b981; }
      .sr-card.status-wrong { border-left-color: #ef4444; }
      .sr-card.status-skipped { border-left-color: #71717a; }
      .sr-card-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
        margin-bottom: 10px;
      }
      .sr-card-title {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
        font-size: 13px;
        font-weight: 800;
        color: #ffffff;
      }
      .sr-mod-tag {
        font-size: 11px;
        font-weight: 600;
        color: #a1a1aa;
        background: rgba(255, 255, 255, 0.06);
        padding: 2px 8px;
        border-radius: 6px;
      }
      .sr-badge {
        font-size: 10px;
        font-weight: 800;
        letter-spacing: 0.05em;
        text-transform: uppercase;
        padding: 3px 9px;
        border-radius: 999px;
      }
      .sr-badge.badge-correct {
        background: rgba(16, 185, 129, 0.15);
        color: #6ee7b7;
        border: 1px solid rgba(16, 185, 129, 0.35);
      }
      .sr-badge.badge-wrong {
        background: rgba(239, 68, 68, 0.15);
        color: #fca5a5;
        border: 1px solid rgba(239, 68, 68, 0.35);
      }
      .sr-badge.badge-skipped {
        background: rgba(161, 161, 170, 0.14);
        color: #d4d4d8;
        border: 1px solid rgba(161, 161, 170, 0.3);
      }
      .sr-eqs {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 13px;
        line-height: 1.55;
        color: #e4e4e7;
        background: #09090b;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
        padding: 10px 12px;
        margin-bottom: 10px;
      }
      .sr-ans-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 10px;
      }
      .sr-ans-box {
        background: #09090b;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 8px;
        padding: 9px 12px;
        font-size: 12.5px;
        color: #e4e4e7;
      }
      .sr-ans-box-lbl {
        font-size: 10px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #a1a1aa;
        margin-bottom: 5px;
      }
      .sr-var-row {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .sr-var-chip {
        display: inline-flex;
        align-items: center;
        padding: 3px 8px;
        border-radius: 6px;
        font-weight: 700;
        font-size: 12px;
        background: rgba(255, 255, 255, 0.06);
        color: #f4f4f5;
      }
      .sr-var-chip.ok {
        background: rgba(16, 185, 129, 0.14);
        color: #6ee7b7;
      }
      .sr-var-chip.bad {
        background: rgba(239, 68, 68, 0.14);
        color: #fca5a5;
      }
      .sr-var-chip.miss {
        background: rgba(161, 161, 170, 0.12);
        color: #a1a1aa;
      }
      .sr-explanation {
        margin-top: 10px;
        padding: 9px 12px;
        border-radius: 8px;
        background: rgba(255, 255, 255, 0.03);
        border-left: 2px solid rgba(255, 255, 255, 0.35);
        font-size: 12px;
        line-height: 1.5;
        color: #d4d4d8;
      }
      .sr-steps summary {
        cursor: pointer;
        font-size: 12px;
        font-weight: 700;
        color: #e4e4e7;
        margin-top: 8px;
      }
      .sr-steps ol {
        margin: 8px 0 0;
        padding-left: 18px;
        font-size: 12px;
        color: #d4d4d8;
        line-height: 1.5;
      }
      .sr-latin-layout {
        display: flex;
        gap: 16px;
        align-items: flex-start;
        flex-wrap: wrap;
      }
      .sr-latin-grid {
        border-collapse: collapse;
        background: #09090b;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 6px;
        overflow: hidden;
      }
      .sr-latin-grid th,
      .sr-latin-grid td {
        width: 28px;
        height: 28px;
        text-align: center;
        font-size: 12px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        color: #f4f4f5;
        font-weight: 700;
      }
      .sr-latin-grid th {
        background: #18181b;
        color: #a1a1aa;
        font-size: 11px;
      }
      .sr-latin-grid td.is-target {
        background: #ffffff;
        color: #09090b;
        font-weight: 900;
      }
      .sr-empty {
        text-align: center;
        padding: 36px 16px;
        color: #a1a1aa;
        font-size: 13px;
      }
      @media (max-width: 720px) {
        .sr-summary-grid {
          grid-template-columns: repeat(3, minmax(0, 1fr));
        }
        .sr-ans-grid {
          grid-template-columns: 1fr;
        }
        #modal-sub-review .dmat-modal-card {
          max-width: 100% !important;
          max-height: 92dvh;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function installScrollLock() {
    if (_scrollLockInitialized || typeof document === 'undefined') return;
    _scrollLockInitialized = true;
    injectStyles();

    const attach = () => {
      syncModalScrollLock();
      if (!_observer && document.body) {
        _observer = new MutationObserver(() => syncModalScrollLock());
        _observer.observe(document.body, {
          subtree: true,
          attributes: true,
          attributeFilter: ['class', 'style'],
          childList: true
        });
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', attach, { once: true });
    } else {
      attach();
    }

    document.addEventListener('wheel', handleWheelLock, { passive: false });
    document.addEventListener('touchstart', handleTouchStart, { passive: true });
    document.addEventListener('touchmove', handleTouchMove, { passive: false });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const reviewModal = document.getElementById('modal-sub-review');
        if (reviewModal && !reviewModal.classList.contains('hidden')) {
          close();
        }
      }
    });
  }

  /* ───── REVIEW MODAL UI ───── */
  let _activeSubmission = null;
  let _activeItems = [];
  let _activeFilter = 'all';

  function ensureModal() {
    if (typeof document === 'undefined') return null;
    let modal = document.getElementById('modal-sub-review');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'modal-sub-review';
    modal.className = 'dmat-modal-overlay hidden';
    modal.innerHTML = `
      <div class="dmat-modal-card modal-large" role="dialog" aria-modal="true" aria-labelledby="sr-modal-title">
        <div class="modal-header modal-header-flex">
          <div>
            <h3 id="sr-modal-title" style="margin:0;">Answer Sheet Review</h3>
            <span class="modal-sub" id="sr-modal-meta"></span>
          </div>
          <button type="button" class="modal-close-x" id="btn-close-sub-review" aria-label="Close review">✕</button>
        </div>
        <div class="modal-body" id="sr-modal-scroll" style="padding:18px 22px;">
          <div class="sr-summary-grid" id="sr-summary-grid"></div>
          <div class="sr-filter-bar" id="sr-filter-bar"></div>
          <div class="sr-list" id="sr-list"></div>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) close();
    });
    const closeBtn = document.getElementById('btn-close-sub-review');
    if (closeBtn) closeBtn.addEventListener('click', () => close());

    return modal;
  }

  function renderMathCardContent(item) {
    const d = item.detail || {};
    const ua = (d.userAnswer && typeof d.userAnswer === 'object') ? d.userAnswer : ((d.u && typeof d.u === 'object') ? d.u : {});
    const sol = (d.solution && typeof d.solution === 'object') ? d.solution : ((d.s && typeof d.s === 'object') ? d.s : {});
    const vars = ['A', 'B', 'C', 'D'].filter((k) => !isEmptyValue(sol[k]) || !isEmptyValue(ua[k]));
    const eqs = Array.isArray(d.equations) ? d.equations : [];
    const steps = Array.isArray(d.stepByStep) ? d.stepByStep : [];

    const userChips = vars.map((k) => {
      const raw = ua[k];
      if (isEmptyValue(raw)) {
        return `<span class="sr-var-chip miss">${k} = —</span>`;
      }
      const match = !isEmptyValue(sol[k]) && String(raw).trim() === String(sol[k]).trim();
      return `<span class="sr-var-chip ${match ? 'ok' : 'bad'}">${k} = ${escapeHtml(String(raw).trim())}</span>`;
    }).join('');

    const solChips = vars.map((k) => {
      return `<span class="sr-var-chip ok">${k} = ${isEmptyValue(sol[k]) ? '—' : escapeHtml(String(sol[k]).trim())}</span>`;
    }).join('');

    return `
      ${eqs.length ? `<div class="sr-eqs">${eqs.map((e) => `<div>${escapeHtml(e)}</div>`).join('')}</div>` : ''}
      <div class="sr-ans-grid">
        <div class="sr-ans-box">
          <div class="sr-ans-box-lbl">Your Answer</div>
          <div class="sr-var-row">${userChips || '<span class="sr-var-chip miss">Not attended</span>'}</div>
        </div>
        <div class="sr-ans-box">
          <div class="sr-ans-box-lbl">Correct Answer</div>
          <div class="sr-var-row">${solChips || '<span class="sr-var-chip miss">—</span>'}</div>
        </div>
      </div>
      ${steps.length ? `<details class="sr-steps"><summary>Step-by-step derivation</summary><ol>${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol></details>` : ''}
    `;
  }

  function renderFiguresCardContent(item) {
    const d = item.detail || {};
    const ua = (d.userAnswer && typeof d.userAnswer === 'object') ? d.userAnswer : ((d.u && typeof d.u === 'object') ? d.u : {});
    const sol = (d.solution && typeof d.solution === 'object') ? d.solution : ((d.s && typeof d.s === 'object') ? d.s : {});
    const m5User = isEmptyValue(ua.m5) ? '—' : String(ua.m5).trim();
    const m6User = isEmptyValue(ua.m6) ? '—' : String(ua.m6).trim();
    const m5Sol = isEmptyValue(sol.m5) ? '—' : String(sol.m5).trim();
    const m6Sol = isEmptyValue(sol.m6) ? '—' : String(sol.m6).trim();
    const m5Cls = isEmptyValue(ua.m5) ? 'miss' : (m5User === m5Sol ? 'ok' : 'bad');
    const m6Cls = isEmptyValue(ua.m6) ? 'miss' : (m6User === m6Sol ? 'ok' : 'bad');

    const seqArr = Array.isArray(d.matrices) && d.matrices.length ? d.matrices : (Array.isArray(d.sequence) ? d.sequence : []);
    const stripHtml = (typeof FiguresRender !== 'undefined' && typeof FiguresRender.renderFigureSequenceStrip === 'function' && seqArr.length > 0)
      ? `<div class="figures-sequence-strip" style="padding:10px; margin:0 0 10px; overflow-x:auto; background:#09090b; border:1px solid rgba(255,255,255,0.08); border-radius:8px;">
           ${FiguresRender.renderFigureSequenceStrip(d, ua, 56)}
         </div>`
      : '';

    return `
      ${stripHtml}
      <div class="sr-ans-grid">
        <div class="sr-ans-box">
          <div class="sr-ans-box-lbl">Your Answer</div>
          <div class="sr-var-row">
            <span class="sr-var-chip ${m5Cls}">M5 = ${m5User === '—' ? '—' : 'Option ' + escapeHtml(m5User)}</span>
            <span class="sr-var-chip ${m6Cls}">M6 = ${m6User === '—' ? '—' : 'Option ' + escapeHtml(m6User)}</span>
          </div>
        </div>
        <div class="sr-ans-box">
          <div class="sr-ans-box-lbl">Correct Answer</div>
          <div class="sr-var-row">
            <span class="sr-var-chip ok">M5 = ${m5Sol === '—' ? '—' : 'Option ' + escapeHtml(m5Sol)}</span>
            <span class="sr-var-chip ok">M6 = ${m6Sol === '—' ? '—' : 'Option ' + escapeHtml(m6Sol)}</span>
          </div>
        </div>
      </div>
      ${d.explanation ? `<div class="sr-explanation"><strong>Pattern Rule:</strong> ${escapeHtml(d.explanation)}</div>` : ''}
    `;
  }

  function renderLatinCardContent(item) {
    const d = item.detail || {};
    const colLabels = ['α', 'β', 'γ', 'δ', 'ε'];
    const ua = getLatinAnswer(d.userAnswer !== undefined ? d.userAnswer : d.u);
    const sol = getLatinAnswer(d.solution !== undefined ? d.solution : d.s);
    const userCls = !ua ? 'miss' : (item.status === 'correct' ? 'ok' : 'bad');

    const tObj = d.target;
    const tRow = tObj ? (Array.isArray(tObj) ? tObj[0] : tObj.row) : -1;
    const tCol = tObj ? (Array.isArray(tObj) ? tObj[1] : tObj.col) : -1;
    const targetLabel = (tRow >= 0 && tCol >= 0 && colLabels[tCol]) ? `Row ${tRow + 1}, Col ${colLabels[tCol]}` : '';

    let gridHtml = '';
    if (Array.isArray(d.grid) && d.grid.length > 0) {
      gridHtml = `<table class="sr-latin-grid"><thead><tr><th></th>${colLabels.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>`;
      for (let r = 0; r < d.grid.length; r++) {
        gridHtml += `<tr><th>${r + 1}</th>`;
        for (let c = 0; c < 5; c++) {
          const val = (d.grid[r] && d.grid[r][c]) ? d.grid[r][c] : '';
          if (r === tRow && c === tCol) {
            gridHtml += `<td class="is-target">${sol ? escapeHtml(sol) : '?'}</td>`;
          } else {
            gridHtml += `<td>${escapeHtml(val)}</td>`;
          }
        }
        gridHtml += `</tr>`;
      }
      gridHtml += `</tbody></table>`;
    }

    return `
      <div class="sr-latin-layout">
        ${gridHtml ? `<div>${gridHtml}</div>` : ''}
        <div style="flex:1; min-width:220px;">
          ${targetLabel ? `<div style="font-size:11px; color:#a1a1aa; margin-bottom:8px;">Target Cell: <strong style="color:#ffffff;">${escapeHtml(targetLabel)}</strong></div>` : ''}
          <div class="sr-ans-grid">
            <div class="sr-ans-box">
              <div class="sr-ans-box-lbl">Your Answer</div>
              <div class="sr-var-row"><span class="sr-var-chip ${userCls}">${ua ? '? = ' + escapeHtml(ua) : 'Not attended'}</span></div>
            </div>
            <div class="sr-ans-box">
              <div class="sr-ans-box-lbl">Correct Answer</div>
              <div class="sr-var-row"><span class="sr-var-chip ok">${sol ? '? = ' + escapeHtml(sol) : '—'}</span></div>
            </div>
          </div>
          ${d.explanation ? `<div class="sr-explanation"><strong>Deduction Logic:</strong> ${escapeHtml(d.explanation)}</div>` : ''}
        </div>
      </div>
    `;
  }

  function renderReviewBody() {
    const summaryEl = document.getElementById('sr-summary-grid');
    const filterEl = document.getElementById('sr-filter-bar');
    const listEl = document.getElementById('sr-list');
    if (!summaryEl || !filterEl || !listEl || !_activeSubmission) return;

    const summary = computeAttemptSummary(_activeSubmission);
    const pct = _activeSubmission.percentage !== undefined
      ? _activeSubmission.percentage
      : (summary.total ? Math.round((_activeSubmission.score / summary.total) * 100) : 0);

    summaryEl.innerHTML = `
      <div class="sr-stat">
        <div class="sr-stat-val">${_activeSubmission.score} / ${_activeSubmission.total}</div>
        <div class="sr-stat-lbl">Score (${pct}%)</div>
      </div>
      <div class="sr-stat">
        <div class="sr-stat-val">${summary.hasDetails ? summary.attended : '—'}</div>
        <div class="sr-stat-lbl">Attended</div>
      </div>
      <div class="sr-stat">
        <div class="sr-stat-val is-green">${summary.hasDetails ? summary.correct : '—'}</div>
        <div class="sr-stat-lbl">Correct</div>
      </div>
      <div class="sr-stat">
        <div class="sr-stat-val is-red">${summary.hasDetails ? summary.wrong : '—'}</div>
        <div class="sr-stat-lbl">Mistakes</div>
      </div>
      <div class="sr-stat">
        <div class="sr-stat-val is-muted">${summary.hasDetails ? summary.skipped : '—'}</div>
        <div class="sr-stat-lbl">Skipped</div>
      </div>
    `;

    if (!summary.hasDetails) {
      filterEl.innerHTML = '';
      listEl.innerHTML = `<div class="sr-empty">No question-by-question breakdown was saved for this attempt.</div>`;
      return;
    }

    const tabs = [
      { key: 'all', label: `All (${summary.total})` },
      { key: 'mistakes', label: `Mistakes (${summary.wrong})`, cls: 'tab-mistakes' },
      { key: 'attended', label: `Attended (${summary.attended})` },
      { key: 'correct', label: `Correct (${summary.correct})` },
      { key: 'skipped', label: `Skipped (${summary.skipped})` }
    ];

    filterEl.innerHTML = tabs.map((t) => `
      <button type="button" class="sr-filter-tab ${t.cls || ''} ${_activeFilter === t.key ? 'active' : ''}" data-sr-filter="${t.key}">
        ${escapeHtml(t.label)}
      </button>
    `).join('');

    filterEl.querySelectorAll('[data-sr-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        _activeFilter = btn.getAttribute('data-sr-filter') || 'all';
        renderReviewBody();
        const scroller = document.getElementById('sr-modal-scroll');
        if (scroller) scroller.scrollTop = 0;
      });
    });

    const visible = filterQuestionItems(_activeItems, _activeFilter);
    if (visible.length === 0) {
      const emptyMsg = _activeFilter === 'mistakes'
        ? 'Zero mistakes in this test! Great job.'
        : (_activeFilter === 'skipped'
          ? 'You attended every question in this test!'
          : 'No questions match this filter.');
      listEl.innerHTML = `<div class="sr-empty">${escapeHtml(emptyMsg)}</div>`;
      return;
    }

    listEl.innerHTML = visible.map((item) => {
      const badgeLabel = item.status === 'correct' ? 'Correct' : (item.status === 'wrong' ? 'Mistake' : 'Skipped');
      const bodyHtml = item.subtest === 'figures'
        ? renderFiguresCardContent(item)
        : (item.subtest === 'latin' ? renderLatinCardContent(item) : renderMathCardContent(item));
      return `
        <div class="sr-card status-${item.status}">
          <div class="sr-card-head">
            <div class="sr-card-title">
              <span>Question ${item.questionNumber}</span>
              <span class="sr-mod-tag">${escapeHtml(item.moduleLabel)}</span>
            </div>
            <span class="sr-badge badge-${item.status}">${badgeLabel}</span>
          </div>
          ${bodyHtml}
        </div>
      `;
    }).join('');
  }

  function open(submission, initialFilter) {
    if (!submission) return;
    let item = submission;
    if (typeof CloudSync !== 'undefined' && typeof CloudSync.enrichSubmissionDetails === 'function') {
      try {
        item = CloudSync.enrichSubmissionDetails(submission);
      } catch (e) {}
    }

    _activeSubmission = item;
    _activeItems = normalizeReviewItems(item);
    _activeFilter = initialFilter || 'all';

    const modal = ensureModal();
    if (!modal) return;

    const titleEl = document.getElementById('sr-modal-title');
    const metaEl = document.getElementById('sr-modal-meta');
    if (titleEl) titleEl.textContent = `${item.difficulty || 'Test'} – Answer Sheet`;
    if (metaEl) {
      metaEl.textContent = [
        item.timeTakenFormatted ? `Time: ${item.timeTakenFormatted}` : '',
        item.submittedAt ? `Date: ${item.submittedAt}` : '',
        item.status ? item.status : ''
      ].filter(Boolean).join(' · ');
    }

    renderReviewBody();
    modal.classList.remove('hidden');
    const scroller = document.getElementById('sr-modal-scroll');
    if (scroller) scroller.scrollTop = 0;
    syncModalScrollLock();
  }

  function close() {
    const modal = document.getElementById('modal-sub-review');
    if (modal) modal.classList.add('hidden');
    syncModalScrollLock();
  }

  function renderSummaryCellHtml(sub) {
    const summary = computeAttemptSummary(sub);
    if (!summary.hasDetails) {
      return '<span style="color:var(--t-45); font-size:11px;">—</span>';
    }
    const mistakeCls = summary.wrong > 0 ? 'is-mistake' : (summary.skipped === 0 ? 'is-perfect' : '');
    return `
      <div class="sub-attempt-mini">
        <span class="sub-mini-pill">${summary.attended}/${summary.total} attended</span>
        <span class="sub-mini-pill ${mistakeCls}">${summary.wrong} ${summary.wrong === 1 ? 'mistake' : 'mistakes'}</span>
      </div>
    `;
  }

  function init() {
    installScrollLock();
  }

  return {
    isEmptyValue,
    detectItemSubtest,
    hasUserAnswer,
    classifyQuestionStatus,
    normalizeReviewItems,
    computeAttemptSummary,
    filterQuestionItems,
    renderSummaryCellHtml,
    syncModalScrollLock,
    open,
    close,
    init
  };
});
