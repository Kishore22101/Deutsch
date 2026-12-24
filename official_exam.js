// official_exam.js — Official dMAT Exam Pattern (Modules 1–3: Figures, Math, Latin · 20Q each · 25m each · 200 Marks)
(() => {
  'use strict';

  const SESSION_KEY = 'dmat_official_session';
  const MODULE_SECONDS = 25 * 60;

  const MODULES = [
    { key: 'figures', title: 'Figure Sequences', short: 'Figures' },
    { key: 'math', title: 'Mathematic Equations', short: 'Math' },
    { key: 'latin', title: 'Latin Squares', short: 'Latin' }
  ];

  const state = {
    view: 'overview',
    candidateName: '',
    currentModuleIdx: 0,
    moduleQuestions: [[], [], []],
    moduleAnswers: [{}, {}, {}],
    moduleFlagged: [new Set(), new Set(), new Set()],
    moduleResults: [null, null, null],
    currentIndex: 0,
    timerTotalSeconds: MODULE_SECONDS,
    timerRemainingSeconds: MODULE_SECONDS,
    timerInterval: null,
    examStartEpoch: null,
    warned5Min: false,
    warned1Min: false,
    isExamSubmitted: false,
    activeResultTab: 0
  };

  let dom = {};
  let _timerAudioCtx = null;

  function cacheDom() {
    dom = {
      viewOverview: document.getElementById('view-overview'),
      viewExam: document.getElementById('view-exam'),
      viewTransition: document.getElementById('view-transition'),
      viewResults: document.getElementById('view-results'),

      btnStartOfficial: document.getElementById('btn-start-official'),
      modalName: document.getElementById('modal-candidate-name'),
      inputName: document.getElementById('input-candidate-name'),
      btnCancelStart: document.getElementById('btn-cancel-start'),
      btnConfirmStart: document.getElementById('btn-confirm-start'),

      examTitle: document.getElementById('exam-title'),
      examCandidateName: document.getElementById('exam-candidate-name'),
      examTimer: document.getElementById('exam-timer'),
      examTimerProgress: document.getElementById('exam-timer-progress'),
      btnSubmitSection: document.getElementById('btn-submit-section'),
      btnSubmitSectionText: document.getElementById('btn-submit-section-text'),

      qPalette: document.getElementById('q-palette'),
      qStageSub: document.getElementById('q-stage-sub'),
      qCurrentNumber: document.getElementById('q-current-number'),
      qStageInstruction: document.getElementById('q-stage-instruction'),
      btnFlagQ: document.getElementById('btn-flag-q'),
      qDynamicBody: document.getElementById('q-dynamic-body'),
      btnPrevQ: document.getElementById('btn-prev-q'),
      btnNextQ: document.getElementById('btn-next-q'),

      transBadge: document.getElementById('trans-badge'),
      transTitle: document.getElementById('trans-title'),
      transDesc: document.getElementById('trans-desc'),
      btnStartNextModule: document.getElementById('btn-start-next-module'),
      btnStartNextText: document.getElementById('btn-start-next-text'),

      resCandidate: document.getElementById('res-candidate-name'),
      resScaledMarks: document.getElementById('res-scaled-marks'),
      resRawScore: document.getElementById('res-raw-score'),
      resPercent: document.getElementById('res-percent'),
      resTimeTaken: document.getElementById('res-time-taken'),
      resModuleCards: document.getElementById('res-module-cards'),
      resModuleTabs: document.getElementById('res-module-tabs'),
      resBreakdownList: document.getElementById('res-breakdown-list'),
      btnRetakeOfficial: document.getElementById('btn-retake-official'),
      subCountBadge: document.getElementById('sub-count-badge'),
      btnNavSubmissions: document.getElementById('btn-nav-submissions'),
      modalSubmissions: document.getElementById('modal-submissions'),
      btnCloseSubmissions: document.getElementById('btn-close-submissions'),
      subSearchInput: document.getElementById('sub-search-input'),
      btnExportCsv: document.getElementById('btn-export-csv'),
      submissionsTableBody: document.getElementById('submissions-table-body'),
      submissionsEmptyState: document.getElementById('submissions-empty-state')
    };
  }

  function updateTopbarOffset() {
    const hdr = document.querySelector('.site-header');
    if (hdr) document.documentElement.style.setProperty('--exam-topbar-top', (hdr.offsetHeight + 3) + 'px');
  }

  function init() {
    cacheDom();
    bindEvents();
    updateTopbarOffset();
    window.addEventListener('resize', updateTopbarOffset);
    document.addEventListener('pointerdown', unlockTimerAudio, { once: true });
    renderSubmissionsCount();
    document.addEventListener('portal:auth-change', () => {
      renderSubmissionsCount();
      if (dom.modalSubmissions && !dom.modalSubmissions.classList.contains('hidden')) {
        renderSubmissionsTable();
      }
    });
    if (!checkPersistentSession()) showView('overview');
    if (typeof CloudSync !== 'undefined' && CloudSync.fetchRemoteSubmissions) {
      CloudSync.fetchRemoteSubmissions().then(() => {
        renderSubmissionsCount();
        if (dom.modalSubmissions && !dom.modalSubmissions.classList.contains('hidden')) {
          renderSubmissionsTable();
        }
      }).catch(() => {});
      if (CloudSync.subscribeRealTime) {
        CloudSync.subscribeRealTime(() => {
          renderSubmissionsCount();
          if (dom.modalSubmissions && !dom.modalSubmissions.classList.contains('hidden')) {
            renderSubmissionsTable();
          }
        });
      }
    }
  }

  function bindEvents() {
    window.addEventListener('beforeunload', (e) => {
      if (state.view === 'exam' && !state.isExamSubmitted) {
        saveExamSession();
        e.preventDefault();
        e.returnValue = 'Your official exam is in progress.';
        return e.returnValue;
      }
    });

    window.addEventListener('pagehide', () => {
      if (state.view === 'exam' && !state.isExamSubmitted) saveExamSession();
    });

    document.addEventListener('visibilitychange', () => {
      if (state.view === 'exam' && !state.isExamSubmitted) {
        if (document.hidden) saveExamSession();
        else handleTimerTick();
      }
    });

    window.addEventListener('focus', () => {
      if (state.view === 'exam' && !state.isExamSubmitted) handleTimerTick();
    });

    document.querySelectorAll('.site-header a').forEach(link => {
      link.addEventListener('click', (e) => {
        if (state.view === 'exam' && !state.isExamSubmitted) {
          if (confirm('Your Official Exam is in progress. Press OK to submit and leave, or Cancel to continue your test.')) {
            finalizeOfficialExam('Auto-Submitted (Exited/Refreshed)');
          } else {
            e.preventDefault();
          }
        }
      });
    });

    if (dom.btnStartOfficial) dom.btnStartOfficial.addEventListener('click', openStartModal);
    if (dom.btnCancelStart) dom.btnCancelStart.addEventListener('click', () => dom.modalName && dom.modalName.classList.add('hidden'));
    if (dom.btnConfirmStart) dom.btnConfirmStart.addEventListener('click', confirmStartOfficial);
    if (dom.inputName) {
      dom.inputName.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') confirmStartOfficial();
      });
    }

    if (dom.btnPrevQ) dom.btnPrevQ.addEventListener('click', () => goToQuestion(state.currentIndex - 1));
    if (dom.btnNextQ) dom.btnNextQ.addEventListener('click', () => goToQuestion(state.currentIndex + 1));
    if (dom.btnFlagQ) dom.btnFlagQ.addEventListener('click', toggleFlagCurrent);
    if (dom.btnSubmitSection) dom.btnSubmitSection.addEventListener('click', handleManualSectionSubmit);
    if (dom.btnStartNextModule) dom.btnStartNextModule.addEventListener('click', startNextModuleFromTransition);
    if (dom.btnRetakeOfficial) dom.btnRetakeOfficial.addEventListener('click', openStartModal);
    window.openPortalSubmissions = openSubmissionsModal;
    if (dom.btnNavSubmissions) dom.btnNavSubmissions.addEventListener('click', openSubmissionsModal);
    if (dom.btnCloseSubmissions) dom.btnCloseSubmissions.addEventListener('click', closeSubmissionsModal);
    if (dom.subSearchInput) dom.subSearchInput.addEventListener('input', renderSubmissionsTable);
    if (dom.btnExportCsv) dom.btnExportCsv.addEventListener('click', exportSubmissionsCsv);

    if (dom.resModuleTabs) {
      dom.resModuleTabs.querySelectorAll('.res-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeResultTab = parseInt(btn.getAttribute('data-mod'), 10) || 0;
          dom.resModuleTabs.querySelectorAll('.res-tab-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          renderBreakdownForTab(state.activeResultTab);
        });
      });
    }
  }

  function showView(name) {
    state.view = name;
    [dom.viewOverview, dom.viewExam, dom.viewTransition, dom.viewResults].forEach(v => v && v.classList.add('hidden'));
    if (name === 'overview' && dom.viewOverview) dom.viewOverview.classList.remove('hidden');
    if (name === 'exam' && dom.viewExam) dom.viewExam.classList.remove('hidden');
    if (name === 'transition' && dom.viewTransition) dom.viewTransition.classList.remove('hidden');
    if (name === 'results' && dom.viewResults) dom.viewResults.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function shuffleArray(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function sampleTrack(dataObj, trackPrefix, count, subtest) {
    const pool = [];
    if (!dataObj) return pool;
    for (let i = 1; i <= 5; i++) {
      const key = `${trackPrefix}_t${i}`;
      const list = Array.isArray(dataObj[key]) ? dataObj[key] : [];
      list.forEach((q, idx) => {
        pool.push({
          ...q,
          subtest,
          setKey: key,
          origIndex: idx,
          origQNum: q.qNum || q.id || (idx + 1),
          ref: `${key}[${idx}]`
        });
      });
    }
    return shuffleArray(pool).slice(0, count);
  }

  function generateSimulationQuestions(modKey) {
    const dataObj = modKey === 'figures'
      ? (typeof FIGURES_DATA !== 'undefined' ? FIGURES_DATA : null)
      : (modKey === 'math'
        ? (typeof DMAT_DATA !== 'undefined' ? DMAT_DATA : null)
        : (typeof LATIN_DATA !== 'undefined' ? LATIN_DATA : null));

    const easy = sampleTrack(dataObj, 'easy', 5, modKey);
    const med = sampleTrack(dataObj, 'medium', 5, modKey);
    const hard = sampleTrack(dataObj, 'hard', 10, modKey);
    return shuffleArray([...easy, ...med, ...hard]).map((q, idx) => ({
      ...q,
      id: idx + 1,
      qNum: idx + 1
    }));
  }

  function openStartModal() {
    if (dom.inputName) {
      let prefill = localStorage.getItem('dmat_last_candidate') || '';
      if (typeof AuthManager !== 'undefined' && AuthManager.getUser) {
        const u = AuthManager.getUser();
        if (u && u.name) prefill = u.name;
      }
      dom.inputName.value = prefill;
    }
    if (dom.modalName) dom.modalName.classList.remove('hidden');
    if (dom.inputName) dom.inputName.focus();
  }

  function confirmStartOfficial() {
    const name = (dom.inputName ? dom.inputName.value : '').trim();
    if (!name) {
      alert('Please enter your full name to start the Official Exam.');
      if (dom.inputName) dom.inputName.focus();
      return;
    }
    localStorage.setItem('dmat_last_candidate', name);
    if (dom.modalName) dom.modalName.classList.add('hidden');

    state.candidateName = name;
    state.isExamSubmitted = false;
    state.currentModuleIdx = 0;
    state.moduleQuestions = [
      generateSimulationQuestions('figures'),
      generateSimulationQuestions('math'),
      generateSimulationQuestions('latin')
    ];
    state.moduleAnswers = [{}, {}, {}];
    state.moduleFlagged = [new Set(), new Set(), new Set()];
    state.moduleResults = [null, null, null];

    const genModal = document.getElementById('modal-generating-questions');
    const genFill = document.getElementById('gen-progress-fill');
    const genCount = document.getElementById('gen-countdown');
    if (genModal && genFill && genCount) {
      genModal.classList.remove('hidden');
      genFill.style.transition = 'none';
      genFill.style.width = '0%';
      void genFill.offsetWidth;
      genFill.style.transition = 'width 5s linear';
      genFill.style.width = '100%';
      let sec = 5;
      genCount.textContent = `Starting in ${sec}s...`;
      const genTimer = setInterval(() => {
        sec--;
        if (sec > 0) {
          genCount.textContent = `Starting in ${sec}s...`;
        } else {
          clearInterval(genTimer);
          genModal.classList.add('hidden');
          startModule(0);
        }
      }, 1000);
    } else {
      startModule(0);
    }
  }

  function startModule(modIdx) {
    state.currentModuleIdx = modIdx;
    state.currentIndex = 0;
    state.timerTotalSeconds = MODULE_SECONDS;
    state.timerRemainingSeconds = MODULE_SECONDS;
    state.examStartEpoch = Date.now();
    state.warned5Min = false;
    state.warned1Min = false;

    const mod = MODULES[modIdx];
    if (dom.examTitle) dom.examTitle.textContent = `Module ${modIdx + 1} of 3 · ${mod.title}`;
    if (dom.examCandidateName) dom.examCandidateName.textContent = state.candidateName;
    if (dom.btnSubmitSectionText) {
      dom.btnSubmitSectionText.textContent = modIdx < 2 ? `Finish Module ${modIdx + 1}` : 'Finish & Submit Official Exam';
    }

    if (state.timerInterval) clearInterval(state.timerInterval);
    updateTimerDisplay();
    state.timerInterval = setInterval(handleTimerTick, 1000);

    saveExamSession();
    renderPalette();
    loadQuestion(0);
    showView('exam');
  }

  function saveExamSession() {
    if (state.view !== 'exam' || state.isExamSubmitted || !state.examStartEpoch) return;
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify({
        candidateName: state.candidateName,
        currentModuleIdx: state.currentModuleIdx,
        moduleQuestions: state.moduleQuestions,
        moduleAnswers: state.moduleAnswers,
        moduleFlagged: state.moduleFlagged.map(s => Array.from(s)),
        moduleResults: state.moduleResults,
        currentIndex: state.currentIndex,
        totalSeconds: state.timerTotalSeconds,
        startEpoch: state.examStartEpoch
      }));
    } catch (e) {}
  }

  function checkPersistentSession() {
    try {
      const sess = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (!sess || state.isExamSubmitted) return false;
      state.candidateName = sess.candidateName || '';
      state.currentModuleIdx = sess.currentModuleIdx || 0;
      state.moduleQuestions = sess.moduleQuestions || [[], [], []];
      state.moduleAnswers = sess.moduleAnswers || [{}, {}, {}];
      state.moduleFlagged = (sess.moduleFlagged || [[], [], []]).map(arr => new Set(arr));
      state.moduleResults = sess.moduleResults || [null, null, null];
      state.currentIndex = sess.currentIndex || 0;
      state.timerTotalSeconds = sess.totalSeconds || MODULE_SECONDS;
      state.examStartEpoch = sess.startEpoch || Date.now();

      const elapsed = Math.floor((Date.now() - state.examStartEpoch) / 1000);
      const remaining = Math.max(0, state.timerTotalSeconds - elapsed);
      state.timerRemainingSeconds = remaining;
      state.warned5Min = remaining <= 300;
      state.warned1Min = remaining <= 60;

      if (remaining <= 0) {
        completeCurrentModule('Timed Out (Away)');
        return true;
      }

      if (confirm('Your Official Exam is in progress. Press OK to submit now, or Cancel to continue with your remaining time.')) {
        finalizeOfficialExam('Auto-Submitted (Exited/Refreshed)');
        return true;
      }

      const mod = MODULES[state.currentModuleIdx];
      if (dom.examTitle) dom.examTitle.textContent = `Module ${state.currentModuleIdx + 1} of 3 · ${mod.title}`;
      if (dom.examCandidateName) dom.examCandidateName.textContent = state.candidateName;
      if (dom.btnSubmitSectionText) {
        dom.btnSubmitSectionText.textContent = state.currentModuleIdx < 2 ? `Finish Module ${state.currentModuleIdx + 1}` : 'Finish & Submit Official Exam';
      }
      if (state.timerInterval) clearInterval(state.timerInterval);
      updateTimerDisplay();
      state.timerInterval = setInterval(handleTimerTick, 1000);
      renderPalette();
      loadQuestion(state.currentIndex);
      showView('exam');
      return true;
    } catch (e) {}
    return false;
  }

  function unlockTimerAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_timerAudioCtx) _timerAudioCtx = new AC();
      if (_timerAudioCtx.state === 'suspended') _timerAudioCtx.resume().catch(() => {});
    } catch (e) {}
  }

  function playTimerAlertSound(kind) {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(
          kind === '1min'
            ? [200, 100, 200, 500, 200, 100, 200, 500, 200, 100, 200, 500, 200, 100, 200, 500, 200, 100, 200, 500, 200, 100, 200]
            : [250, 750, 250, 750, 250]
        );
      }
    } catch (e) {}
    try {
      unlockTimerAudio();
      if (!_timerAudioCtx) return;
      const ctx = _timerAudioCtx;
      const now = ctx.currentTime;
      const tones = [];
      if (kind === '1min') {
        for (let i = 0; i < 6; i++) {
          const base = i * 1.0;
          tones.push({ freq: 880, start: base, dur: 0.14 });
          tones.push({ freq: 880, start: base + 0.2, dur: 0.14 });
          tones.push({ freq: 1046.5, start: base + 0.4, dur: 0.32 });
        }
      } else {
        for (let i = 0; i < 3; i++) {
          const base = i * 1.0;
          tones.push({ freq: 659.25, start: base, dur: 0.22 });
          tones.push({ freq: 880, start: base + 0.28, dur: 0.42 });
        }
      }
      tones.forEach(t => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(t.freq, now + t.start);
        gain.gain.setValueAtTime(0.001, now + t.start);
        gain.gain.exponentialRampToValueAtTime(0.28, now + t.start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + t.start + t.dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + t.start);
        osc.stop(now + t.start + t.dur + 0.02);
      });
    } catch (e) {}
  }

  function handleTimerTick() {
    if (state.isExamSubmitted || !state.examStartEpoch) return;
    saveExamSession();
    const prev = state.timerRemainingSeconds;
    const elapsed = Math.floor((Date.now() - state.examStartEpoch) / 1000);
    state.timerRemainingSeconds = Math.max(0, state.timerTotalSeconds - elapsed);
    if (!state.warned5Min && prev > 300 && state.timerRemainingSeconds <= 300 && state.timerRemainingSeconds > 60) {
      state.warned5Min = true;
      playTimerAlertSound('5min');
    }
    if (!state.warned1Min && prev > 60 && state.timerRemainingSeconds <= 60 && state.timerRemainingSeconds > 0) {
      state.warned1Min = true;
      playTimerAlertSound('1min');
    }
    if (state.timerRemainingSeconds <= 0) {
      state.timerRemainingSeconds = 0;
      updateTimerDisplay();
      clearInterval(state.timerInterval);
      alert(`Time is up for Module ${state.currentModuleIdx + 1}!`);
      completeCurrentModule('Timed Out');
      return;
    }
    updateTimerDisplay();
  }

  function updateTimerDisplay() {
    const m = Math.floor(state.timerRemainingSeconds / 60);
    const s = state.timerRemainingSeconds % 60;
    if (dom.examTimer) dom.examTimer.textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    const pct = ((state.timerTotalSeconds - state.timerRemainingSeconds) / state.timerTotalSeconds) * 100;
    if (dom.examTimerProgress) dom.examTimerProgress.style.width = `${pct}%`;
  }

  function renderPalette() {
    if (!dom.qPalette) return;
    dom.qPalette.innerHTML = '';
    const qs = state.moduleQuestions[state.currentModuleIdx] || [];
    qs.forEach((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-btn';
      btn.textContent = idx + 1;
      btn.addEventListener('click', () => goToQuestion(idx));
      dom.qPalette.appendChild(btn);
    });
    updateAllPaletteItems();
  }

  function getAnswerStatus(modKey, q, ans) {
    if (!ans) return 'none';
    if (modKey === 'figures') {
      if (ans.m5 && ans.m6) return 'full';
      if (ans.m5 || ans.m6) return 'partial';
      return 'none';
    }
    if (modKey === 'math') {
      const sol = q.solution || {};
      const keys = ['A', 'B'];
      if (sol.C !== undefined) keys.push('C');
      if (sol.D !== undefined) keys.push('D');
      const filled = keys.filter(k => ans[k] !== undefined && ans[k] !== '' && ans[k] !== null).length;
      if (filled === keys.length) return 'full';
      if (filled > 0) return 'partial';
      return 'none';
    }
    return ans ? 'full' : 'none';
  }

  function updateAllPaletteItems() {
    if (!dom.qPalette) return;
    const modIdx = state.currentModuleIdx;
    const modKey = MODULES[modIdx].key;
    const qs = state.moduleQuestions[modIdx] || [];
    const answers = state.moduleAnswers[modIdx] || {};
    const flagged = state.moduleFlagged[modIdx];
    const btns = dom.qPalette.querySelectorAll('.palette-btn');
    btns.forEach((btn, idx) => {
      const q = qs[idx];
      if (!q) return;
      btn.className = 'palette-btn';
      if (idx === state.currentIndex) btn.classList.add('current');
      const st = getAnswerStatus(modKey, q, answers[q.id]);
      if (st === 'full') btn.classList.add('answered');
      else if (st === 'partial') btn.classList.add('partial');
      if (flagged.has(q.id)) btn.classList.add('flagged');
    });
  }

  function goToQuestion(idx) {
    const qs = state.moduleQuestions[state.currentModuleIdx] || [];
    if (idx < 0 || idx >= qs.length) return;
    state.currentIndex = idx;
    loadQuestion(idx);
  }

  function toggleFlagCurrent() {
    const modIdx = state.currentModuleIdx;
    const q = state.moduleQuestions[modIdx][state.currentIndex];
    if (!q) return;
    if (state.moduleFlagged[modIdx].has(q.id)) state.moduleFlagged[modIdx].delete(q.id);
    else state.moduleFlagged[modIdx].add(q.id);
    loadQuestion(state.currentIndex);
  }

  function loadQuestion(idx) {
    state.currentIndex = idx;
    const modIdx = state.currentModuleIdx;
    const mod = MODULES[modIdx];
    const qs = state.moduleQuestions[modIdx] || [];
    const q = qs[idx];
    if (!q) return;

    if (dom.qStageSub) dom.qStageSub.textContent = `MODULE ${modIdx + 1} OF 3 · ${mod.title.toUpperCase()}`;
    if (dom.qCurrentNumber) dom.qCurrentNumber.textContent = `Question ${idx + 1} of ${qs.length}`;
    if (dom.qStageInstruction) {
      dom.qStageInstruction.textContent = mod.key === 'figures'
        ? 'Study Matrices 1–4, then choose the correct option for Matrix 5 and for Matrix 6. Both options must be correct to score the point.'
        : (mod.key === 'math'
          ? 'Solve the system. Every letter is a whole number from 1 to 20; there is exactly one solution.'
          : 'Each letter from A to E appears at most once in each row and column. Choose the letter from the response row (A–E) that belongs in the highlighted ? cell.');
    }
    if (dom.btnPrevQ) dom.btnPrevQ.disabled = idx === 0;
    if (dom.btnNextQ) dom.btnNextQ.disabled = idx === qs.length - 1;

    if (dom.btnFlagQ) {
      const isFlagged = state.moduleFlagged[modIdx].has(q.id);
      dom.btnFlagQ.classList.toggle('flagged-active', isFlagged);
      dom.btnFlagQ.querySelector('span').textContent = isFlagged ? 'Flagged' : 'Flag for Review';
    }

    if (mod.key === 'figures') renderFigureQuestion(q);
    else if (mod.key === 'math') renderMathQuestion(q);
    else renderLatinQuestion(q);

    updateAllPaletteItems();
  }

  function renderFigureQuestion(q) {
    const modIdx = state.currentModuleIdx;
    const ans = state.moduleAnswers[modIdx][q.id] || {};
    const stripHtml = typeof FiguresRender !== 'undefined'
      ? FiguresRender.renderFigureSequenceStrip(q, ans, 88)
      : '';
    const m5Cards = (q.optionsM5 || []).map((opt, i) =>
      FiguresRender.renderOptionCard(opt, i + 1, parseInt(ans.m5, 10) === i + 1, 76)
    ).join('');
    const m6Cards = (q.optionsM6 || []).map((opt, i) =>
      FiguresRender.renderOptionCard(opt, i + 1, parseInt(ans.m6, 10) === i + 1, 76)
    ).join('');

    dom.qDynamicBody.innerHTML = `
      <div class="figures-stage-wrap">
        <div class="figures-sequence-strip">${stripHtml}</div>
      </div>
      <div class="figures-options-grid">
        <div class="figures-opt-col">
          <div class="figures-opt-col-head">
            <h4>Options for Matrix 5</h4>
            <span class="opt-hint">Choose 1, 2, or 3</span>
          </div>
          <div class="figures-opts-list" id="off-m5-cards">${m5Cards}</div>
        </div>
        <div class="figures-opt-col">
          <div class="figures-opt-col-head">
            <h4>Options for Matrix 6</h4>
            <span class="opt-hint">Choose 1, 2, or 3</span>
          </div>
          <div class="figures-opts-list" id="off-m6-cards">${m6Cards}</div>
        </div>
      </div>
    `;

    dom.qDynamicBody.querySelectorAll('#off-m5-cards .figure-opt-card').forEach(card => {
      card.addEventListener('click', () => {
        const val = card.getAttribute('data-opt');
        const cur = state.moduleAnswers[modIdx][q.id] || {};
        state.moduleAnswers[modIdx][q.id] = { ...cur, m5: cur.m5 === val ? '' : val };
        saveExamSession();
        renderFigureQuestion(q);
        updateAllPaletteItems();
      });
    });

    dom.qDynamicBody.querySelectorAll('#off-m6-cards .figure-opt-card').forEach(card => {
      card.addEventListener('click', () => {
        const val = card.getAttribute('data-opt');
        const cur = state.moduleAnswers[modIdx][q.id] || {};
        state.moduleAnswers[modIdx][q.id] = { ...cur, m6: cur.m6 === val ? '' : val };
        saveExamSession();
        renderFigureQuestion(q);
        updateAllPaletteItems();
      });
    });
  }

  function renderMathQuestion(q) {
    const modIdx = state.currentModuleIdx;
    const saved = state.moduleAnswers[modIdx][q.id] || { A: '', B: '', C: '', D: '' };
    const sol = q.solution || {};
    const vars = ['A', 'B'];
    if (sol.C !== undefined) vars.push('C');
    if (sol.D !== undefined) vars.push('D');

    const eqHtml = (q.equations || []).map(eq => `<div class="equation-line">${escapeHtml(eq)}</div>`).join('');
    const inputsHtml = vars.map(v => `
      <div class="var-input-group">
        <label for="off-math-${v}">${v} =</label>
        <input type="number" inputmode="numeric" pattern="[0-9]*" min="1" max="20" id="off-math-${v}" data-var="${v}" value="${saved[v] !== undefined ? escapeHtml(String(saved[v])) : ''}" placeholder="?" autocomplete="off"/>
      </div>
    `).join('');

    const gridClass = vars.length === 2 ? 'inputs-row-grid has-2-vars' : (vars.length === 3 ? 'inputs-row-grid has-3-vars' : 'inputs-row-grid');

    dom.qDynamicBody.innerHTML = `
      <div class="equations-stage-box">${eqHtml}</div>
      <div class="answer-entry-card">
        <div class="entry-header">
          <h4>Type the value for each letter in numbers:</h4>
          <span class="entry-note">Whole numbers 1 to 20</span>
        </div>
        <div class="${gridClass}">${inputsHtml}</div>
      </div>
    `;

    dom.qDynamicBody.querySelectorAll('input[data-var]').forEach(inp => {
      inp.addEventListener('input', () => {
        let v = inp.value.replace(/[^0-9]/g, '');
        if (v !== '') {
          const n = parseInt(v, 10);
          if (n > 20) v = '20';
          else if (n < 1) v = '';
        }
        if (inp.value !== v) inp.value = v;
        const cur = { ...(state.moduleAnswers[modIdx][q.id] || {}) };
        cur[inp.getAttribute('data-var')] = v;
        state.moduleAnswers[modIdx][q.id] = cur;
        saveExamSession();
        updateAllPaletteItems();
      });
    });
  }

  function renderLatinQuestion(q) {
    const modIdx = state.currentModuleIdx;
    const selected = state.moduleAnswers[modIdx][q.id] || '';
    const cols = ['α', 'β', 'γ', 'δ', 'ε'];
    const target = q.target || { row: 0, col: 0 };
    const tRow = Array.isArray(target) ? target[0] : target.row;
    const tCol = Array.isArray(target) ? target[1] : target.col;

    let rowsHtml = `<thead><tr><th class="row-idx"></th>${cols.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>`;
    (q.grid || []).forEach((row, rIdx) => {
      rowsHtml += `<tr><th class="row-idx">${rIdx + 1}</th>`;
      row.forEach((cell, cIdx) => {
        const isTarget = (rIdx === tRow && cIdx === tCol);
        if (isTarget) {
          rowsHtml += `<td class="cell-target">${escapeHtml(selected || '?')}</td>`;
        } else if (cell) {
          rowsHtml += `<td class="cell-filled">${escapeHtml(cell)}</td>`;
        } else {
          rowsHtml += `<td class="cell-empty"></td>`;
        }
      });
      rowsHtml += `</tr>`;
    });
    rowsHtml += `</tbody>`;

    const optsHtml = ['A', 'B', 'C', 'D', 'E'].map(letter => `
      <button type="button" class="latin-opt-btn ${selected === letter ? 'selected' : ''}" data-sym="${letter}">${letter}</button>
    `).join('');

    dom.qDynamicBody.innerHTML = `
      <div style="margin:10px 0;">
        <div class="latin-grid-wrapper">
          <table class="latin-grid-table">${rowsHtml}</table>
        </div>
      </div>
      <div class="answer-entry-card" style="text-align:center;">
        <div class="entry-header" style="justify-content:center;">
          <h4>Choose the letter for the highlighted ? cell:</h4>
        </div>
        <div class="latin-options-bar">${optsHtml}</div>
      </div>
    `;

    dom.qDynamicBody.querySelectorAll('.latin-opt-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const sym = btn.getAttribute('data-sym');
        state.moduleAnswers[modIdx][q.id] = (state.moduleAnswers[modIdx][q.id] === sym) ? '' : sym;
        saveExamSession();
        renderLatinQuestion(q);
        updateAllPaletteItems();
      });
    });
  }

  function handleManualSectionSubmit() {
    const modIdx = state.currentModuleIdx;
    const qs = state.moduleQuestions[modIdx] || [];
    const answers = state.moduleAnswers[modIdx] || {};
    const modKey = MODULES[modIdx].key;
    let unans = 0;
    qs.forEach(q => {
      if (getAnswerStatus(modKey, q, answers[q.id]) !== 'full') unans++;
    });

    const actionLabel = modIdx < 2 ? `finish Module ${modIdx + 1} and move to Module ${modIdx + 2}` : 'finish and submit your Official Exam';
    const msg = unans > 0
      ? `You have ${unans} incomplete question(s) in Module ${modIdx + 1}. Are you sure you want to ${actionLabel}?`
      : `Are you ready to ${actionLabel}?`;

    if (confirm(msg)) {
      completeCurrentModule('Completed');
    }
  }

  function gradeModule(modIdx, status) {
    const mod = MODULES[modIdx];
    const qs = state.moduleQuestions[modIdx] || [];
    const answers = state.moduleAnswers[modIdx] || {};
    const secondsTaken = modIdx === state.currentModuleIdx
      ? Math.max(0, state.timerTotalSeconds - state.timerRemainingSeconds)
      : 0;

    let correctCount = 0;
    const details = qs.map(q => {
      if (mod.key === 'figures') {
        const u = answers[q.id] || {};
        const sol = q.solution || {};
        const ok5 = parseInt(u.m5, 10) === sol.m5;
        const ok6 = parseInt(u.m6, 10) === sol.m6;
        const ok = ok5 && ok6;
        if (ok) correctCount++;
        return {
          questionId: q.id, ref: q.ref || '', setKey: q.setKey || '', origIndex: q.origIndex, origQNum: q.origQNum,
          subtest: 'figures', title: `Question ${q.id}`,
          sequence: q.matrices || q.sequence || [], matrices: q.matrices || q.sequence || [],
          optionsM5: q.optionsM5 || [], optionsM6: q.optionsM6 || [],
          solution: { m5: parseInt(sol.m5, 10), m6: parseInt(sol.m6, 10) },
          userAnswer: { m5: u.m5 ? parseInt(u.m5, 10) : '', m6: u.m6 ? parseInt(u.m6, 10) : '' },
          isCorrect: ok, explanation: q.ruleExplanation || q.explanation || ''
        };
      }
      if (mod.key === 'math') {
        const u = answers[q.id] || {};
        const sol = q.solution || {};
        const hasC = sol.C !== undefined;
        const hasD = sol.D !== undefined;
        const okA = parseInt(u.A, 10) === sol.A;
        const okB = parseInt(u.B, 10) === sol.B;
        const okC = hasC ? (parseInt(u.C, 10) === sol.C) : true;
        const okD = hasD ? (parseInt(u.D, 10) === sol.D) : true;
        const ok = okA && okB && okC && okD;
        if (ok) correctCount++;
        return {
          questionId: q.id, ref: q.ref || '', setKey: q.setKey || '', origIndex: q.origIndex, origQNum: q.origQNum,
          subtest: 'math', equations: q.equations || [], solution: sol, userAnswer: u, isCorrect: ok,
          fieldCorrectness: { A: okA, B: okB, C: okC, D: okD },
          stepByStep: q.stepByStep || []
        };
      }
      const u = answers[q.id] || '';
      const sol = q.solution || '';
      const ok = u === sol;
      if (ok) correctCount++;
      return {
        questionId: q.id, ref: q.ref || '', setKey: q.setKey || '', origIndex: q.origIndex, origQNum: q.origQNum,
        subtest: 'latin', grid: q.grid, target: q.target, solution: sol, userAnswer: u, isCorrect: ok,
        explanation: q.explanation || ''
      };
    });

    return {
      moduleKey: mod.key,
      moduleTitle: mod.title,
      score: correctCount,
      total: qs.length,
      percentage: qs.length ? Math.round((correctCount / qs.length) * 100) : 0,
      timeTakenSeconds: secondsTaken,
      timeTakenFormatted: formatDuration(secondsTaken),
      status: status || 'Completed',
      details
    };
  }

  function completeCurrentModule(status) {
    if (state.timerInterval) clearInterval(state.timerInterval);
    const modIdx = state.currentModuleIdx;
    state.moduleResults[modIdx] = gradeModule(modIdx, status);

    if (modIdx < 2) {
      startModule(modIdx + 1);
    } else {
      finalizeOfficialExam(status);
    }
  }

  function startNextModuleFromTransition() {
    const nextIdx = state.currentModuleIdx + 1;
    if (nextIdx <= 2) startModule(nextIdx);
  }

  function finalizeOfficialExam(status) {
    if (state.isExamSubmitted) return;
    state.isExamSubmitted = true;
    if (state.timerInterval) clearInterval(state.timerInterval);
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}

    for (let i = 0; i < 3; i++) {
      if (!state.moduleResults[i]) {
        state.moduleResults[i] = gradeModule(i, i === state.currentModuleIdx ? status : 'Not Attempted');
      }
    }

    const totalCorrect = state.moduleResults.reduce((s, r) => s + (r ? r.score : 0), 0);
    const totalQuestions = 60;
    const rawPct = Math.round((totalCorrect / totalQuestions) * 100);
    const scaled200 = Math.round((totalCorrect / totalQuestions) * 200);
    const totalSeconds = state.moduleResults.reduce((s, r) => s + (r ? r.timeTakenSeconds : 0), 0);

    // Broadcast 1 single combined Official Exam submission to CloudSync & Admin Dashboard
    const nowStr = formatDateTime(new Date());
    const allDetails = [
      ...(state.moduleResults[0] ? state.moduleResults[0].details : []).map((d, i) => ({ ...d, questionId: i + 1, moduleLabel: 'Module 1 · Figures' })),
      ...(state.moduleResults[1] ? state.moduleResults[1].details : []).map((d, i) => ({ ...d, questionId: 20 + i + 1, moduleLabel: 'Module 2 · Math' })),
      ...(state.moduleResults[2] ? state.moduleResults[2].details : []).map((d, i) => ({ ...d, questionId: 40 + i + 1, moduleLabel: 'Module 3 · Latin' }))
    ];
    const rawSubObj = {
      id: `sub-official-${Date.now()}`,
      candidateName: state.candidateName,
      candidateEmail: (typeof AuthManager !== 'undefined' && AuthManager.getUser()) ? (AuthManager.getUser().email || '') : '',
      difficulty: 'Official Exam',
      difficultyKey: 'official',
      subtest: 'official',
      questionCount: totalQuestions,
      score: scaled200,
      total: 200,
      rawScore: totalCorrect,
      rawTotal: totalQuestions,
      scaledMarks: scaled200,
      percentage: rawPct,
      timeTakenSeconds: totalSeconds,
      timeTakenFormatted: formatDuration(totalSeconds),
      timeLeftFormatted: formatDuration(Math.max(0, 3 * MODULE_SECONDS - totalSeconds)),
      submittedAt: nowStr,
      status: status || 'Completed',
      moduleSummary: state.moduleResults.map(r => ({
        key: r.moduleKey, title: r.moduleTitle, score: r.score, total: r.total, percentage: r.percentage, time: r.timeTakenFormatted
      })),
      details: allDetails
    };
    const subObj = (typeof PortalSubmissionScope !== 'undefined')
      ? PortalSubmissionScope.stampSubmissionOwner(rawSubObj)
      : rawSubObj;
    if (typeof CloudSync !== 'undefined' && CloudSync.broadcastSubmission) {
      CloudSync.broadcastSubmission(subObj).catch(() => {});
    }

    if (dom.resCandidate) dom.resCandidate.textContent = state.candidateName;
    if (dom.resScaledMarks) dom.resScaledMarks.textContent = `${scaled200} / 200`;
    if (dom.resRawScore) dom.resRawScore.textContent = `${totalCorrect} / 60`;
    if (dom.resPercent) dom.resPercent.textContent = `${rawPct}%`;
    if (dom.resTimeTaken) dom.resTimeTaken.textContent = formatDuration(totalSeconds);

    if (dom.resModuleCards) {
      dom.resModuleCards.innerHTML = state.moduleResults.map((mr, i) => `
        <div class="official-mod-card">
          <span class="official-mod-num">Module ${i + 1}</span>
          <span class="official-mod-title">${escapeHtml(mr.moduleTitle)}</span>
          <span class="official-mod-spec" style="color:${mr.percentage >= 75 ? '#10b981' : '#db2537'};">${mr.score} / ${mr.total} (${mr.percentage}%)</span>
          <span class="official-mod-sub">Time: ${escapeHtml(mr.timeTakenFormatted)}</span>
        </div>
      `).join('');
    }

    state.activeResultTab = 0;
    if (dom.resModuleTabs) {
      dom.resModuleTabs.querySelectorAll('.res-tab-btn').forEach((b, i) => b.classList.toggle('active', i === 0));
    }
    renderBreakdownForTab(0);
    renderSubmissionsCount();
    showView('results');
  }

  function renderBreakdownForTab(modIdx) {
    if (!dom.resBreakdownList) return;
    const mr = state.moduleResults[modIdx];
    if (!mr) return;
    dom.resBreakdownList.innerHTML = '';
    const colLabels = ['α', 'β', 'γ', 'δ', 'ε'];

    mr.details.forEach((item, idx) => {
      const card = document.createElement('div');

      if (mr.moduleKey === 'figures' && typeof FiguresRender !== 'undefined') {
        card.className = `breakdown-item ${item.isCorrect ? 'correct' : 'incorrect'}`;
        card.innerHTML = FiguresRender.renderBreakdownItem(item, idx, mr.details.length);
      } else if (mr.moduleKey === 'math') {
        card.className = `breakdown-card ${item.isCorrect ? 'correct-card' : 'wrong-card'}`;
        const eqList = (item.equations || []).map(eq => `<div>${escapeHtml(eq)}</div>`).join('');
        const sol = item.solution || {};
        const u = item.userAnswer || {};
        const fc = item.fieldCorrectness || {};
        const hasC = (sol.C !== undefined);
        const hasD = (sol.D !== undefined);
        const steps = (item.stepByStep || []).map(s => `<li>${escapeHtml(s)}</li>`).join('');
        const userCPill = hasC ? `<span class="${fc.C ? 'var-correct' : 'var-wrong'}">C = ${u.C !== '' && u.C !== undefined ? escapeHtml(String(u.C)) : '—'}</span>` : '';
        const solCPill = hasC ? `<span class="var-sol">C = ${sol.C}</span>` : '';
        const userDPill = hasD ? `<span class="${fc.D ? 'var-correct' : 'var-wrong'}">D = ${u.D !== '' && u.D !== undefined ? escapeHtml(String(u.D)) : '—'}</span>` : '';
        const solDPill = hasD ? `<span class="var-sol">D = ${sol.D}</span>` : '';

        card.innerHTML = `
          <div class="breakdown-header">
            <div class="breakdown-q-title">
              <span class="breakdown-status-badge ${item.isCorrect ? 'badge-correct' : 'badge-wrong'}">
                ${item.isCorrect ? '✓ Correct' : '✕ Incorrect'}
              </span>
              <strong>Question ${idx + 1} of ${mr.details.length}</strong>
            </div>
            <div style="font-size:12px; font-weight:800; color:var(--t-45);">
              Score: ${item.isCorrect ? '1 / 1' : '0 / 1'}
            </div>
          </div>
          <div class="breakdown-body">
            <div class="breakdown-eqs">${eqList}</div>
            <div class="breakdown-comparison">
              <div class="user-col">
                <span class="col-title">Your Answers:</span>
                <div class="ans-grid">
                  <span class="${fc.A ? 'var-correct' : 'var-wrong'}">A = ${u.A !== '' && u.A !== undefined ? escapeHtml(String(u.A)) : '—'}</span>
                  <span class="${fc.B ? 'var-correct' : 'var-wrong'}">B = ${u.B !== '' && u.B !== undefined ? escapeHtml(String(u.B)) : '—'}</span>
                  ${userCPill}
                  ${userDPill}
                </div>
              </div>
              <div class="correct-col">
                <span class="col-title">Official Solution:</span>
                <div class="ans-grid">
                  <span class="var-sol">A = ${sol.A}</span>
                  <span class="var-sol">B = ${sol.B}</span>
                  ${solCPill}
                  ${solDPill}
                </div>
              </div>
            </div>
            ${steps ? `<details class="breakdown-steps"><summary>Step-by-step Solution Logic</summary><ol>${steps}</ol></details>` : ''}
          </div>`;
      } else {
        card.className = `breakdown-card ${item.isCorrect ? 'correct-card' : 'wrong-card'}`;
        const tObj = item.target;
        const tRow = tObj ? (Array.isArray(tObj) ? tObj[0] : tObj.row) : -1;
        const tCol = tObj ? (Array.isArray(tObj) ? tObj[1] : tObj.col) : -1;
        const targetPos = (tRow >= 0 && tCol >= 0) ? `Row ${tRow + 1}, Col ${colLabels[tCol]}` : '';

        let miniGridHtml = `<table class="latin-breakdown-grid"><thead><tr><th></th>${colLabels.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>`;
        for (let r = 0; r < 5; r++) {
          miniGridHtml += `<tr><th>${r + 1}</th>`;
          for (let c = 0; c < 5; c++) {
            const val = item.grid ? item.grid[r][c] : '';
            if (r === tRow && c === tCol) miniGridHtml += `<td class="cell-target">${escapeHtml(item.solution)}</td>`;
            else miniGridHtml += `<td>${escapeHtml(val || '')}</td>`;
          }
          miniGridHtml += `</tr>`;
        }
        miniGridHtml += `</tbody></table>`;

        card.innerHTML = `
          <div class="breakdown-header">
            <div class="breakdown-q-title">
              <span class="breakdown-status-badge ${item.isCorrect ? 'badge-correct' : 'badge-wrong'}">
                ${item.isCorrect ? '✓ Correct' : '✕ Incorrect'}
              </span>
              <strong>Question ${idx + 1}</strong>
              <span style="color:var(--t-45); font-size:12px; margin-left:8px;">Target: ${targetPos}</span>
            </div>
          </div>
          <div class="breakdown-body" style="display:flex; gap:20px; align-items:flex-start; flex-wrap:wrap;">
            <div>${miniGridHtml}</div>
            <div style="flex:1; min-width:240px;">
              <div class="breakdown-comparison" style="margin-bottom:12px;">
                <div class="comparison-col">
                  <span class="comp-label">Your Answers:</span>
                  <div class="comp-values">
                    <span class="${item.isCorrect ? 'var-correct' : 'var-wrong'}">? = ${escapeHtml(item.userAnswer || '—')}</span>
                  </div>
                </div>
                <div class="comparison-col">
                  <span class="comp-label">Official Solution</span>
                  <div class="comp-values">
                    <span class="var-sol">? = ${escapeHtml(item.solution)}</span>
                  </div>
                </div>
              </div>
              ${item.explanation ? `<details class="breakdown-steps" style="margin-top:8px;"><summary>Step-by-step Deduction Logic</summary><p style="padding-top:8px; color:var(--t-70); font-size:13px; line-height:1.5;">${escapeHtml(item.explanation)}</p></details>` : ''}
            </div>
          </div>`;
      }
      dom.resBreakdownList.appendChild(card);
    });
  }

  function getAllSubmissions() {
    if (typeof CloudSync !== 'undefined' && CloudSync.getLocalList) {
      return CloudSync.getLocalList();
    }
    try {
      const raw = localStorage.getItem('dmat_submissions');
      if (raw) {
        const deleted = JSON.parse(localStorage.getItem('dmat_deleted_ids') || '[]');
        return JSON.parse(raw).filter(s => s && s.id && !s.id.startsWith('sub-live-') && !deleted.includes(s.id));
      }
    } catch (e) {}
    return [];
  }

  function getSubmissions() {
    const all = getAllSubmissions();
    if (typeof PortalSubmissionScope !== 'undefined') {
      return PortalSubmissionScope.filterUserSubmissions(all, PortalSubmissionScope.getCurrentUser(), { excludeSamples: true });
    }
    return [];
  }

  function isSampleSubmission(s) {
    if (!s) return false;
    const dk = String(s.difficultyKey || '').toLowerCase();
    const df = String(s.difficulty || '').toLowerCase();
    return dk.startsWith('sample') || df.includes('free sample');
  }

  function renderSubmissionsCount() {
    const count = getSubmissions().length;
    if (dom.subCountBadge) dom.subCountBadge.textContent = count;
    document.querySelectorAll('.sub-count-display').forEach(b => { b.textContent = count; });
  }

  function openSubmissionsModal() {
    renderSubmissionsTable();
    if (dom.modalSubmissions) dom.modalSubmissions.classList.remove('hidden');
  }

  function closeSubmissionsModal() {
    if (dom.modalSubmissions) dom.modalSubmissions.classList.add('hidden');
  }

  function renderSubmissionsTable() {
    if (!dom.submissionsTableBody) return;
    const filter = (dom.subSearchInput ? dom.subSearchInput.value : '').toLowerCase().trim();
    let list = getSubmissions();
    if (filter) {
      list = list.filter(s =>
        (s.difficulty || '').toLowerCase().includes(filter) ||
        (s.submittedAt || '').toLowerCase().includes(filter)
      );
    }
    if (list.length === 0) {
      dom.submissionsTableBody.innerHTML = '';
      if (dom.submissionsEmptyState) dom.submissionsEmptyState.classList.remove('hidden');
      return;
    }
    if (dom.submissionsEmptyState) dom.submissionsEmptyState.classList.add('hidden');
    dom.submissionsTableBody.innerHTML = '';
    list.forEach((s, idx) => {
      const tr = document.createElement('tr');
      tr.className = 'sub-row-clickable';
      const summaryHtml = (typeof PortalSubmissionReview !== 'undefined')
        ? PortalSubmissionReview.renderSummaryCellHtml(s)
        : '<span style="color:var(--t-45); font-size:11px;">—</span>';
      tr.innerHTML = `
        <td style="color:var(--t-45);">${idx + 1}</td>
        <td><span class="sub-diff-pill">${escapeHtml(s.difficulty || '—')}</span></td>
        <td><strong style="color:${(s.percentage !== undefined ? s.percentage >= 75 : s.score >= 15) ? '#10b981' : '#db2537'};">${s.score} / ${s.total}</strong> <span style="font-size:11px;color:var(--t-45);">(${s.percentage}%)</span></td>
        <td>${summaryHtml}</td>
        <td>${escapeHtml(s.timeTakenFormatted || '—')}</td>
        <td style="color:var(--t-70); font-size:12px;">${escapeHtml(s.submittedAt || '—')}</td>
        <td style="text-align:right;"><button type="button" class="sub-review-btn">Review</button></td>
      `;
      tr.addEventListener('click', (e) => {
        const mistakePill = e.target && e.target.closest && e.target.closest('.is-mistake');
        if (typeof PortalSubmissionReview !== 'undefined') {
          PortalSubmissionReview.open(s, mistakePill ? 'mistakes' : 'all');
        }
      });
      dom.submissionsTableBody.appendChild(tr);
    });
  }

  function exportSubmissionsCsv() {
    const list = getSubmissions();
    if (!list.length) {
      alert('No submissions recorded to export.');
      return;
    }
    const headers = ['#', 'Test Set', 'Score', 'Total', 'Percentage', 'Time Taken', 'Date & Time'];
    const rows = list.map((s, idx) => [
      idx + 1,
      `"${(s.difficulty || '').replace(/"/g, '""')}"`,
      s.score,
      s.total,
      `${s.percentage}%`,
      `"${s.timeTakenFormatted || ''}"`,
      `"${s.submittedAt || ''}"`
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my_dmat_submissions_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function formatDuration(sec) {
    if (!sec || sec < 0) sec = 0;
    return `${Math.floor(sec / 60)}m ${(sec % 60).toString().padStart(2, '0')}s`;
  }

  function formatDateTime(d) {
    const pad = n => n.toString().padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
