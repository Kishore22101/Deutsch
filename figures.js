// figures.js – Dedicated Controller for dMAT Figure Sequences (Formenreihen)
// Supports Easy, Medium, Hard (5 Sets each · 20 Questions · 25 Minutes each)

(function () {
  'use strict';

  const state = {
    view: 'difficulties', // 'difficulties' | 'sets-easy' | 'sets-medium' | 'sets-hard' | 'exam' | 'results'
    selectedTrack: 'hard', // 'easy' | 'medium' | 'hard'
    selectedSet: 'hard_t1', // 'easy_t1'..'easy_t5', 'medium_t1'..'medium_t5', 'hard_t1'..'hard_t5'
    candidateName: localStorage.getItem('dmat_last_candidate') || '',
    questions: [],
    currentIndex: 0,
    userAnswers: {}, // { [qId]: { m5: 1, m6: 2 } }
    flagged: new Set(),
    timerTotalSeconds: 25 * 60,
    timerRemainingSeconds: 25 * 60,
    timerInterval: null,
    examStartTime: null,
    examEndTime: null,
    lastResult: null,
    isExamSubmitted: false,
    isGenerating: false
  };

  let dom = {};

  const FIGURES_SESSION_KEY = 'dmat_figures_session';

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
    if (!checkAutoSubmitNotice() && !checkPersistentTimer()) showView('difficulties');
    initCloudSync();
  }

  function initCloudSync() {
    if (typeof CloudSync === 'undefined') return;

    // Listen to real-time status changes
    CloudSync.onStatusChange((status, text) => {
      updateSyncStatusUI(status, text);
    });

    // Initial fetch from cloud
    CloudSync.fetchRemoteSubmissions().then(() => {
      renderSubmissionsCount();
      if (dom.modalSubmissions && !dom.modalSubmissions.classList.contains('hidden')) {
        renderSubmissionsTable();
      }
    }).catch(() => { });

    // Real-time live SSE stream subscription
    CloudSync.subscribeRealTime(() => {
      renderSubmissionsCount();
      if (dom.modalSubmissions && !dom.modalSubmissions.classList.contains('hidden')) {
        renderSubmissionsTable();
      }
    });
  }

  function updateSyncStatusUI(status, text) {
    const headerPill = document.getElementById('fig-header-sync-pill');
    const headerDot = document.getElementById('fig-live-sync-dot');
    const headerText = document.getElementById('fig-live-sync-text');

    const modalPill = document.getElementById('fig-modal-sync-pill');
    const modalDot = document.getElementById('fig-modal-live-sync-dot');
    const modalText = document.getElementById('fig-modal-live-sync-text');

    const statusClass = (status === 'connected' ? 'connected' : (status === 'syncing' ? 'syncing' : 'offline'));

    if (headerText) headerText.textContent = text;
    if (headerDot) headerDot.className = 'live-dot ' + (statusClass === 'connected' ? '' : statusClass);
    if (headerPill) headerPill.className = 'live-status-pill ' + (statusClass === 'connected' ? '' : statusClass);

    if (modalText) modalText.textContent = text;
    if (modalDot) modalDot.className = 'live-dot ' + (statusClass === 'connected' ? '' : statusClass);
    if (modalPill) modalPill.className = 'live-status-pill ' + (statusClass === 'connected' ? '' : statusClass);
  }

  function cacheDom() {
    dom = {
      // Views
      viewDifficulties: document.getElementById('view-difficulties'),
      viewSetsEasy: document.getElementById('view-sets-easy'),
      viewSetsMedium: document.getElementById('view-sets-medium'),
      viewSetsHard: document.getElementById('view-sets-hard'),
      viewSetsSim: document.getElementById('view-sets-sim'),
      viewExam: document.getElementById('view-exam'),
      viewResults: document.getElementById('view-results'),

      // Modals
      modalName: document.getElementById('modal-candidate-name'),
      modalSubmissions: document.getElementById('modal-submissions'),

      // Nav and Hero Buttons
      btnNavSubmissions: document.getElementById('btn-nav-submissions'),
      subCountBadge: document.getElementById('sub-count-badge'),
      heroSubCount: document.getElementById('hero-sub-count'),
      btnHeroSubmissions: document.getElementById('btn-hero-submissions'),

      // Difficulty cards & buttons
      diffCardEasy: document.getElementById('diff-card-easy'),
      diffCardMedium: document.getElementById('diff-card-medium'),
      diffCardHard: document.getElementById('diff-card-hard'),
      diffCardSim: document.getElementById('diff-card-sim'),
      btnStartEasy: document.getElementById('btn-start-easy'),
      btnStartMed: document.getElementById('btn-start-med'),
      btnStartHard: document.getElementById('btn-start-hard'),
      btnStartSim: document.getElementById('btn-start-sim'),

      // Back buttons
      btnBackToDiffEasy: document.getElementById('btn-back-to-diff-easy'),
      btnBackToDiffMed: document.getElementById('btn-back-to-diff-med'),
      btnBackToDiffHard: document.getElementById('btn-back-to-diff-hard'),
      btnBackToDiffSim: document.getElementById('btn-back-to-diff-sim'),

      // Candidate Name Modal
      candidateNameInput: document.getElementById('input-candidate-name'),
      nameModalError: document.getElementById('name-modal-error'),
      nameModalSetLabel: document.getElementById('name-modal-set-label'),
      btnConfirmStart: document.getElementById('btn-confirm-start'),
      btnCancelStart: document.getElementById('btn-cancel-start'),

      // Generating Questions Popup
      modalGenerating: document.getElementById('modal-generating-questions'),
      genProgressFill: document.getElementById('gen-progress-fill'),
      genCountdown: document.getElementById('gen-countdown'),

      // Exam UI
      examTitle: document.getElementById('exam-title'),
      examCandidateName: document.getElementById('exam-candidate-name'),
      examTimer: document.getElementById('exam-timer'),
      examTimerProgress: document.getElementById('exam-timer-progress'),
      btnSubmitExam: document.getElementById('btn-submit-exam'),
      qPalette: document.getElementById('q-palette'),
      qCurrentNumber: document.getElementById('q-current-number'),
      qSequenceStrip: document.getElementById('q-figures-sequence-strip'),
      optsListM5: document.getElementById('figures-opts-m5'),
      optsListM6: document.getElementById('figures-opts-m6'),
      btnPrevQ: document.getElementById('btn-prev-q'),
      btnNextQ: document.getElementById('btn-next-q'),
      btnFlagQ: document.getElementById('btn-flag-q'),

      // Results UI
      resCandidate: document.getElementById('res-candidate'),
      resScore: document.getElementById('res-score'),
      resPercent: document.getElementById('res-percent'),
      resTimeTaken: document.getElementById('res-time-taken'),
      resTimeLeft: document.getElementById('res-time-left'),
      resBreakdown: document.getElementById('res-breakdown'),
      btnRetakeExam: document.getElementById('btn-retake-exam'),
      btnResultsDiff: document.getElementById('btn-results-diff'),
      btnResultsSubmissions: document.getElementById('btn-results-submissions'),

      // Submissions Modal
      subTableBody: document.getElementById('submissions-table-body'),
      subEmptyState: document.getElementById('submissions-empty-state'),
      btnCloseSubmissions: document.getElementById('btn-close-submissions'),
      subSearchInput: document.getElementById('sub-search-input'),
      btnExportCsv: document.getElementById('btn-export-csv')
    };
  }

  function bindEvents() {

    // Warn before refresh/close without silently submitting; ask OK/Cancel on return or link click
    window.addEventListener('beforeunload', (e) => {
      if (state.view === 'exam' && !state.isExamSubmitted) {
        saveExamSession();
        e.preventDefault();
        e.returnValue = 'Your test is in progress.';
        return e.returnValue;
      }
    });

    window.addEventListener('pagehide', () => {
      if (state.view === 'exam' && !state.isExamSubmitted) {
        saveExamSession();
      }
    });

    document.querySelectorAll('.site-header a').forEach(link => {
      link.addEventListener('click', (e) => {
        if (state.view === 'exam' && !state.isExamSubmitted) {
          if (confirm('Your test is in progress. Press OK to submit and leave, or Cancel to continue your test.')) {
            finishExam('Auto-Submitted (Exited/Refreshed)');
          } else {
            e.preventDefault();
          }
        }
      });
    });

    // Keep wall-clock timer accurate when switching tabs or returning from another app
    document.addEventListener('visibilitychange', () => {
      if (state.view === 'exam' && !state.isExamSubmitted) {
        if (document.hidden) {
          saveExamSession();
        } else {
          handleTimerTick();
        }
      }
    });
    window.addEventListener('focus', () => {
      if (state.view === 'exam' && !state.isExamSubmitted) {
        handleTimerTick();
      }
    });

    // Top-level difficulty card clicks - Direct Autogenerated Exam Start
    if (dom.diffCardEasy) dom.diffCardEasy.addEventListener('click', () => openStartModal('easy'));
    if (dom.btnStartEasy) {
      dom.btnStartEasy.addEventListener('click', (e) => {
        e.stopPropagation();
        openStartModal('easy');
      });
    }

    if (dom.diffCardMedium) dom.diffCardMedium.addEventListener('click', () => openStartModal('medium'));
    if (dom.btnStartMed) {
      dom.btnStartMed.addEventListener('click', (e) => {
        e.stopPropagation();
        openStartModal('medium');
      });
    }

    if (dom.diffCardHard) dom.diffCardHard.addEventListener('click', () => openStartModal('hard'));
    if (dom.btnStartHard) {
      dom.btnStartHard.addEventListener('click', (e) => {
        e.stopPropagation();
        openStartModal('hard');
      });
    }

    if (dom.diffCardSim) dom.diffCardSim.addEventListener('click', () => openStartModal('sim'));
    if (dom.btnStartSim) {
      dom.btnStartSim.addEventListener('click', (e) => {
        e.stopPropagation();
        openStartModal('sim');
      });
    }

    const heroBtnSample = document.getElementById('hero-btn-sample');
    if (heroBtnSample) heroBtnSample.addEventListener('click', () => openStartModal('sample'));

    // Back buttons
    if (dom.btnBackToDiffEasy) dom.btnBackToDiffEasy.addEventListener('click', () => showView('difficulties'));
    if (dom.btnBackToDiffMed) dom.btnBackToDiffMed.addEventListener('click', () => showView('difficulties'));
    if (dom.btnBackToDiffHard) dom.btnBackToDiffHard.addEventListener('click', () => showView('difficulties'));
    if (dom.btnBackToDiffSim) dom.btnBackToDiffSim.addEventListener('click', () => showView('difficulties'));

    // Set card click handlers (data-start-fig-set)
    document.querySelectorAll('[data-start-fig-set]').forEach(el => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const setKey = el.getAttribute('data-start-fig-set');
        if (setKey) openStartModal(setKey);
      });
    });

    // Submissions modal
    window.openPortalSubmissions = openSubmissionsModal;
    if (dom.btnNavSubmissions) dom.btnNavSubmissions.addEventListener('click', openSubmissionsModal);
    if (dom.btnHeroSubmissions) dom.btnHeroSubmissions.addEventListener('click', openSubmissionsModal);
    if (dom.btnCloseSubmissions) dom.btnCloseSubmissions.addEventListener('click', closeSubmissionsModal);
    if (dom.modalSubmissions) {
      dom.modalSubmissions.addEventListener('click', (e) => {
        if (e.target === dom.modalSubmissions) closeSubmissionsModal();
      });
    }

    // Candidate Name modal
    if (dom.btnCancelStart) dom.btnCancelStart.addEventListener('click', () => dom.modalName.classList.add('hidden'));
    if (dom.btnConfirmStart) dom.btnConfirmStart.addEventListener('click', confirmStartExam);
    if (dom.candidateNameInput) {
      dom.candidateNameInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') confirmStartExam();
      });
    }

    // Exam stage controls
    if (dom.btnPrevQ) dom.btnPrevQ.addEventListener('click', () => goToQuestion(state.currentIndex - 1));
    if (dom.btnNextQ) dom.btnNextQ.addEventListener('click', () => goToQuestion(state.currentIndex + 1));
    if (dom.btnFlagQ) dom.btnFlagQ.addEventListener('click', toggleFlagCurrentQuestion);
    if (dom.btnSubmitExam) dom.btnSubmitExam.addEventListener('click', handleManualSubmit);

    // Results controls
    if (dom.btnRetakeExam) dom.btnRetakeExam.addEventListener('click', () => openStartModal(state.selectedSet));
    if (dom.btnResultsDiff) dom.btnResultsDiff.addEventListener('click', () => showView('difficulties'));
    if (dom.btnResultsSubmissions) dom.btnResultsSubmissions.addEventListener('click', openSubmissionsModal);

    // Submissions search & export
    if (dom.subSearchInput) dom.subSearchInput.addEventListener('input', renderSubmissionsTable);
    if (dom.btnExportCsv) dom.btnExportCsv.addEventListener('click', exportSubmissionsCsv);
  }

  function showView(viewName) {
    state.view = viewName;
    if (dom.viewDifficulties) dom.viewDifficulties.classList.toggle('hidden', viewName !== 'difficulties');
    if (dom.viewSetsEasy) dom.viewSetsEasy.classList.toggle('hidden', viewName !== 'sets-easy');
    if (dom.viewSetsMedium) dom.viewSetsMedium.classList.toggle('hidden', viewName !== 'sets-medium');
    if (dom.viewSetsHard) dom.viewSetsHard.classList.toggle('hidden', viewName !== 'sets-hard');
    if (dom.viewSetsSim) dom.viewSetsSim.classList.toggle('hidden', viewName !== 'sets-sim');
    if (dom.viewExam) dom.viewExam.classList.toggle('hidden', viewName !== 'exam');
    if (dom.viewResults) dom.viewResults.classList.toggle('hidden', viewName !== 'results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openStartModal(setKey) {
    if (typeof AuthManager !== 'undefined') {
      if (!AuthManager.isLoggedIn()) {
        AuthManager.openModal({
          message: 'Please sign in to attend this dMAT Figure Sequences test.',
          onLoginSuccess: (u) => {
            if (u && u.name) {
              state.candidateName = u.name;
              localStorage.setItem('dmat_last_candidate', u.name);
            }
            openStartModal(setKey);
          }
        });
        return;
      } else {
        const u = AuthManager.getUser();
        if (u && u.name) {
          state.candidateName = u.name;
          localStorage.setItem('dmat_last_candidate', u.name);
        }
      }
    }
    state.selectedSet = setKey || 'hard_t1';
    updateModalLabels();

    dom.nameModalError.textContent = '';
    dom.candidateNameInput.value = (typeof AuthManager !== 'undefined' && AuthManager.getUser() && AuthManager.getUser().name) ? AuthManager.getUser().name : (state.candidateName || localStorage.getItem('dmat_last_candidate') || '');
    dom.modalName.classList.remove('hidden');
    setTimeout(() => {
      dom.candidateNameInput.focus();
      dom.candidateNameInput.select();
    }, 100);
  }

  function updateModalLabels() {
    const s = state.selectedSet || 'hard';
    let track = 'Hard';

    if (s.startsWith('easy')) {
      track = 'Easy';
    } else if (s.startsWith('medium')) {
      track = 'Medium';
    } else if (s.startsWith('hard')) {
      track = 'Hard';
    } else if (s.startsWith('sim')) {
      track = 'Simulation';
    } else if (s.startsWith('sample')) {
      track = 'Sample';
    }

    const isSample = s.startsWith('sample');
    if (dom.nameModalSetLabel) {
      dom.nameModalSetLabel.textContent = isSample
        ? 'Figure Sequences · Free Sample · 6 Questions (2E · 2M · 2H) · 8 Minutes'
        : `Figure Sequences · ${track} Level · Autogenerated (20 Questions · 25 Minutes)`;
    }
    if (dom.btnConfirmStart) {
      dom.btnConfirmStart.textContent = isSample
        ? 'Begin Free Sample (8m) ➔'
        : `Begin ${track} Test (25m) ➔`;
    }
  }

  function confirmStartExam() {
    if (state.isGenerating) return;
    const name = dom.candidateNameInput.value.trim();
    if (!name) {
      dom.nameModalError.textContent = 'Please enter your name to start the test.';
      dom.candidateNameInput.focus();
      return;
    }
    state.candidateName = name;
    localStorage.setItem('dmat_last_candidate', name);
    if (typeof AuthManager !== 'undefined') { AuthManager.updateUserName(name); }
    dom.modalName.classList.add('hidden');

    if (dom.modalGenerating) {
      state.isGenerating = true;
      let secondsLeft = 5;
      if (dom.genCountdown) dom.genCountdown.textContent = `Starting in ${secondsLeft}s...`;
      if (dom.genProgressFill) {
        dom.genProgressFill.style.transition = 'none';
        dom.genProgressFill.style.width = '0%';
        void dom.genProgressFill.offsetWidth;
        dom.genProgressFill.style.transition = 'width 5s linear';
        dom.genProgressFill.style.width = '100%';
      }
      dom.modalGenerating.classList.remove('hidden');

      const genTimer = setInterval(() => {
        secondsLeft--;
        if (secondsLeft > 0) {
          if (dom.genCountdown) dom.genCountdown.textContent = `Starting in ${secondsLeft}s...`;
        } else {
          clearInterval(genTimer);
          dom.modalGenerating.classList.add('hidden');
          state.isGenerating = false;
          startExam(state.selectedSet);
        }
      }, 1000);
    } else {
      startExam(state.selectedSet);
    }
  }

  function getSetDisplayName(setKey) {
    if (setKey.startsWith('easy')) {
      return 'Figure Sequences – Easy (Autogenerated)';
    } else if (setKey.startsWith('medium')) {
      return 'Figure Sequences – Medium (Autogenerated)';
    } else if (setKey.startsWith('hard')) {
      return 'Figure Sequences – Hard (Autogenerated)';
    } else if (setKey.startsWith('sim')) {
      return 'Figure Sequences – Simulation (Autogenerated)';
    } else if (setKey.startsWith('sample')) {
      return 'Figure Sequences – Free Sample (6 Q)';
    }
    return 'Figure Sequences – Test (Autogenerated)';
  }

  // Fisher-Yates array shuffle helper
  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Retrieve full pool of 100 questions for a given track with provenance
  function getTrackPool(track) {
    const data = (typeof FIGURES_DATA !== 'undefined') ? FIGURES_DATA : {};
    let setKeys = [];
    if (track === 'easy') {
      setKeys = ['easy_t1', 'easy_t2', 'easy_t3', 'easy_t4', 'easy_t5'];
    } else if (track === 'medium') {
      setKeys = ['medium_t1', 'medium_t2', 'medium_t3', 'medium_t4', 'medium_t5'];
    } else if (track === 'hard') {
      setKeys = ['hard_t1', 'hard_t2', 'hard_t3', 'hard_t4', 'hard_t5'];
    }
    let pool = [];
    setKeys.forEach(k => {
      if (Array.isArray(data[k])) {
        data[k].forEach((origQ, qIdx) => {
          const item = JSON.parse(JSON.stringify(origQ));
          item.setKey = k;
          item.origIndex = qIdx;
          item.origQNum = item.qNum || (qIdx + 1);
          item.ref = `${k}_${item.origQNum}`;
          pool.push(item);
        });
      }
    });
    return pool;
  }

  // Autogenerate 20 randomized questions from pool
  function generateExamQuestions(trackKey) {
    let rawQuestions = [];

    if (trackKey.startsWith('sample')) {
      // Free Sample: 2 Easy + 2 Medium + 2 Hard = 6 Questions
      const easySamples = shuffleArray(getTrackPool('easy')).slice(0, 2);
      const medSamples = shuffleArray(getTrackPool('medium')).slice(0, 2);
      const hardSamples = shuffleArray(getTrackPool('hard')).slice(0, 2);
      rawQuestions = [...easySamples, ...medSamples, ...hardSamples];
    } else if (trackKey.startsWith('sim')) {
      // Simulation: 5 Easy + 5 Medium + 10 Hard = 20 Questions
      const easyPool = shuffleArray(getTrackPool('easy'));
      const medPool = shuffleArray(getTrackPool('medium'));
      const hardPool = shuffleArray(getTrackPool('hard'));

      const easySamples = easyPool.slice(0, 5);
      const medSamples = medPool.slice(0, 5);
      const hardSamples = hardPool.slice(0, 10);

      rawQuestions = shuffleArray([...easySamples, ...medSamples, ...hardSamples]);
    } else if (trackKey.startsWith('easy')) {
      const pool = shuffleArray(getTrackPool('easy'));
      rawQuestions = pool.slice(0, 20);
    } else if (trackKey.startsWith('medium')) {
      const pool = shuffleArray(getTrackPool('medium'));
      rawQuestions = pool.slice(0, 20);
    } else {
      const pool = shuffleArray(getTrackPool('hard'));
      rawQuestions = pool.slice(0, 20);
    }

    // Clone questions and assign sequential IDs 1..20
    // Keep provenance, official options & solutions (1-based: 1, 2, or 3) completely intact
    return rawQuestions.map((origQ, idx) => {
      const q = JSON.parse(JSON.stringify(origQ));
      q.id = idx + 1;
      q.qNum = idx + 1;
      q.setKey = origQ.setKey || '';
      q.origIndex = origQ.origIndex;
      q.origQNum = origQ.origQNum;
      q.ref = origQ.ref || (origQ.setKey ? `${origQ.setKey}_${origQ.origQNum || (idx + 1)}` : `fig_${idx + 1}`);
      // Ensure solution numbers are clean integers
      if (q.solution) {
        q.solution.m5 = parseInt(q.solution.m5, 10);
        q.solution.m6 = parseInt(q.solution.m6, 10);
      }
      return q;
    });
  }

  function startExam(setKey) {
    state.isExamSubmitted = false;
    if (typeof AuthManager !== 'undefined' && AuthManager.hasUsedSample && String(setKey || '').startsWith('sample') && AuthManager.hasUsedSample('figures')) {
      AuthManager.openSampleCompletedPromoModal('figures');
      return;
    }
    state.selectedSet = setKey;
    state.userAnswers = {};
    state.flagged.clear();
    state.currentIndex = 0;
    state.examStartTime = new Date();

    // Dynamically autogenerate 20 questions
    state.questions = generateExamQuestions(setKey);

    const totalSecs = setKey.startsWith('sample') ? 8 * 60 : 25 * 60;
    state.timerTotalSeconds = totalSecs;
    state.timerRemainingSeconds = totalSecs;
    if (setKey.startsWith('sample') && typeof AuthManager !== 'undefined' && AuthManager.markSampleUsed) {
      AuthManager.markSampleUsed('figures');
    }

    dom.examTitle.textContent = getSetDisplayName(setKey);
    dom.examCandidateName.textContent = state.candidateName;

    if (state.timerInterval) clearInterval(state.timerInterval);
    state.examStartEpoch = Date.now();
    state.warned5Min = false;
    state.warned1Min = false;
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
      localStorage.setItem(FIGURES_SESSION_KEY, JSON.stringify({
        startEpoch: state.examStartEpoch,
        totalSeconds: state.timerTotalSeconds,
        setKey: state.selectedSet,
        candidateName: state.candidateName,
        questions: state.questions,
        userAnswers: state.userAnswers,
        currentIndex: state.currentIndex,
        flagged: Array.from(state.flagged || [])
      }));
    } catch (e) { }
  }

  let _timerAudioCtx = null;

  function unlockTimerAudio() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!_timerAudioCtx) _timerAudioCtx = new AC();
      if (_timerAudioCtx.state === 'suspended') _timerAudioCtx.resume().catch(() => { });
    } catch (e) { }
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
        // 6-second urgent alert (6 cycles, ~1s each)
        for (let i = 0; i < 6; i++) {
          const base = i * 1.0;
          tones.push({ freq: 880, start: base, dur: 0.14 });
          tones.push({ freq: 880, start: base + 0.2, dur: 0.14 });
          tones.push({ freq: 1046.5, start: base + 0.4, dur: 0.32 });
        }
      } else {
        // 3-second 5-minute chime (3 cycles, ~1s each)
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
    } catch (e) { }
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
      alert('Time is up! Your 25-minute exam is being automatically submitted.');
      finishExam('Timed Out');
      return;
    }
    updateTimerDisplay();
  }

  function updateTimerDisplay() {
    const m = Math.floor(state.timerRemainingSeconds / 60);
    const s = state.timerRemainingSeconds % 60;
    dom.examTimer.textContent = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    const pct = ((state.timerTotalSeconds - state.timerRemainingSeconds) / state.timerTotalSeconds) * 100;
    dom.examTimerProgress.style.width = `${pct}%`;
  }

  function renderPalette() {
    dom.qPalette.innerHTML = '';
    state.questions.forEach((q, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'palette-btn';
      btn.textContent = idx + 1;
      btn.addEventListener('click', () => goToQuestion(idx));
      dom.qPalette.appendChild(btn);
    });
    updateAllPaletteItems();
  }

  function updateAllPaletteItems() {
    state.questions.forEach((q, idx) => updatePaletteItem(idx));
  }

  function updatePaletteItem(idx) {
    const btn = dom.qPalette.children[idx];
    if (!btn) return;
    btn.className = 'palette-btn';
    if (idx === state.currentIndex) btn.classList.add('current');

    const q = state.questions[idx];
    if (!q) return;

    if (state.flagged.has(q.id)) btn.classList.add('flagged');

    const ans = state.userAnswers[q.id];
    if (ans) {
      if (ans.m5 && ans.m6) btn.classList.add('answered');
      else if (ans.m5 || ans.m6) btn.classList.add('partial');
    }
  }

  function loadQuestion(idx) {
    state.currentIndex = idx;
    const q = state.questions[idx];
    if (!q) return;

    dom.qCurrentNumber.textContent = `Question ${idx + 1} of ${state.questions.length}`;

    const userAns = state.userAnswers[q.id] || {};

    // 1. Render sequence strip (Matrices 1 to 6)
    dom.qSequenceStrip.innerHTML = '';
    const sequence = q.matrices || q.sequence || [];

    // Render Matrix 1 to 4
    for (let mIdx = 0; mIdx < 4; mIdx++) {
      const col = document.createElement('div');
      col.className = 'matrix-seq-item';

      const title = document.createElement('div');
      title.className = 'matrix-seq-title';
      title.textContent = `Matrix ${mIdx + 1}`;
      col.appendChild(title);

      const wrap = document.createElement('div');
      wrap.className = 'matrix-svg-wrap';
      if (typeof FiguresRender !== 'undefined') {
        wrap.innerHTML = FiguresRender.renderMatrixSvg(sequence[mIdx] || [], 96);
      }
      col.appendChild(wrap);
      dom.qSequenceStrip.appendChild(col);

      // Add arrow divider
      const arrow = document.createElement('div');
      arrow.className = 'seq-arrow-divider';
      arrow.textContent = '➔';
      dom.qSequenceStrip.appendChild(arrow);
    }

    // Matrix 5 (Unknown / Chosen)
    const hasChosenM5 = userAns.m5 ? parseInt(userAns.m5, 10) : null;
    const col5 = document.createElement('div');
    col5.className = 'matrix-seq-item highlight-unknown';

    const title5 = document.createElement('div');
    title5.className = 'matrix-seq-title';
    title5.textContent = 'Matrix 5 (?)';
    col5.appendChild(title5);

    const wrap5 = document.createElement('div');
    wrap5.className = 'matrix-svg-wrap';
    if (hasChosenM5 && q.optionsM5 && q.optionsM5[hasChosenM5 - 1]) {
      wrap5.innerHTML = FiguresRender.renderMatrixSvg(q.optionsM5[hasChosenM5 - 1], 96);
    } else {
      wrap5.innerHTML = `
        <div class="matrix-seq-unknown-box" style="width:96px; height:96px;">
          <span class="unknown-qmark">?</span>
          <span class="unknown-sub">Select Below</span>
        </div>
      `;
    }
    col5.appendChild(wrap5);

    const pill5 = document.createElement('span');
    pill5.className = `seq-choice-pill ${hasChosenM5 ? 'pill-selected' : ''}`;
    pill5.textContent = hasChosenM5 ? `Choice: Option ${hasChosenM5}` : 'Not selected';
    col5.appendChild(pill5);
    dom.qSequenceStrip.appendChild(col5);

    // Arrow divider
    const arrow5 = document.createElement('div');
    arrow5.className = 'seq-arrow-divider';
    arrow5.textContent = '➔';
    dom.qSequenceStrip.appendChild(arrow5);

    // Matrix 6 (Unknown / Chosen)
    const hasChosenM6 = userAns.m6 ? parseInt(userAns.m6, 10) : null;
    const col6 = document.createElement('div');
    col6.className = 'matrix-seq-item highlight-unknown';

    const title6 = document.createElement('div');
    title6.className = 'matrix-seq-title';
    title6.textContent = 'Matrix 6 (?)';
    col6.appendChild(title6);

    const wrap6 = document.createElement('div');
    wrap6.className = 'matrix-svg-wrap';
    if (hasChosenM6 && q.optionsM6 && q.optionsM6[hasChosenM6 - 1]) {
      wrap6.innerHTML = FiguresRender.renderMatrixSvg(q.optionsM6[hasChosenM6 - 1], 96);
    } else {
      wrap6.innerHTML = `
        <div class="matrix-seq-unknown-box" style="width:96px; height:96px;">
          <span class="unknown-qmark">?</span>
          <span class="unknown-sub">Select Below</span>
        </div>
      `;
    }
    col6.appendChild(wrap6);

    const pill6 = document.createElement('span');
    pill6.className = `seq-choice-pill ${hasChosenM6 ? 'pill-selected' : ''}`;
    pill6.textContent = hasChosenM6 ? `Choice: Option ${hasChosenM6}` : 'Not selected';
    col6.appendChild(pill6);
    dom.qSequenceStrip.appendChild(col6);

    // 2. Render Options for Matrix 5
    dom.optsListM5.innerHTML = '';
    (q.optionsM5 || []).forEach((optShapes, oIdx) => {
      const optNum = oIdx + 1;
      const isSelected = (userAns.m5 === optNum);
      const cardWrap = document.createElement('div');
      if (typeof FiguresRender !== 'undefined') {
        cardWrap.innerHTML = FiguresRender.renderOptionCard(optShapes, optNum, isSelected, 82);
      }
      const card = cardWrap.firstElementChild;
      card.addEventListener('click', () => {
        if (!state.userAnswers[q.id]) state.userAnswers[q.id] = {};
        state.userAnswers[q.id].m5 = optNum;
        loadQuestion(state.currentIndex);
        updatePaletteItem(state.currentIndex);
      });
      dom.optsListM5.appendChild(card);
    });

    // 3. Render Options for Matrix 6
    dom.optsListM6.innerHTML = '';
    (q.optionsM6 || []).forEach((optShapes, oIdx) => {
      const optNum = oIdx + 1;
      const isSelected = (userAns.m6 === optNum);
      const cardWrap = document.createElement('div');
      if (typeof FiguresRender !== 'undefined') {
        cardWrap.innerHTML = FiguresRender.renderOptionCard(optShapes, optNum, isSelected, 82);
      }
      const card = cardWrap.firstElementChild;
      card.addEventListener('click', () => {
        if (!state.userAnswers[q.id]) state.userAnswers[q.id] = {};
        state.userAnswers[q.id].m6 = optNum;
        loadQuestion(state.currentIndex);
        updatePaletteItem(state.currentIndex);
      });
      dom.optsListM6.appendChild(card);
    });

    // Flag button state
    if (state.flagged.has(q.id)) {
      dom.btnFlagQ.classList.add('flagged-active');
      dom.btnFlagQ.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
        <span>Flagged</span>
      `;
    } else {
      dom.btnFlagQ.classList.remove('flagged-active');
      dom.btnFlagQ.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>
        <span>Flag for Review</span>
      `;
    }

    dom.btnPrevQ.disabled = (idx === 0);
    dom.btnNextQ.disabled = (idx === state.questions.length - 1);
    updateAllPaletteItems();
  }

  function goToQuestion(idx) {
    if (idx < 0 || idx >= state.questions.length) return;
    loadQuestion(idx);
  }

  function toggleFlagCurrentQuestion() {
    const q = state.questions[state.currentIndex];
    if (!q) return;
    if (state.flagged.has(q.id)) state.flagged.delete(q.id);
    else state.flagged.add(q.id);
    loadQuestion(state.currentIndex);
  }

  function handleManualSubmit() {
    let unans = 0;
    state.questions.forEach(q => {
      const a = state.userAnswers[q.id];
      if (!a || !a.m5 || !a.m6) unans++;
    });

    let msg = 'Are you ready to submit your Figure Sequences exam?';
    if (unans > 0) {
      msg = `You have ${unans} incomplete question(s). Both Matrix 5 and Matrix 6 must be answered to score each question. Are you sure you want to finish and submit?`;
    }
    if (confirm(msg)) {
      finishExam('Completed');
    }
  }


  /* ───── AUTO-SUBMIT ON EXIT / REFRESH ───── */
  function autoSubmitOnExit() {
    if (state.view === 'exam' && !state.isExamSubmitted && state.questions && state.questions.length > 0) {
      try {
        finishExam('Auto-Submitted (Exited/Refreshed)');
        if (state.lastResult) {
          sessionStorage.setItem('dmat_auto_submit_figures', JSON.stringify({
            result: state.lastResult,
            reason: 'Your exam was automatically submitted because you refreshed or navigated away from the website.'
          }));
        }
      } catch (err) {
        console.warn('Auto-submit error:', err);
      }
    }
  }

  function checkPersistentTimer() {
    try {
      const sess = JSON.parse(localStorage.getItem(FIGURES_SESSION_KEY) || 'null');
      if (!sess || state.isExamSubmitted) return false;
      const elapsed = Math.floor((Date.now() - sess.startEpoch) / 1000);
      const remaining = sess.totalSeconds - elapsed;
      state.candidateName = sess.candidateName || '';
      state.selectedSet = sess.setKey || '';
      state.questions = sess.questions || [];
      state.userAnswers = sess.userAnswers || {};
      state.flagged = new Set(sess.flagged || []);
      state.currentIndex = sess.currentIndex || 0;
      state.timerTotalSeconds = sess.totalSeconds;
      state.examStartEpoch = sess.startEpoch;
      state.warned5Min = remaining <= 300;
      state.warned1Min = remaining <= 60;
      if (remaining <= 0) {
        state.timerRemainingSeconds = 0;
        finishExam('Timed Out (Away)');
        return true;
      }
      state.timerRemainingSeconds = remaining;
      if (confirm('Your exam is in progress. Press OK to submit your test now, or Cancel to continue with your remaining time.')) {
        finishExam('Auto-Submitted (Exited/Refreshed)');
        return true;
      }
      if (dom.examTitle) dom.examTitle.textContent = getSetDisplayName(sess.setKey);
      if (dom.examCandidateName) dom.examCandidateName.textContent = state.candidateName;
      if (state.timerInterval) clearInterval(state.timerInterval);
      updateTimerDisplay();
      state.timerInterval = setInterval(handleTimerTick, 1000);
      renderPalette();
      loadQuestion(state.currentIndex);
      showView('exam');
      return true;
    } catch (e) { }
    return false;
  }

  function checkAutoSubmitNotice() {
    try {
      const raw = sessionStorage.getItem('dmat_auto_submit_figures');
      if (raw) {
        sessionStorage.removeItem('dmat_auto_submit_figures');
        const data = JSON.parse(raw);
        if (data && data.result) {
          state.lastResult = data.result;
          renderResults(data.result);
          renderSubmissionsCount();
          showView('results');
          return true;
        }
      }
    } catch (e) { }
    return false;
  }

  function showAutoSubmitAlert(msg) {
    const card = document.querySelector('#view-results .results-hero-card') || document.getElementById('view-results');
    if (!card) return;
    let existing = document.getElementById('auto-submit-alert-banner');
    if (!existing) {
      existing = document.createElement('div');
      existing.id = 'auto-submit-alert-banner';
      existing.style.cssText = 'background:rgba(239,68,68,0.15); border:1px solid rgba(239,68,68,0.4); color:#fca5a5; padding:12px 18px; border-radius:10px; font-size:13px; font-weight:700; margin-bottom:18px; text-align:center; display:flex; align-items:center; justify-content:center; gap:8px;';
      card.insertBefore(existing, card.firstChild);
    }
    existing.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> <span>${escapeHtml(msg)}</span>`;
  }

  function finishExam(status) {
    if (state.isExamSubmitted) return;
    state.isExamSubmitted = true;
    state.examEndTime = new Date();
    if (state.timerInterval) clearInterval(state.timerInterval);
    try { localStorage.removeItem(FIGURES_SESSION_KEY); } catch (e) { }

    const secondsTaken = state.timerTotalSeconds - state.timerRemainingSeconds;
    const timeTakenFormatted = formatDuration(secondsTaken);
    const timeLeftFormatted = formatDuration(state.timerRemainingSeconds);

    let correctCount = 0;
    const details = state.questions.map(q => {
      const user = state.userAnswers[q.id] || {};
      const sol = q.solution || {};

      const isM5Correct = parseInt(user.m5, 10) === sol.m5;
      const isM6Correct = parseInt(user.m6, 10) === sol.m6;
      const allCorrect = (isM5Correct && isM6Correct);
      if (allCorrect) correctCount++;

      return {
        questionId: q.id,
        ref: q.ref || '',
        setKey: q.setKey || '',
        origIndex: q.origIndex,
        origQNum: q.origQNum,
        subtest: 'figures',
        title: `Question ${q.id}`,
        sequence: q.matrices || q.sequence || [],
        matrices: q.matrices || q.sequence || [],
        optionsM5: q.optionsM5 || [],
        optionsM6: q.optionsM6 || [],
        solution: { m5: parseInt(sol.m5, 10), m6: parseInt(sol.m6, 10) },
        userAnswer: { m5: user.m5 ? parseInt(user.m5, 10) : '', m6: user.m6 ? parseInt(user.m6, 10) : '' },
        isCorrect: allCorrect,
        explanation: q.ruleExplanation || q.explanation || '',
        fieldCorrectness: { m5: isM5Correct, m6: isM6Correct }
      };
    });

    const total = state.questions.length;
    const percentage = Math.round((correctCount / total) * 100);
    const diffDisplay = getSetDisplayName(state.selectedSet);

    const rawSubmission = {
      id: 'sub-' + Date.now(),
      candidateName: state.candidateName,
      candidateEmail: (typeof AuthManager !== 'undefined' && AuthManager.getUser()) ? (AuthManager.getUser().email || '') : '',
      difficulty: diffDisplay,
      difficultyKey: state.selectedSet,
      subtest: 'figures',
      questionCount: total,
      score: correctCount,
      total: total,
      percentage: percentage,
      timeTakenSeconds: secondsTaken,
      timeTakenFormatted: timeTakenFormatted,
      timeLeftFormatted: timeLeftFormatted,
      submittedAt: formatDateTime(state.examEndTime),
      status: status,
      details: details
    };
    const submission = (typeof PortalSubmissionScope !== 'undefined')
      ? PortalSubmissionScope.stampSubmissionOwner(rawSubmission)
      : rawSubmission;

    saveSubmission(submission);

    if (typeof CloudSync !== 'undefined' && CloudSync.broadcastSubmission) {
      CloudSync.broadcastSubmission(submission).catch(() => { });
    }

    state.lastResult = submission;
    renderResults(submission);
    renderSubmissionsCount();
    showView('results');
  }

  function renderResults(res) {
    dom.resCandidate.textContent = res.candidateName;
    dom.resScore.textContent = `${res.score} / ${res.total}`;
    dom.resPercent.textContent = `${res.percentage}%`;
    dom.resTimeTaken.textContent = res.timeTakenFormatted;
    dom.resTimeLeft.textContent = res.timeLeftFormatted;

    dom.resBreakdown.innerHTML = '';
    (res.details || []).forEach((item, idx) => {
      const card = document.createElement('div');
      card.className = `breakdown-item ${item.isCorrect ? 'correct' : 'incorrect'}`;

      if (typeof FiguresRender !== 'undefined') {
        card.innerHTML = FiguresRender.renderBreakdownItem(item, idx, res.details.length);
      }
      dom.resBreakdown.appendChild(card);
    });
  }

  // --- Submissions Persistence & Modal ---
  function isSampleRecord(sub) {
    if (!sub || !sub.id) return true;
    if (sub.id.startsWith('sub-live-')) return true;
    // Check admin-deleted tombstone IDs
    try {
      const deleted = JSON.parse(localStorage.getItem('dmat_deleted_ids') || '[]');
      if (sub && sub.id && deleted.includes(sub.id)) return true;
    } catch (e) { }

    return false;
  }

  function getAllSubmissions() {
    if (typeof CloudSync !== 'undefined' && CloudSync.getLocalList) {
      return CloudSync.getLocalList();
    }
    try {
      const s = localStorage.getItem('dmat_submissions');
      if (s) {
        const arr = JSON.parse(s);
        return arr.filter(x => !isSampleRecord(x));
      }
    } catch (e) { }
    return [];
  }

  function getSubmissions() {
    const all = getAllSubmissions();
    if (typeof PortalSubmissionScope !== 'undefined') {
      return PortalSubmissionScope.filterUserSubmissions(all, PortalSubmissionScope.getCurrentUser(), { excludeSamples: true });
    }
    return [];
  }

  function saveSubmission(sub) {
    const list = getAllSubmissions();
    list.unshift(sub);
    localStorage.setItem('dmat_submissions', JSON.stringify(list));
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
    if (dom.heroSubCount) dom.heroSubCount.textContent = count;
  }

  function openSubmissionsModal() {
    renderSubmissionsTable();
    if (dom.modalSubmissions) dom.modalSubmissions.classList.remove('hidden');
  }

  function closeSubmissionsModal() {
    if (dom.modalSubmissions) dom.modalSubmissions.classList.add('hidden');
  }

  function renderSubmissionsTable() {
    if (!dom.subTableBody) return;
    const query = dom.subSearchInput ? dom.subSearchInput.value.toLowerCase().trim() : '';
    const all = getSubmissions();

    const filtered = all.filter(s => {
      if (!query) return true;
      const diff = (s.difficulty || '').toLowerCase();
      const date = (s.submittedAt || '').toLowerCase();
      return diff.includes(query) || date.includes(query);
    });

    dom.subTableBody.innerHTML = '';
    if (dom.subEmptyState) {
      dom.subEmptyState.classList.toggle('hidden', filtered.length > 0);
    }

    filtered.forEach((sub, idx) => {
      const tr = document.createElement('tr');
      tr.className = 'sub-row-clickable';
      const pct = sub.percentage !== undefined ? sub.percentage : (sub.total ? Math.round((sub.score / sub.total) * 100) : 0);
      const summaryHtml = (typeof PortalSubmissionReview !== 'undefined')
        ? PortalSubmissionReview.renderSummaryCellHtml(sub)
        : '<span style="color:var(--t-45); font-size:11px;">—</span>';

      tr.innerHTML = `
        <td style="color:var(--t-45);">${idx + 1}</td>
        <td><span class="badge-tag-diff">${escapeHtml(sub.difficulty || 'Figure Sequences')}</span></td>
        <td><strong style="color:${pct >= 75 ? '#10b981' : '#f59e0b'};">${sub.score} / ${sub.total}</strong> (${pct}%)</td>
        <td>${summaryHtml}</td>
        <td>${escapeHtml(sub.timeTakenFormatted || '—')}</td>
        <td style="color:var(--t-60); font-size:12px;">${escapeHtml(sub.submittedAt || '—')}</td>
        <td style="text-align:right;"><button type="button" class="sub-review-btn">Review</button></td>
      `;
      tr.addEventListener('click', (e) => {
        const mistakePill = e.target && e.target.closest && e.target.closest('.is-mistake');
        if (typeof PortalSubmissionReview !== 'undefined') {
          PortalSubmissionReview.open(sub, mistakePill ? 'mistakes' : 'all');
        }
      });
      dom.subTableBody.appendChild(tr);
    });
  }

  function exportSubmissionsCsv() {
    const subs = getSubmissions();
    if (!subs.length) {
      alert('No submissions available to export.');
      return;
    }
    const headers = ['Test Set', 'Score', 'Total', 'Percentage', 'Time Taken', 'Submitted At'];
    const rows = subs.map(s => [
      `"${(s.difficulty || '').replace(/"/g, '""')}"`,
      s.score,
      s.total,
      `${s.percentage}%`,
      `"${s.timeTakenFormatted || ''}"`,
      `"${s.submittedAt || ''}"`
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my_figure_submissions_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function formatDuration(totalSeconds) {
    if (isNaN(totalSeconds) || totalSeconds < 0) totalSeconds = 0;
    const m = Math.floor(totalSeconds / 60);
    const s = Math.floor(totalSeconds % 60);
    return `${m}m ${s.toString().padStart(2, '0')}s`;
  }

  function formatDateTime(d) {
    if (!d) d = new Date();
    if (typeof d === 'string') d = new Date(d);
    const y = d.getFullYear();
    const mo = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    const h = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${y}-${mo}-${day} ${h}:${mi}`;
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Auto-init on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
