// ai_tutor.js – Learning Portal "Clara AI" Companion
// Clean, airy, deeply expressive AI Tutor for dMAT (Beginner–Advanced), German (A1–C2), and AI Speaking Coach.

(function () {
  'use strict';

  const CLARA_LOGO_HORIZ = '/assets/clara_horiz.png';
  const CLARA_LOGO_WORDMARK = '/assets/clara_wordmark.png';
  const CLARA_LOGO_MARK = '/assets/clara_mark.png';
  const CLARA_LOGO_STACKED = '/assets/clara_stacked.png';
  const STORAGE_HIST_KEY = 'lp_muse_histories_v1';
  const STORAGE_PROF_KEY = 'lp_muse_profile_v1';

  const Logic = window.ClaraLogic || null;

  function isElementActuallyVisible(el) {
    if (!el || el.classList.contains('hidden')) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function getExamLockState() {
    const viewExam = document.getElementById('view-exam');
    const viewTransition = document.getElementById('view-transition');
    const assessView = document.getElementById('assessView');
    const snapshot = {
      pathname: window.location.pathname || '',
      viewExamVisible: isElementActuallyVisible(viewExam),
      viewTransitionVisible: isElementActuallyVisible(viewTransition),
      assessViewVisible: isElementActuallyVisible(assessView),
      assessAnswersRevealed: Boolean(assessView && assessView.querySelector('.ans-panel.open'))
    };
    if (Logic && typeof Logic.isExamStateActive === 'function') {
      return Logic.isExamStateActive(snapshot);
    }
    if (snapshot.viewExamVisible) {
      return {
        locked: true,
        reason: 'exam',
        title: 'Exam in Progress',
        subtitle: 'Clara AI is paused while you take your test. Submit your test to unlock full step-by-step review.'
      };
    }
    if (snapshot.viewTransitionVisible) {
      return {
        locked: true,
        reason: 'transition',
        title: 'Exam Break in Progress',
        subtitle: 'Your Official Exam is still active between sections. Clara AI unlocks after you submit the final module.'
      };
    }
    if (snapshot.assessViewVisible && !snapshot.assessAnswersRevealed) {
      return {
        locked: true,
        reason: 'assessment',
        title: 'Assessment in Progress',
        subtitle: 'Write your own answers first. Tap "Show All Answers" when finished to unlock Clara AI.'
      };
    }
    return { locked: false, reason: '', title: '', subtitle: '' };
  }

  function getTodayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function getLoggedInUser() {
    try {
      if (window.AuthManager && typeof window.AuthManager.getUser === 'function') {
        return window.AuthManager.getUser() || null;
      }
      const raw = localStorage.getItem('learning_portal_user');
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function getUserDisplayName(u) {
    const user = u === undefined ? getLoggedInUser() : u;
    if (!user) return '';
    const full = String(user.name || '').trim();
    if (full) return full;
    const email = String(user.email || '').trim();
    if (email && email.includes('@')) {
      const local = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
      return local ? local.replace(/\b\w/g, c => c.toUpperCase()) : '';
    }
    return '';
  }

  function getUserFirstName(u) {
    const full = getUserDisplayName(u);
    return full ? full.split(/\s+/)[0] : '';
  }

  function openPortalLoginModal() {
    if (window.AuthManager && typeof window.AuthManager.openModal === 'function') {
      window.AuthManager.openModal({
        message: 'Sign in to chat with Clara AI for dMAT, German A1–C2, and AI Speaking practice.',
        onLoginSuccess: () => {
          syncAuthUI();
          renderAll();
        }
      });
    } else {
      showInlineNotice('Please sign in from the top header to use Clara AI.');
    }
  }

  const DRILL_PHRASES = [
    { cat: 'A1 Basics', de: 'Guten Morgen, wie geht es Ihnen?', en: 'Good morning, how are you?' },
    { cat: 'A1 Basics', de: 'Ich komme aus Indien und lerne Deutsch.', en: 'I come from India and I am learning German.' },
    { cat: 'A1 Basics', de: 'Könnten Sie das bitte etwas langsamer wiederholen?', en: 'Could you please repeat that a bit more slowly?' },
    { cat: 'A1 Basics', de: 'Wie viel kostet das, bitte?', en: 'How much does that cost, please?' },
    { cat: 'Café & Food', de: 'Ich hätte gern eine Tasse Kaffee, bitte.', en: 'I would like a cup of coffee, please.' },
    { cat: 'Café & Food', de: 'Entschuldigung, die Rechnung bitte!', en: 'Excuse me, the bill please!' },
    { cat: 'Directions', de: 'Wo befindet sich der nächste Bahnhof?', en: 'Where is the nearest train station?' },
    { cat: 'Directions', de: 'Gehen Sie geradeaus und dann nach links.', en: 'Go straight ahead and then turn left.' },
    { cat: 'Tricky Sounds', de: 'Ich möchte natürlich Bücher für die Prüfung üben.', en: 'I would of course like to practice books for the exam.' },
    { cat: 'Tricky Sounds', de: 'Die Küche ist schön, groß und gemütlich.', en: 'The kitchen is nice, big, and cozy.' },
    { cat: 'Tricky Sounds', de: 'Zwölf Züge fahren zwischen Zürich und München.', en: 'Twelve trains run between Zurich and Munich.' },
    { cat: 'University', de: 'Ich lerne Deutsch für mein Masterstudium in Deutschland.', en: 'I am learning German for my Master\'s degree in Germany.' },
    { cat: 'University', de: 'Wann beginnt die nächste Vorlesung im Hörsaal?', en: 'When does the next lecture start in the lecture hall?' },
    { cat: 'Doctor', de: 'Ich habe seit gestern Kopfschmerzen und Fieber.', en: 'I have had a headache and fever since yesterday.' },
    { cat: 'Work & Formal', de: 'Vielen Dank für Ihre freundliche Unterstützung.', en: 'Thank you very much for your kind support.' }
  ];

  const SCENARIO_OPTIONS = [
    { id: 'general', label: 'Free Chat', greetDe: 'Hallo! Worüber möchtest du heute sprechen?', greetEn: 'Hey! What would you like to talk about today?' },
    { id: 'cafe', label: 'Café', greetDe: 'Willkommen im Café! Was darf ich Ihnen bringen?', greetEn: 'Welcome to the café! What can I bring you?' },
    { id: 'directions', label: 'Directions', greetDe: 'Hallo! Brauchen Sie Hilfe? Wohin möchten Sie?', greetEn: 'Hello! Need help? Where are you heading?' },
    { id: 'university', label: 'University', greetDe: 'Guten Tag! Warum möchten Sie in Deutschland studieren?', greetEn: 'Good day! Why would you like to study in Germany?' },
    { id: 'doctor', label: 'Doctor', greetDe: 'Guten Tag! Welche Beschwerden haben Sie heute?', greetEn: 'Good day! What symptoms are you having today?' },
    { id: 'job', label: 'Job', greetDe: 'Guten Tag! Erzählen Sie kurz etwas über sich.', greetEn: 'Good day! Tell me briefly about yourself.' },
    { id: 'goethe', label: 'Goethe Oral', greetDe: 'Willkommen zur Prüfung! Bitte stellen Sie sich vor.', greetEn: 'Welcome to the oral exam! Please introduce yourself.' },
    { id: 'shopping', label: 'Shopping', greetDe: 'Hallo! Suchen Sie heute etwas Bestimmtes?', greetEn: 'Hello! Looking for something specific today?' }
  ];

  const STARTERS = {
    dmat: [
      { title: 'Solve a 4-var challenge', sub: 'Step-by-step + verification', prompt: 'Give me one sharp 4-variable dMAT equation challenge and verify the solution.', styleOverride: 'quiz' },
      { title: 'Master 5×5 Latin Squares', sub: 'Fastest elimination flow', prompt: 'Teach me the fastest elimination method for 5×5 Latin Squares.' },
      { title: '25-minute exam pacing', sub: 'Beat the 20Q timer', prompt: 'Give me the exact 25-minute pacing strategy and traps to avoid for dMAT.' }
    ],
    german: [
      { title: 'Crack der / die / das', sub: 'Easy endings & memory hacks', prompt: 'Teach me the easiest endings and memory hacks to master der, die, and das.', styleOverride: 'shortcut' },
      { title: 'Akkusativ vs Dativ', sub: 'Clean table + real examples', prompt: 'Explain Akkusativ vs Dativ with a crisp table and everyday examples.' },
      { title: 'Quick level quiz', sub: 'Test yourself in 10 seconds', prompt: 'Quiz me with one fun German question at my CEFR level.', styleOverride: 'quiz' }
    ]
  };

  const MOOD_ICONS = {
    celebrate: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>',
    impressed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
    proud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
    encouraging: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>',
    curious: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>',
    playful: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
    focused: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    warm: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>'
  };

  function detectDefaultMode() {
    const p = window.location.pathname.toLowerCase();
    if (p.includes('learn') || p.includes('practice') || p.includes('assessment') || p.includes('a1')) return 'german';
    return 'dmat';
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) { return fallback; }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }

  function stripLeakedMeta(raw) {
    let text = String(raw || '');
    if (!/META:/i.test(text) && !/^\s*\]+\s*\r?\n/.test(text)) return text;
    const markerRe = /\[\[?META:\s*/i;
    for (let guard = 0; guard < 5; guard++) {
      const m = markerRe.exec(text);
      if (!m) break;
      const start = m.index;
      let cursor = start + m[0].length;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor++;
      let end = cursor;
      if (text[cursor] === '{') {
        let depth = 0, inStr = false, escaped = false, foundClose = false;
        for (let i = cursor; i < text.length; i++) {
          const ch = text[i];
          if (inStr) {
            if (escaped) escaped = false;
            else if (ch === '\\') escaped = true;
            else if (ch === '"') inStr = false;
          } else {
            if (ch === '"') inStr = true;
            else if (ch === '{') depth++;
            else if (ch === '}') {
              depth--;
              if (depth === 0) { end = i + 1; foundClose = true; break; }
            }
          }
        }
        if (foundClose) {
          while (end < text.length && /[\s\]]/.test(text[end])) end++;
        } else {
          const blankIdx = text.indexOf('\n\n', cursor);
          end = blankIdx !== -1 ? blankIdx + 2 : text.length;
          while (end < text.length && /[\s\]]/.test(text[end])) end++;
        }
      } else {
        const closeIdx = text.indexOf(']]', cursor);
        const nlIdx = text.indexOf('\n', cursor);
        end = (closeIdx !== -1 && (nlIdx === -1 || closeIdx - cursor < 400)) ? closeIdx + 2 : (nlIdx !== -1 ? nlIdx + 1 : text.length);
        while (end < text.length && /[\s\]]/.test(text[end])) end++;
      }
      text = text.slice(0, start) + text.slice(end);
    }
    return text.replace(/^(?:\s*\]+\s*\r?\n)+/, '').trim();
  }

  function sanitizeHistoryList(list) {
    if (!Array.isArray(list)) return { cleaned: [], dirty: false };
    let dirty = false;
    const cleaned = list.slice(-24).map(m => {
      if (m && m.role === 'model' && typeof m.text === 'string') {
        const nextText = stripLeakedMeta(m.text);
        if (nextText !== m.text) {
          dirty = true;
          return { ...m, text: nextText };
        }
      }
      return m;
    });
    return { cleaned, dirty };
  }

  const savedHist = loadJson(STORAGE_HIST_KEY, null);
  const savedProf = loadJson(STORAGE_PROF_KEY, {});
  const hDmat = sanitizeHistoryList(savedHist && savedHist.dmat);
  const hGerman = sanitizeHistoryList(savedHist && savedHist.german);
  const hSpeaking = sanitizeHistoryList(savedHist && savedHist.speaking);
  if (hDmat.dirty || hGerman.dirty || hSpeaking.dirty) {
    saveJson(STORAGE_HIST_KEY, { dmat: hDmat.cleaned, german: hGerman.cleaned, speaking: hSpeaking.cleaned });
  }

  const state = {
    open: false,
    settingsOpen: false,
    mode: detectDefaultMode(),
    histories: {
      dmat: hDmat.cleaned || [],
      german: hGerman.cleaned || [],
      speaking: hSpeaking.cleaned || []
    },
    profile: {
      dmatLevel: savedProf.dmatLevel || 'exam',
      germanLevel: savedProf.germanLevel || 'A1',
      style: savedProf.style || 'explain',
      scenario: savedProf.scenario || 'general',
      xp: Number(savedProf.xp) || 0,
      streak: Number(savedProf.streak) || 0,
      drillsCompleted: Number(savedProf.drillsCompleted) || 0,
      pronScores: Array.isArray(savedProf.pronScores) ? savedProf.pronScores.slice(-10) : [],
      weakWords: Array.isArray(savedProf.weakWords) ? savedProf.weakWords.slice(-10) : [],
      masteredDrills: Array.isArray(savedProf.masteredDrills) ? savedProf.masteredDrills : [],
      dailySpeaking: savedProf.dailySpeaking || null
    },
    mood: 'warm',
    lastReaction: '',
    lastNext: [],
    lastXpGain: 0,
    sending: false,
    slowSpeech: false,
    autoListen: (function () {
      try { return localStorage.getItem('lp_ai_auto_listen') === '1'; } catch (e) { return false; }
    })(),
    showEnglish: (function () {
      try { return localStorage.getItem('lp_ai_show_en') !== '0'; } catch (e) { return true; }
    })(),
    missionTurns: 0,
    missionRewarded: false,
    examLocked: false,
    karaokeTimers: [],
    autoListenTimer: null,
    activeWordContainerId: '',
    drillMode: false,
    drillIndex: 0,
    teacher: (function () {
      try { return localStorage.getItem('lp_ai_teacher') === 'male' ? 'male' : 'female'; } catch (e) { return 'female'; }
    })(),
    recording: false,
    cancelRecording: false,
    speakingNow: false,
    voiceStatus: 'idle',
    lastYou: '',
    lastDe: 'Hallo! Ich bin Clara AI. Tippe auf das Mikrofon!',
    lastEn: 'Hey! I am Clara AI. Tap the mic to start talking!',
    lastTip: '',
    lastScore: null,
    lastBetter: '',
    noticeText: '',
    noticeTimer: null,
    moodTimer: null,
    recognition: null,
    mediaRecorder: null,
    audioChunks: [],
    audioStream: null,
    activeAudio: null,
    player: null,
    lipSyncRaf: null,
    ttsReqId: 0,
    imageBase64: '',
    imageMime: '',
    imageName: ''
  };

  function getDefaultGreeting() {
    const first = getUserFirstName();
    return first
      ? {
          de: `Hallo ${first}! Ich bin Clara AI. Tippe auf das Mikrofon!`,
          en: `Hey ${first}! I am Clara AI. Tap the mic to start talking!`
        }
      : {
          de: 'Hallo! Ich bin Clara AI. Tippe auf das Mikrofon!',
          en: 'Hey! I am Clara AI. Tap the mic to start talking!'
        };
  }
  {
    const g = getDefaultGreeting();
    state.lastDe = g.de;
    state.lastEn = g.en;
  }

  function getMuseLevel() {
    return Math.floor(state.profile.xp / 100) + 1;
  }

  function getLevelPct() {
    return state.profile.xp % 100;
  }

  function persistHistories() {
    saveJson(STORAGE_HIST_KEY, {
      dmat: state.histories.dmat.filter(m => !m.isThinking).slice(-24),
      german: state.histories.german.filter(m => !m.isThinking).slice(-24),
      speaking: state.histories.speaking.filter(m => !m.isThinking).slice(-24)
    });
  }

  function persistProfile() {
    saveJson(STORAGE_PROF_KEY, state.profile);
  }

  function getActiveLevel(mode) {
    return mode === 'dmat' ? (state.profile.dmatLevel || 'exam') : (state.profile.germanLevel || 'A1');
  }

  function getAvgPronScore() {
    const arr = state.profile.pronScores;
    if (!arr || !arr.length) return null;
    return Math.round(arr.reduce((a, b) => a + Number(b || 0), 0) / arr.length);
  }

  function getTeacherMeta() {
    if (state.teacher === 'male') {
      return { name: 'Clara AI', idle: '/assets/lukas_idle.png', speak: '/assets/lukas_speak.png', think: '/assets/lukas_think.png' };
    }
    return { name: 'Clara AI', idle: '/assets/anna_idle.png', speak: '/assets/anna_speak.png', think: '/assets/anna_think.png' };
  }

  function getPageContext() {
    const p = window.location.pathname.toLowerCase();
    let page = 'Portal Home';
    if (p.includes('official_exam')) page = 'dMAT Official 20Q Exam';
    else if (p.includes('figure')) page = 'dMAT Figure Sequences';
    else if (p.includes('latin')) page = 'dMAT 5×5 Latin Squares';
    else if (p.includes('math')) page = 'dMAT Equations';
    else if (p.includes('subject')) page = 'dMAT Subjects';
    else if (p.includes('dmat')) page = 'dMAT Hub';
    else if (p.includes('learn')) page = 'German A1 Lessons';
    else if (p.includes('practice')) page = 'German Practice';
    else if (p.includes('assessment')) page = 'German Assessment';
    else if (p.includes('a1')) page = 'German A1 Hub';

    const hEl = document.querySelector('#panelTitle, main h1, .lesson-viewer h2, .viewer-title, .lesson-item.active .lesson-name, h1');
    const title = (hEl && hEl.textContent) ? hEl.textContent.trim().slice(0, 120) : '';
    const subEl = document.querySelector('#panelSub');
    const activeLesson = document.querySelector('.lesson-item.active .lesson-name');
    const topic = (subEl && subEl.textContent)
      ? `Lesson: ${subEl.textContent.trim().slice(0, 100)}`
      : (activeLesson && activeLesson.textContent)
        ? `Lesson: ${activeLesson.textContent.trim().slice(0, 100)}`
        : '';
    return { page, title, topic };
  }

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function showInlineNotice(msg) {
    state.noticeText = msg || '';
    const el = document.getElementById('lp-ai-notice');
    if (!el) return;
    el.textContent = state.noticeText;
    el.classList.toggle('show', !!state.noticeText);
    if (state.noticeTimer) clearTimeout(state.noticeTimer);
    if (state.noticeText) {
      state.noticeTimer = setTimeout(() => {
        state.noticeText = '';
        if (el) el.classList.remove('show');
      }, 4000);
    }
  }

  function triggerMoodReaction(mood, reaction, xpGain) {
    const valid = MOOD_ICONS[mood] ? mood : 'warm';
    state.mood = valid;
    state.lastReaction = reaction || '';
    const prevLv = getMuseLevel();
    if (xpGain && xpGain > 0) {
      state.profile.xp += xpGain;
      state.profile.streak += 1;
      state.lastXpGain = xpGain;
      persistProfile();
    }
    const leveledUp = getMuseLevel() > prevLv;

    const panel = document.getElementById('lp-ai-panel');
    if (panel) {
      panel.setAttribute('data-mood', valid);
      panel.classList.remove('mood-pop');
      void panel.offsetWidth;
      panel.classList.add('mood-pop');
      if (state.moodTimer) clearTimeout(state.moodTimer);
      state.moodTimer = setTimeout(() => panel.classList.remove('mood-pop'), 950);
    }

    const headAvatar = document.getElementById('lp-muse-head-avatar');
    if (headAvatar) {
      headAvatar.classList.remove('reacting');
      void headAvatar.offsetWidth;
      headAvatar.classList.add('reacting');
      setTimeout(() => headAvatar.classList.remove('reacting'), 800);
    }

    if (leveledUp) {
      showInlineNotice(`Level Up! You reached Clara AI Level ${getMuseLevel()}`);
    }
    renderHeaderMeta();
  }

  function awardXpFloat(xpGain) {
    const badge = document.getElementById('lp-muse-xp-float');
    if (!badge || !xpGain) return;
    badge.textContent = `+${xpGain} XP`;
    badge.classList.remove('pop');
    void badge.offsetWidth;
    badge.classList.add('pop');
  }

  function parseSpeakingReply(raw) {
    const text = stripLeakedMeta(raw).trim();
    const deMatch = text.match(/DE:\s*([\s\S]*?)(?=\n\s*(?:EN:|Tip:|Score:|Better:)|$)/i);
    const enMatch = text.match(/EN:\s*([\s\S]*?)(?=\n\s*(?:Tip:|Score:|Better:)|$)/i);
    const tipMatch = text.match(/Tip:\s*([\s\S]*?)(?=\n\s*(?:Score:|Better:)|$)/i);
    const scoreMatch = text.match(/Score:\s*(\d{1,3})/i);
    const betterMatch = text.match(/Better:\s*([\s\S]*?)$/i);
    const de = deMatch ? deMatch[1].trim() : text.replace(/\[Tip:[\s\S]*?\]/gi, '').trim();
    const en = enMatch ? enMatch[1].trim() : '';
    const tip = tipMatch ? tipMatch[1].trim() : '';
    const scoreRaw = scoreMatch ? parseInt(scoreMatch[1], 10) : null;
    const score = (scoreRaw !== null && Number.isFinite(scoreRaw)) ? Math.max(0, Math.min(100, scoreRaw)) : null;
    const better = betterMatch ? betterMatch[1].trim() : '';
    return { de, en, tip, score, better };
  }

  const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  (function preloadTeachers() {
    [
      '/assets/anna_idle.png', '/assets/anna_speak.png', '/assets/anna_think.png',
      '/assets/lukas_idle.png', '/assets/lukas_speak.png', '/assets/lukas_think.png'
    ].forEach(src => { const im = new Image(); im.src = src; });
  })();

  function unlockAudioPlayback() {
    if (!state.player) {
      state.player = new Audio();
      state.player.preload = 'auto';
    }
    try {
      if (!state.player.src || state.player.paused) {
        state.player.src = SILENT_WAV;
        state.player.volume = 0;
        const p = state.player.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (e) {}
    if ('speechSynthesis' in window) {
      try {
        const unlock = new SpeechSynthesisUtterance('');
        unlock.volume = 0;
        window.speechSynthesis.speak(unlock);
      } catch (e) {}
    }
  }

  function updateTeacherUI() {
    const meta = getTeacherMeta();
    [
      { id: 'lp-ai-teacher-img', src: meta.idle },
      { id: 'lp-ai-teacher-img-speak', src: meta.speak },
      { id: 'lp-ai-teacher-img-think', src: meta.think }
    ].forEach(({ id, src }) => {
      const el = document.getElementById(id);
      if (el && el.getAttribute('src') !== src) {
        el.setAttribute('src', src);
        el.setAttribute('alt', 'Clara AI');
      }
    });
    const headImg = document.getElementById('lp-muse-head-img');
    if (headImg && headImg.getAttribute('src') !== CLARA_LOGO_MARK) {
      headImg.setAttribute('src', CLARA_LOGO_MARK);
      headImg.setAttribute('alt', 'Clara AI');
    }
    document.querySelectorAll('.lp-ai-teacher-opt').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-teacher') === state.teacher);
    });
  }

  function getDailyGoal() {
    if (Logic && typeof Logic.getDailySpeakingState === 'function') {
      return Logic.getDailySpeakingState(state.profile.dailySpeaking, getTodayIso(), 5);
    }
    const today = getTodayIso();
    const s = state.profile.dailySpeaking;
    const turns = (s && s.date === today) ? Math.max(0, Number(s.turns) || 0) : 0;
    return { date: today, turns, goal: 5, completed: turns >= 5, pct: Math.min(100, Math.round((turns / 5) * 100)) };
  }

  function incrementDailySpeakingTurn() {
    const cur = getDailyGoal();
    const nextTurns = cur.turns + 1;
    state.profile.dailySpeaking = { date: cur.date, turns: nextTurns };
    persistProfile();
    if (nextTurns === cur.goal) {
      showInlineNotice(`Daily speaking goal hit! ${cur.goal}/${cur.goal} turns complete.`);
      triggerMoodReaction('celebrate', `Daily goal complete — ${cur.goal} turns!`, 15);
      awardXpFloat(15);
    }
    renderMissionAndGoal();
  }

  function getMissionState() {
    if (Logic && typeof Logic.computeMissionProgress === 'function') {
      return Logic.computeMissionProgress(state.profile.scenario, state.missionTurns);
    }
    return {
      title: 'Conversation',
      steps: ['Say hello', 'Reply in German', 'Keep chatting', 'Wrap up'],
      starters: ['Hallo! Mir geht es gut.', 'Wie geht es dir?'],
      completedSteps: Math.min(4, state.missionTurns),
      totalSteps: 4,
      activeIndex: Math.min(3, state.missionTurns),
      activeLabel: state.missionTurns >= 4 ? 'Mission complete!' : 'Keep speaking in German',
      pct: Math.min(100, Math.round((Math.min(4, state.missionTurns) / 4) * 100)),
      done: state.missionTurns >= 4
    };
  }

  function renderMissionAndGoal() {
    const titleEl = document.getElementById('lp-spk-mission-title');
    const stepCountEl = document.getElementById('lp-spk-mission-count');
    const stepLblEl = document.getElementById('lp-spk-mission-step');
    const barsEl = document.getElementById('lp-spk-mission-bars');
    const goalLbl = document.getElementById('lp-spk-goal-lbl');
    const goalFill = document.getElementById('lp-spk-goal-fill');

    const mission = getMissionState();
    const goal = getDailyGoal();

    if (titleEl) titleEl.textContent = mission.title;
    if (stepCountEl) stepCountEl.textContent = `${mission.completedSteps}/${mission.totalSteps}`;
    if (stepLblEl) stepLblEl.textContent = mission.activeLabel;
    if (barsEl) {
      barsEl.innerHTML = mission.steps.map((_, idx) => {
        const cls = idx < mission.completedSteps ? 'done' : (idx === mission.activeIndex && !mission.done ? 'active' : '');
        return `<span class="${cls}"></span>`;
      }).join('');
    }
    if (goalLbl) goalLbl.textContent = goal.completed ? `Goal ${goal.turns}/${goal.goal} ✓` : `Today ${goal.turns}/${goal.goal}`;
    if (goalFill) goalFill.style.width = `${goal.pct}%`;
  }

  function pickGermanVoice() {
    const voices = ('speechSynthesis' in window && window.speechSynthesis.getVoices()) || [];
    if (Logic && typeof Logic.pickBestGermanVoice === 'function') {
      return Logic.pickBestGermanVoice(voices, state.teacher);
    }
    const deVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('de'));
    if (!deVoices.length) return null;
    const femaleHints = /anna|hedda|katja|amala|amelie|helena|marlene|vicki|petra|female|frau|claudia|julia|sarah|eva/i;
    const maleHints = /stefan|markus|martin|conrad|killian|daniel|hans|yannick|male|herr|klaus|jonas|lukas|florian/i;
    return state.teacher === 'male'
      ? (deVoices.find(v => maleHints.test(v.name)) || deVoices[0])
      : (deVoices.find(v => femaleHints.test(v.name)) || deVoices[0]);
  }

  function setVoiceStatus(status) {
    state.voiceStatus = status;
    const frame = document.getElementById('lp-ai-teacher-frame');
    const orb = document.getElementById('lp-ai-orb-btn');
    const lbl = document.getElementById('lp-ai-voice-status');
    const icon = document.getElementById('lp-ai-orb-icon');
    const headImg = document.getElementById('lp-muse-head-img');
    if (headImg && headImg.getAttribute('src') !== CLARA_LOGO_MARK) {
      headImg.setAttribute('src', CLARA_LOGO_MARK);
    }
    if (frame) {
      frame.classList.remove('listening', 'thinking', 'speaking');
      if (status !== 'idle') frame.classList.add(status);
    }
    if (orb) {
      orb.classList.remove('listening', 'thinking', 'speaking');
      if (status !== 'idle') orb.classList.add(status);
    }
    if (lbl) {
      lbl.textContent = status === 'listening'
        ? 'Listening… tap to finish'
        : status === 'thinking'
          ? 'Clara AI is thinking…'
          : status === 'speaking'
            ? 'Clara AI is speaking… tap to interrupt'
            : 'Tap mic to speak · tap any word to hear it';
    }
    if (icon) {
      if (status === 'listening') {
        icon.innerHTML = `<rect x="6" y="6" width="12" height="12" rx="3" fill="currentColor" stroke="none"/>`;
      } else if (status === 'speaking') {
        icon.innerHTML = `<line x1="6" y1="9" x2="6" y2="15" stroke-width="2.5"/><line x1="10" y1="5" x2="10" y2="19" stroke-width="2.5"/><line x1="14" y1="7" x2="14" y2="17" stroke-width="2.5"/><line x1="18" y1="10" x2="18" y2="14" stroke-width="2.5"/>`;
      } else {
        icon.innerHTML = `<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>`;
      }
    }
  }

  function clearKaraokeTimers() {
    if (Array.isArray(state.karaokeTimers)) {
      state.karaokeTimers.forEach(id => clearTimeout(id));
    }
    state.karaokeTimers = [];
    if (state.autoListenTimer) {
      clearTimeout(state.autoListenTimer);
      state.autoListenTimer = null;
    }
    document.querySelectorAll('.lp-spk-word.active').forEach(el => el.classList.remove('active'));
  }

  function highlightCaptionWord(containerId, wordIndex) {
    if (!containerId) return;
    const container = document.getElementById(containerId);
    if (!container) return;
    container.querySelectorAll('.lp-spk-word').forEach(el => {
      el.classList.toggle('active', Number(el.getAttribute('data-widx')) === wordIndex);
    });
  }

  function buildClickableGermanWords(container, text, containerId) {
    if (!container) return;
    container.innerHTML = '';
    const tokens = (Logic && typeof Logic.tokenizeCaptionWords === 'function')
      ? Logic.tokenizeCaptionWords(text)
      : String(text || '').split(/\s+/).filter(Boolean).map((raw, index) => ({ index, raw, clean: raw.replace(/[.,!?;:"„“‚‘'()[\]{}]+/g, '') || raw }));

    tokens.forEach((tok) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lp-spk-word';
      btn.setAttribute('data-widx', String(tok.index));
      btn.setAttribute('data-word', tok.clean);
      btn.setAttribute('title', `Tap to hear "${tok.clean}" (tap again for slow 0.75x)`);
      btn.textContent = tok.raw;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (getExamLockState().locked) { syncExamLockUI(); return; }
        unlockAudioPlayback();
        const step = btn.getAttribute('data-wstep') === '1' ? 1 : 0;
        const playSlow = step === 1;
        btn.setAttribute('data-wstep', playSlow ? '0' : '1');
        container.querySelectorAll('.lp-spk-word.active').forEach(x => x.classList.remove('active'));
        btn.classList.add('active');
        speakGerman(tok.clean, false, {
          slow: playSlow,
          skipAutoListen: true,
          onEnd: () => { btn.classList.remove('active'); }
        });
      });
      container.appendChild(btn);
    });
    container.setAttribute('data-word-host', containerId);
  }

  function renderVoiceCaptions() {
    const reactEl = document.getElementById('lp-ai-cap-react');
    const deEl = document.getElementById('lp-ai-cap-de');
    const enEl = document.getElementById('lp-ai-cap-en');
    const tipEl = document.getElementById('lp-ai-cap-tip');
    const betterEl = document.getElementById('lp-ai-cap-better');
    const scoreEl = document.getElementById('lp-ai-cap-score');
    const youEl = document.getElementById('lp-ai-cap-you');
    const nextEl = document.getElementById('lp-ai-cap-next');
    const enBtn = document.getElementById('lp-spk-en-btn');

    if (reactEl) {
      if (state.lastReaction) {
        reactEl.innerHTML = `<span class="lp-mood-ico">${MOOD_ICONS[state.mood] || MOOD_ICONS.warm}</span><span>${escapeHtml(state.lastReaction)}</span>`;
        reactEl.className = `lp-muse-react mood-${state.mood}`;
        reactEl.style.display = 'inline-flex';
      } else {
        reactEl.style.display = 'none';
      }
    }
    if (deEl) {
      buildClickableGermanWords(deEl, state.lastDe || '', 'lp-ai-cap-de');
    }
    if (enEl) {
      enEl.textContent = state.lastEn || '';
      enEl.style.display = state.lastEn ? 'block' : 'none';
      enEl.classList.toggle('masked', !state.showEnglish);
      enEl.title = state.showEnglish ? 'English translation' : 'Tap to peek English translation';
    }
    if (enBtn) {
      enBtn.classList.toggle('active', state.showEnglish);
      enBtn.textContent = state.showEnglish ? 'EN On' : 'EN Off';
    }
    if (scoreEl) {
      if (state.lastScore !== null) {
        scoreEl.textContent = `${state.lastScore}%`;
        scoreEl.style.display = 'inline-flex';
      } else {
        scoreEl.style.display = 'none';
      }
    }
    if (tipEl) {
      tipEl.textContent = state.lastTip ? `Teacher tip: ${state.lastTip}` : '';
      tipEl.style.display = state.lastTip ? 'block' : 'none';
    }
    if (betterEl) {
      betterEl.textContent = state.lastBetter ? `More natural: "${state.lastBetter}"` : '';
      betterEl.style.display = state.lastBetter ? 'block' : 'none';
    }
    if (youEl) {
      youEl.textContent = state.lastYou ? `You: "${state.lastYou}"` : '';
      youEl.style.display = state.lastYou ? 'block' : 'none';
    }
    if (nextEl) {
      nextEl.innerHTML = '';
      const starters = (state.lastNext && state.lastNext.length)
        ? state.lastNext.slice(0, 3)
        : (getMissionState().starters || []).slice(0, 3);
      if (starters.length && !state.drillMode) {
        starters.forEach(label => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lp-muse-next-chip';
          b.textContent = label;
          b.addEventListener('click', () => {
            if (getExamLockState().locked) { syncExamLockUI(); return; }
            unlockAudioPlayback();
            state.lastYou = label;
            renderVoiceCaptions();
            sendMessage(label);
          });
          nextEl.appendChild(b);
        });
        nextEl.style.display = 'flex';
      } else {
        nextEl.style.display = 'none';
      }
    }
  }

  function resetPoseAnim() {
    const speakEl = document.getElementById('lp-ai-teacher-img-speak');
    const wrapEl = document.getElementById('lp-ai-teacher-canvas-wrap');
    if (speakEl) speakEl.style.opacity = '';
    if (wrapEl) wrapEl.style.transform = '';
  }

  function stopSpeaking() {
    state.ttsReqId++;
    state.speakingNow = false;
    clearKaraokeTimers();
    if (state.lipSyncRaf) {
      cancelAnimationFrame(state.lipSyncRaf);
      state.lipSyncRaf = null;
    }
    resetPoseAnim();
    const audio = state.player || state.activeAudio;
    if (audio) {
      try {
        audio.onplay = null;
        audio.onended = null;
        audio.onerror = null;
        audio.pause();
        if (audio._blobUrl) {
          URL.revokeObjectURL(audio._blobUrl);
          audio._blobUrl = '';
        }
      } catch (e) {}
    }
    state.activeAudio = null;
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  function startFallbackLipSync() {
    if (state.lipSyncRaf) cancelAnimationFrame(state.lipSyncRaf);
    const speakEl = document.getElementById('lp-ai-teacher-img-speak');
    const wrapEl = document.getElementById('lp-ai-teacher-canvas-wrap');
    const loop = () => {
      if (!state.speakingNow) { resetPoseAnim(); return; }
      const t = performance.now() / 1000;
      const pulse = Math.abs(Math.sin(t * 9.5)) * 0.65 + Math.abs(Math.sin(t * 4.2)) * 0.35;
      if (speakEl) speakEl.style.opacity = (0.35 + pulse * 0.65).toFixed(2);
      if (wrapEl) {
        wrapEl.style.transform = `translateY(${(-pulse * 2.2).toFixed(1)}px) rotate(${(Math.sin(t * 3.1) * 1.1).toFixed(2)}deg) scale(1.02)`;
      }
      state.lipSyncRaf = requestAnimationFrame(loop);
    };
    state.lipSyncRaf = requestAnimationFrame(loop);
  }

  const ttsCache = new Map();

  function scheduleEstimatedKaraoke(containerId, sentenceText, wordOffset, rate, reqId) {
    if (!containerId || !sentenceText) return;
    const tokens = (Logic && typeof Logic.tokenizeCaptionWords === 'function')
      ? Logic.tokenizeCaptionWords(sentenceText)
      : String(sentenceText).split(/\s+/).filter(Boolean).map((raw, index) => ({ index, raw }));
    const timings = (Logic && typeof Logic.estimateWordTimings === 'function')
      ? Logic.estimateWordTimings(tokens, rate)
      : tokens.map((t, i) => ({ index: i, startMs: i * 310 }));
    timings.forEach((tm) => {
      const id = setTimeout(() => {
        if (reqId !== state.ttsReqId || !state.speakingNow) return;
        highlightCaptionWord(containerId, wordOffset + tm.index);
      }, tm.startMs);
      state.karaokeTimers.push(id);
    });
  }

  function speakWithBrowserTTS(spoken, onVoiceState, reqId, opts) {
    const onEnd = opts && typeof opts.onEnd === 'function' ? opts.onEnd : null;
    const karaokeId = opts && opts.karaokeId ? opts.karaokeId : '';
    if (reqId !== state.ttsReqId) { if (onEnd) onEnd(); return; }
    if (!('speechSynthesis' in window) || !spoken) {
      if (onVoiceState && !state.recording && !state.sending) setVoiceStatus('idle');
      if (onEnd) onEnd();
      return;
    }

    const isSlow = (opts && typeof opts.slow === 'boolean') ? opts.slow : state.slowSpeech;
    // Slightly gentler teacher cadence so every German syllable lands clearly
    const rate = isSlow ? 0.72 : 0.94;
    const sentences = (Logic && typeof Logic.splitTeacherSentences === 'function')
      ? Logic.splitTeacherSentences(spoken)
      : [spoken];
    const deVoice = pickGermanVoice();
    const hasMale = Boolean(deVoice && /stefan|markus|martin|conrad|killian|daniel|hans|yannick|male|herr|klaus|jonas|lukas|florian/i.test(deVoice.name));

    window.speechSynthesis.cancel();
    let idx = 0;
    let wordOffset = 0;

    const speakNext = () => {
      if (reqId !== state.ttsReqId) return;
      if (idx >= sentences.length) {
        state.speakingNow = false;
        clearKaraokeTimers();
        if (onVoiceState && !state.recording && !state.sending) setVoiceStatus('idle');
        if (onEnd) onEnd();
        return;
      }
      const chunk = sentences[idx];
      const chunkTokens = (Logic && typeof Logic.tokenizeCaptionWords === 'function')
        ? Logic.tokenizeCaptionWords(chunk)
        : chunk.split(/\s+/).filter(Boolean).map((raw, i) => ({ index: i, raw, start: 0 }));
      const chunkWordOffset = wordOffset;
      wordOffset += chunkTokens.length;

      const utter = new SpeechSynthesisUtterance(chunk);
      utter.lang = 'de-DE';
      utter.rate = rate;
      if (deVoice) utter.voice = deVoice;
      utter.pitch = state.teacher === 'male' ? (hasMale ? 0.90 : 0.58) : 1.04;

      let sawBoundary = false;
      utter.onstart = () => {
        if (reqId !== state.ttsReqId) return;
        state.speakingNow = true;
        if (onVoiceState) setVoiceStatus('speaking');
        startFallbackLipSync();
        if (karaokeId) {
          highlightCaptionWord(karaokeId, chunkWordOffset);
          scheduleEstimatedKaraoke(karaokeId, chunk, chunkWordOffset, rate, reqId);
        }
      };
      utter.onboundary = (ev) => {
        if (reqId !== state.ttsReqId || !karaokeId || ev.name !== 'word') return;
        if (!sawBoundary) {
          sawBoundary = true;
          state.karaokeTimers.forEach(id => clearTimeout(id));
          state.karaokeTimers = [];
        }
        const ci = typeof ev.charIndex === 'number' ? ev.charIndex : 0;
        let matchIdx = 0;
        for (let t = 0; t < chunkTokens.length; t++) {
          if (chunkTokens[t].start <= ci + 1) matchIdx = t;
          else break;
        }
        highlightCaptionWord(karaokeId, chunkWordOffset + matchIdx);
      };
      const finishChunk = () => {
        if (reqId !== state.ttsReqId) return;
        idx++;
        if (idx < sentences.length) {
          // Natural teacher breathing pause between sentences
          const pauseMs = isSlow ? 320 : 210;
          const tid = setTimeout(speakNext, pauseMs);
          state.karaokeTimers.push(tid);
        } else {
          state.speakingNow = false;
          clearKaraokeTimers();
          if (onVoiceState && !state.recording && !state.sending) setVoiceStatus('idle');
          if (onEnd) onEnd();
        }
      };
      utter.onend = finishChunk;
      utter.onerror = finishChunk;
      window.speechSynthesis.speak(utter);
    };

    speakNext();
  }

  async function speakGerman(text, onVoiceState, opts) {
    const onEnd = opts && typeof opts.onEnd === 'function' ? opts.onEnd : null;
    if (getExamLockState().locked) {
      syncExamLockUI();
      if (onEnd) onEnd();
      return;
    }
    if (!text) { if (onEnd) onEnd(); return; }
    stopSpeaking();
    const reqId = state.ttsReqId;
    const isSlow = (opts && typeof opts.slow === 'boolean') ? opts.slow : state.slowSpeech;
    const karaokeId = (opts && opts.karaokeId) ? opts.karaokeId : (onVoiceState && !state.drillMode ? 'lp-ai-cap-de' : '');
    const spoken = stripLeakedMeta(text).replace(/\[Tip:[\s\S]*?\]/gi, '').replace(/[#*_`>~|]+/g, ' ').trim().slice(0, 560);
    if (!spoken) { if (onEnd) onEnd(); return; }
    if (onVoiceState) setVoiceStatus('speaking');

    const maybeAutoListen = () => {
      if (opts && opts.skipAutoListen) return;
      if (onVoiceState && state.autoListen && !state.drillMode && state.mode === 'speaking' && !state.recording && !state.sending && state.open && !getExamLockState().locked) {
        if (state.autoListenTimer) clearTimeout(state.autoListenTimer);
        state.autoListenTimer = setTimeout(() => {
          if (!state.speakingNow && !state.recording && !state.sending && state.autoListen && state.mode === 'speaking' && state.open && !getExamLockState().locked) {
            toggleMic();
          }
        }, 620);
      }
    };

    try {
      const cacheKey = `${state.teacher}:${isSlow ? '1' : '0'}:${spoken}`;
      let blob = ttsCache.get(cacheKey);
      if (!blob) {
        let resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: spoken, gender: state.teacher, slow: isSlow })
        });
        if (reqId !== state.ttsReqId) { if (onEnd) onEnd(); return; }
        if (!resp.ok) throw new Error('TTS HTTP ' + resp.status);
        blob = await resp.blob();
        if (reqId !== state.ttsReqId || !blob || blob.size < 200) throw new Error('Empty TTS');
        if (ttsCache.size >= 40) ttsCache.delete(ttsCache.keys().next().value);
        ttsCache.set(cacheKey, blob);
      }
      const blobUrl = URL.createObjectURL(blob);
      if (!state.player) { state.player = new Audio(); state.player.preload = 'auto'; }
      const audio = state.player;
      if (audio._blobUrl) try { URL.revokeObjectURL(audio._blobUrl); } catch (e) {}
      audio._blobUrl = blobUrl;
      audio.volume = 1;
      audio.src = blobUrl;
      state.activeAudio = audio;
      const cleanup = (notify) => {
        if (reqId !== state.ttsReqId) return;
        state.speakingNow = false;
        clearKaraokeTimers();
        if (state.lipSyncRaf) { cancelAnimationFrame(state.lipSyncRaf); state.lipSyncRaf = null; }
        try { URL.revokeObjectURL(blobUrl); } catch (e) {}
        audio._blobUrl = '';
        if (state.activeAudio === audio) state.activeAudio = null;
        if (onVoiceState && !state.recording && !state.sending) setVoiceStatus('idle');
        if (notify) {
          if (onEnd) onEnd();
          else maybeAutoListen();
        }
      };
      audio.onplay = () => {
        if (reqId !== state.ttsReqId) return;
        state.speakingNow = true;
        if (onVoiceState) setVoiceStatus('speaking');
        startFallbackLipSync();
        if (karaokeId) scheduleEstimatedKaraoke(karaokeId, spoken, 0, isSlow ? 0.72 : 0.94, reqId);
      };
      audio.onended = () => cleanup(true);
      audio.onerror = () => {
        cleanup(false);
        speakWithBrowserTTS(spoken, onVoiceState, reqId, {
          ...opts,
          karaokeId,
          onEnd: () => {
            if (onEnd) onEnd();
            else maybeAutoListen();
          }
        });
      };
      await audio.play();
    } catch (err) {
      if (reqId !== state.ttsReqId) { if (onEnd) onEnd(); return; }
      speakWithBrowserTTS(spoken, onVoiceState, reqId, {
        ...opts,
        karaokeId,
        onEnd: () => {
          if (onEnd) onEnd();
          else maybeAutoListen();
        }
      });
    }
  }

  function buildWidget() {
    if (document.getElementById('lp-ai-panel')) return;

    const fab = document.createElement('button');
    fab.id = 'lp-ai-fab';
    fab.type = 'button';
    fab.className = 'lp-ai-fab';
    fab.setAttribute('aria-label', 'Open Clara AI');
    fab.innerHTML = `<img class="lp-clara-fab-logo" src="${CLARA_LOGO_HORIZ}" alt="Clara AI" />`;

    const panel = document.createElement('div');
    panel.id = 'lp-ai-panel';
    panel.className = 'lp-ai-panel';
    panel.setAttribute('data-mood', state.mood);
    panel.innerHTML = `
      <div class="lp-ai-header">
        <div class="lp-ai-brand">
          <div class="lp-muse-head-avatar lp-clara-mark-orb" id="lp-muse-head-avatar">
            <img id="lp-muse-head-img" src="${CLARA_LOGO_MARK}" alt="Clara AI" />
            <span class="lp-muse-mood-dot" id="lp-muse-mood-dot"></span>
          </div>
          <div class="lp-muse-head-copy">
            <div class="lp-ai-title" id="lp-ai-title">
              <img class="lp-clara-head-logo" src="${CLARA_LOGO_WORDMARK}" alt="Clara AI" />
            </div>
            <div class="lp-muse-meta-row">
              <span class="lp-ai-sub" id="lp-ai-sub">Lv 1 · 0 XP</span>
              <span class="lp-muse-xp-float" id="lp-muse-xp-float"></span>
            </div>
            <div class="lp-muse-xp-track"><div class="lp-muse-xp-fill" id="lp-muse-xp-fill"></div></div>
          </div>
        </div>
        <div class="lp-ai-header-actions">
          <button type="button" class="lp-muse-lvl-btn" id="lp-muse-settings-btn" title="Level, Mode &amp; Voice Settings" aria-label="Clara AI Settings">
            <span id="lp-muse-lvl-lbl">Exam</span>
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          <button type="button" class="lp-ai-icon-btn" id="lp-ai-clear" title="New conversation" aria-label="New conversation">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
          </button>
          <button type="button" class="lp-ai-icon-btn" id="lp-ai-close" title="Close" aria-label="Close">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
      </div>

      <div class="lp-clara-auth-gate" id="lp-clara-auth-gate">
        <img class="lp-clara-gate-logo" src="${CLARA_LOGO_STACKED}" alt="Clara AI" />
        <div class="lp-clara-gate-title">Sign in to use Clara AI</div>
        <div class="lp-clara-gate-sub">Log in with your portal account to chat with Clara AI, practice German A1–C2, and train for dMAT.</div>
        <button type="button" class="lp-clara-gate-btn" id="lp-clara-gate-signin">Sign In to Continue</button>
      </div>

      <div class="lp-clara-exam-gate" id="lp-clara-exam-gate" role="status" aria-live="polite">
        <div class="lp-clara-lock-orb" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        </div>
        <div class="lp-clara-gate-title" id="lp-clara-exam-gate-title">Exam in Progress</div>
        <div class="lp-clara-gate-sub" id="lp-clara-exam-gate-sub">Clara AI is paused while you take your test so your practice stays honest. Submit your test to unlock full step-by-step review.</div>
        <div class="lp-clara-exam-pill">Focus Mode Active</div>
      </div>

      <div class="lp-muse-popover" id="lp-muse-popover">
        <div class="lp-muse-pop-group">
          <span class="lp-muse-pop-label">Voice</span>
          <div class="lp-muse-pop-row">
            <button type="button" class="lp-ai-teacher-opt" data-teacher="female">Female</button>
            <button type="button" class="lp-ai-teacher-opt" data-teacher="male">Male</button>
          </div>
        </div>
        <div class="lp-muse-pop-group" id="lp-muse-pop-level-group">
          <span class="lp-muse-pop-label" id="lp-muse-pop-level-lbl">Level</span>
          <div class="lp-muse-pop-row" id="lp-muse-pop-levels"></div>
        </div>
        <div class="lp-muse-pop-group" id="lp-muse-pop-style-group">
          <span class="lp-muse-pop-label">Coaching Style</span>
          <div class="lp-muse-pop-row" id="lp-muse-pop-styles"></div>
        </div>
        <div class="lp-muse-pop-group" id="lp-muse-pop-scenario-group">
          <span class="lp-muse-pop-label">Speaking Scenario</span>
          <div class="lp-muse-pop-row" id="lp-muse-pop-scenarios"></div>
        </div>
      </div>

      <div class="lp-ai-tabs">
        <button type="button" class="lp-ai-tab" data-mode="dmat">dMAT</button>
        <button type="button" class="lp-ai-tab" data-mode="german">German</button>
        <button type="button" class="lp-ai-tab" data-mode="speaking">AI Speaking</button>
      </div>

      <div class="lp-ai-voice-stage" id="lp-ai-voice-stage">
        <div class="lp-muse-speak-bar">
          <div class="lp-muse-seg">
            <button type="button" class="lp-ai-pill-btn active" id="lp-ai-mode-chat">Live Chat</button>
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-mode-drill">Drills</button>
          </div>
          <div class="lp-muse-seg-right">
            <button type="button" class="lp-ai-pill-btn" id="lp-muse-scenario-pill">Free Chat</button>
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-speed-btn" title="Default playback speed">1.0x</button>
          </div>
        </div>

        <div class="lp-spk-strip" id="lp-spk-strip">
          <div class="lp-spk-mission-copy">
            <div class="lp-spk-mission-top">
              <span id="lp-spk-mission-title">Daily Conversation</span>
              <span id="lp-spk-mission-count">0/4</span>
            </div>
            <div class="lp-spk-mission-step" id="lp-spk-mission-step">Say hello &amp; mood</div>
            <div class="lp-spk-mission-bars" id="lp-spk-mission-bars"><span></span><span></span><span></span><span></span></div>
          </div>
          <div class="lp-spk-goal">
            <span class="lp-spk-goal-lbl" id="lp-spk-goal-lbl">Today 0/5</span>
            <div class="lp-spk-goal-track"><div class="lp-spk-goal-fill" id="lp-spk-goal-fill"></div></div>
          </div>
        </div>

        <div class="lp-ai-drill-box" id="lp-ai-drill-box" style="display:none;">
          <div class="lp-ai-drill-meta">
            <span id="lp-ai-drill-cat">A1 Basics</span>
            <span id="lp-ai-drill-progress">1 / 15 · 0 mastered</span>
          </div>
          <div class="lp-ai-drill-target" id="lp-ai-drill-target"></div>
          <div class="lp-ai-drill-en" id="lp-ai-drill-en"></div>
          <div class="lp-ai-drill-btns">
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-drill-listen">Listen</button>
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-drill-slow">0.75x</button>
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-drill-shadow" title="Slow, then normal, then automatically record your voice">Shadow</button>
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-drill-prev">←</button>
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-drill-next">→</button>
          </div>
          <div class="lp-ai-drill-result" id="lp-ai-drill-result">Tap any word to hear it, or hit Shadow to repeat after Clara AI.</div>
        </div>

        <div class="lp-ai-teacher-stage" id="lp-ai-teacher-stage">
          <div class="lp-ai-teacher-aura" id="lp-ai-teacher-aura">
            <div class="lp-ai-teacher-frame" id="lp-ai-teacher-frame">
              <div class="lp-ai-teacher-canvas-wrap" id="lp-ai-teacher-canvas-wrap">
                <img class="lp-ai-teacher-img pose-idle" id="lp-ai-teacher-img" src="/assets/anna_idle.png" alt="Clara AI" />
                <img class="lp-ai-teacher-img pose-speak" id="lp-ai-teacher-img-speak" src="/assets/anna_speak.png" alt="Clara AI speaking" />
                <img class="lp-ai-teacher-img pose-think" id="lp-ai-teacher-img-think" src="/assets/anna_think.png" alt="Clara AI thinking" />
              </div>
              <div class="lp-ai-voice-bars" aria-hidden="true">
                <span></span><span></span><span></span><span></span><span></span>
              </div>
            </div>
          </div>
          <div class="lp-ai-voice-status" id="lp-ai-voice-status">Tap to speak with Clara AI</div>
        </div>

        <div class="lp-ai-voice-captions" id="lp-ai-voice-captions">
          <div class="lp-muse-cap-top">
            <div class="lp-muse-react" id="lp-ai-cap-react" style="display:none;"></div>
            <div class="lp-ai-cap-score" id="lp-ai-cap-score" style="display:none;"></div>
          </div>
          <div class="lp-ai-cap-de" id="lp-ai-cap-de"></div>
          <div class="lp-ai-cap-hint-line">Tap any German word to hear it · tap twice for slow</div>
          <div class="lp-ai-cap-en" id="lp-ai-cap-en"></div>
          <div class="lp-ai-cap-tip" id="lp-ai-cap-tip" style="display:none;"></div>
          <div class="lp-ai-cap-better" id="lp-ai-cap-better" style="display:none;"></div>
          <div class="lp-ai-cap-you" id="lp-ai-cap-you" style="display:none;"></div>
          <div class="lp-muse-next-row" id="lp-ai-cap-next" style="display:none;"></div>
        </div>

        <div class="lp-spk-tools-row" id="lp-spk-tools-row">
          <button type="button" class="lp-ai-pill-btn" id="lp-spk-en-btn" title="Show or hide English translation">EN On</button>
          <button type="button" class="lp-ai-pill-btn" id="lp-spk-auto-btn" title="Hands-free: auto-listen after Clara AI finishes speaking">Auto Off</button>
        </div>

        <div class="lp-ai-voice-controls">
          <button type="button" class="lp-ai-pill-btn lp-spk-ctrl-btn" id="lp-ai-voice-replay">Replay</button>
          <button type="button" class="lp-ai-pill-btn lp-spk-ctrl-btn" id="lp-ai-voice-slow" title="Play slowly at 0.75x">Slow</button>
          <button type="button" class="lp-ai-orb-btn" id="lp-ai-orb-btn" aria-label="Tap to speak in German">
            <svg id="lp-ai-orb-icon" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
          </button>
          <button type="button" class="lp-ai-pill-btn lp-spk-ctrl-btn" id="lp-ai-voice-stop">Stop</button>
        </div>
      </div>

      <div class="lp-ai-messages" id="lp-ai-messages"></div>

      <div class="lp-ai-notice" id="lp-ai-notice" role="status" aria-live="polite"></div>

      <div class="lp-ai-img-preview" id="lp-ai-img-preview">
        <span id="lp-ai-img-name">Image attached</span>
        <button type="button" class="lp-ai-pill-btn" id="lp-ai-img-remove">Remove</button>
      </div>

      <div class="lp-ai-input-row">
        <input type="file" id="lp-ai-file" accept="image/*" style="display:none;" />
        <button type="button" class="lp-ai-icon-btn lp-muse-ghost" id="lp-ai-attach" title="Attach or paste screenshot" aria-label="Attach screenshot">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
        </button>
        <button type="button" class="lp-ai-icon-btn lp-muse-ghost lp-ai-mic-btn" id="lp-ai-mic" title="Speak your question" aria-label="Speak your question">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
        </button>
        <input type="text" class="lp-ai-input" id="lp-ai-input" placeholder="Ask Clara AI anything…" />
        <button type="button" class="lp-ai-send-btn" id="lp-ai-send" aria-label="Send">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>
        </button>
      </div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    fab.addEventListener('click', () => {
      state.open = !state.open;
      panel.classList.toggle('open', state.open);
      fab.classList.toggle('open', state.open);
      if (state.open) {
        renderAll();
        const inp = document.getElementById('lp-ai-input');
        if (inp && state.mode !== 'speaking') setTimeout(() => inp.focus(), 100);
      } else {
        state.settingsOpen = false;
        stopSpeaking();
      }
    });

    document.getElementById('lp-ai-close').addEventListener('click', () => {
      state.open = false;
      state.settingsOpen = false;
      panel.classList.remove('open');
      fab.classList.remove('open');
      stopSpeaking();
    });

    document.getElementById('lp-muse-settings-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      state.settingsOpen = !state.settingsOpen;
      renderPopover();
    });

    document.getElementById('lp-muse-scenario-pill').addEventListener('click', (e) => {
      e.stopPropagation();
      state.settingsOpen = true;
      renderPopover();
    });

    panel.addEventListener('click', (e) => {
      if (state.settingsOpen && !e.target.closest('#lp-muse-popover') && !e.target.closest('#lp-muse-settings-btn') && !e.target.closest('#lp-muse-scenario-pill')) {
        state.settingsOpen = false;
        renderPopover();
      }
    });

    document.getElementById('lp-ai-clear').addEventListener('click', () => {
      state.histories[state.mode] = [];
      persistHistories();
      state.lastReaction = '';
      state.lastNext = [];
      if (state.mode === 'speaking') {
        const sc = SCENARIO_OPTIONS.find(s => s.id === state.profile.scenario) || SCENARIO_OPTIONS[0];
        state.lastDe = sc.greetDe;
        state.lastEn = sc.greetEn;
        state.lastTip = '';
        state.lastScore = null;
        state.lastBetter = '';
        state.lastYou = '';
        renderVoiceCaptions();
      }
      renderMessages();
    });

    panel.querySelectorAll('.lp-ai-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        state.mode = tab.getAttribute('data-mode');
        state.settingsOpen = false;
        renderAll();
      });
    });

    const gateBtn = document.getElementById('lp-clara-gate-signin');
    if (gateBtn) gateBtn.addEventListener('click', () => openPortalLoginModal());

    document.addEventListener('portal:auth-change', () => {
      const g = getDefaultGreeting();
      if (!state.histories.speaking.length) {
        state.lastDe = g.de;
        state.lastEn = g.en;
      }
      syncAuthUI();
      renderAll();
    });

    panel.querySelectorAll('.lp-ai-teacher-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        unlockAudioPlayback();
        stopSpeaking();
        state.teacher = btn.getAttribute('data-teacher') === 'male' ? 'male' : 'female';
        try { localStorage.setItem('lp_ai_teacher', state.teacher); } catch (e) {}
        updateTeacherUI();
        const voiceLabel = state.teacher === 'male' ? 'Male' : 'Female';
        triggerMoodReaction('warm', `Clara AI switched to ${voiceLabel} voice.`, 0);
        if (state.mode === 'speaking') {
          const g = getDefaultGreeting();
          state.lastDe = g.de;
          state.lastEn = g.en;
          state.lastTip = '';
          state.lastScore = null;
          state.lastBetter = '';
          state.lastYou = '';
          renderVoiceCaptions();
          speakGerman(state.lastDe, true);
        }
      });
    });

    document.getElementById('lp-ai-mode-chat').addEventListener('click', () => { state.drillMode = false; renderSpeakingStage(); });
    document.getElementById('lp-ai-mode-drill').addEventListener('click', () => { state.drillMode = true; renderSpeakingStage(); });
    document.getElementById('lp-ai-speed-btn').addEventListener('click', (e) => {
      state.slowSpeech = !state.slowSpeech;
      e.currentTarget.textContent = state.slowSpeech ? '0.75x' : '1.0x';
      e.currentTarget.classList.toggle('active', state.slowSpeech);
    });
    document.getElementById('lp-spk-en-btn').addEventListener('click', () => {
      state.showEnglish = !state.showEnglish;
      try { localStorage.setItem('lp_ai_show_en', state.showEnglish ? '1' : '0'); } catch (e) {}
      renderVoiceCaptions();
    });
    document.getElementById('lp-ai-cap-en').addEventListener('click', () => {
      if (!state.showEnglish) {
        state.showEnglish = true;
        try { localStorage.setItem('lp_ai_show_en', '1'); } catch (e) {}
        renderVoiceCaptions();
      }
    });
    document.getElementById('lp-spk-auto-btn').addEventListener('click', (e) => {
      state.autoListen = !state.autoListen;
      try { localStorage.setItem('lp_ai_auto_listen', state.autoListen ? '1' : '0'); } catch (err) {}
      e.currentTarget.textContent = state.autoListen ? 'Auto On' : 'Auto Off';
      e.currentTarget.classList.toggle('active', state.autoListen);
      showInlineNotice(state.autoListen ? 'Hands-free on: Clara AI will listen after she finishes.' : 'Hands-free paused.');
    });
    document.getElementById('lp-ai-drill-listen').addEventListener('click', () => {
      unlockAudioPlayback();
      speakGerman(DRILL_PHRASES[state.drillIndex].de, false, { slow: false, karaokeId: 'lp-ai-drill-target', skipAutoListen: true });
    });
    document.getElementById('lp-ai-drill-slow').addEventListener('click', () => {
      unlockAudioPlayback();
      speakGerman(DRILL_PHRASES[state.drillIndex].de, false, { slow: true, karaokeId: 'lp-ai-drill-target', skipAutoListen: true });
    });
    document.getElementById('lp-ai-drill-shadow').addEventListener('click', () => {
      if (getExamLockState().locked) { syncExamLockUI(); return; }
      unlockAudioPlayback();
      const phrase = DRILL_PHRASES[state.drillIndex].de;
      const lbl = document.getElementById('lp-ai-voice-status');
      if (lbl) lbl.textContent = 'Step 1/3: Listen slowly…';
      speakGerman(phrase, true, {
        slow: true,
        karaokeId: 'lp-ai-drill-target',
        skipAutoListen: true,
        onEnd: () => {
          if (state.mode !== 'speaking' || !state.drillMode || getExamLockState().locked) return;
          if (lbl) lbl.textContent = 'Step 2/3: Listen naturally…';
          setTimeout(() => {
            speakGerman(phrase, true, {
              slow: false,
              karaokeId: 'lp-ai-drill-target',
              skipAutoListen: true,
              onEnd: () => {
                if (state.mode !== 'speaking' || !state.drillMode || getExamLockState().locked) return;
                if (lbl) lbl.textContent = 'Step 3/3: Your turn — repeat aloud!';
                toggleMic();
              }
            });
          }, 260);
        }
      });
    });
    document.getElementById('lp-ai-drill-prev').addEventListener('click', () => {
      state.drillIndex = (state.drillIndex - 1 + DRILL_PHRASES.length) % DRILL_PHRASES.length;
      const r = document.getElementById('lp-ai-drill-result');
      if (r) r.textContent = 'Tap any word to hear it, or hit Shadow to repeat after Clara AI.';
      renderSpeakingStage();
    });
    document.getElementById('lp-ai-drill-next').addEventListener('click', () => {
      state.drillIndex = (state.drillIndex + 1) % DRILL_PHRASES.length;
      const r = document.getElementById('lp-ai-drill-result');
      if (r) r.textContent = 'Tap any word to hear it, or hit Shadow to repeat after Clara AI.';
      renderSpeakingStage();
    });

    const fileInput = document.getElementById('lp-ai-file');
    document.getElementById('lp-ai-attach').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0];
      if (f) attachImageFile(f);
      fileInput.value = '';
    });
    document.getElementById('lp-ai-img-remove').addEventListener('click', () => {
      state.imageBase64 = ''; state.imageMime = ''; state.imageName = ''; renderImagePreview();
    });

    const inpEl = document.getElementById('lp-ai-input');
    inpEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
    });
    inpEl.addEventListener('paste', (e) => {
      const items = (e.clipboardData && e.clipboardData.items) || [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.indexOf('image') === 0) {
          const f = items[i].getAsFile();
          if (f) { attachImageFile(f); showInlineNotice('Screenshot pasted.'); }
          break;
        }
      }
    });

    document.getElementById('lp-ai-send').addEventListener('click', () => sendMessage());
    document.getElementById('lp-ai-mic').addEventListener('click', () => { unlockAudioPlayback(); toggleMic(); });
    document.getElementById('lp-ai-orb-btn').addEventListener('click', () => { unlockAudioPlayback(); stopSpeaking(); toggleMic(); });
    document.getElementById('lp-ai-voice-replay').addEventListener('click', () => {
      unlockAudioPlayback();
      if (state.lastDe) speakGerman(state.lastDe, true, { slow: false, karaokeId: 'lp-ai-cap-de', skipAutoListen: true });
    });
    document.getElementById('lp-ai-voice-slow').addEventListener('click', () => {
      unlockAudioPlayback();
      if (state.lastDe) speakGerman(state.lastDe, true, { slow: true, karaokeId: 'lp-ai-cap-de', skipAutoListen: true });
    });
    document.getElementById('lp-ai-voice-stop').addEventListener('click', () => {
      stopSpeaking();
      state.cancelRecording = true;
      if (state.recording && state.mediaRecorder && state.mediaRecorder.state !== 'inactive') state.mediaRecorder.stop();
      else if (state.recording && state.recognition) state.recognition.stop();
      setVoiceStatus('idle');
    });

    const autoBtnInit = document.getElementById('lp-spk-auto-btn');
    if (autoBtnInit) {
      autoBtnInit.textContent = state.autoListen ? 'Auto On' : 'Auto Off';
      autoBtnInit.classList.toggle('active', state.autoListen);
    }

    updateTeacherUI();
    setVoiceStatus('idle');
    if ('speechSynthesis' in window && typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
      window.speechSynthesis.onvoiceschanged = () => pickGermanVoice();
    }
    observeExamTransitions();
    syncExamLockUI();
    renderAll();
  }

  function attachImageFile(file) {
    if (file.size > 5 * 1024 * 1024) { showInlineNotice('Image too large (max 5 MB).'); return; }
    const reader = new FileReader();
    reader.onload = () => {
      state.imageBase64 = String(reader.result || '');
      state.imageMime = file.type || 'image/png';
      state.imageName = file.name || 'screenshot.png';
      renderImagePreview();
    };
    reader.readAsDataURL(file);
  }

  function renderHeaderMeta() {
    const sub = document.getElementById('lp-ai-sub');
    const fill = document.getElementById('lp-muse-xp-fill');
    const lvlLbl = document.getElementById('lp-muse-lvl-lbl');
    if (sub) sub.textContent = `Lv ${getMuseLevel()} · ${state.profile.xp} XP${state.profile.streak > 1 ? ` · ${state.profile.streak} streak` : ''}`;
    if (fill) fill.style.width = `${getLevelPct()}%`;
    if (lvlLbl) {
      if (state.mode === 'dmat') {
        lvlLbl.textContent = state.profile.dmatLevel === 'beginner' ? 'Basic' : state.profile.dmatLevel === 'advanced' ? 'Adv' : 'Exam';
      } else {
        lvlLbl.textContent = state.profile.germanLevel;
      }
    }
  }

  function renderPopover() {
    const pop = document.getElementById('lp-muse-popover');
    if (!pop) return;
    pop.classList.toggle('open', state.settingsOpen);
    if (!state.settingsOpen) return;

    const lvlsWrap = document.getElementById('lp-muse-pop-levels');
    const stylesGroup = document.getElementById('lp-muse-pop-style-group');
    const stylesWrap = document.getElementById('lp-muse-pop-styles');
    const scenGroup = document.getElementById('lp-muse-pop-scenario-group');
    const scenWrap = document.getElementById('lp-muse-pop-scenarios');

    lvlsWrap.innerHTML = '';
    const lvls = state.mode === 'dmat'
      ? [{ id: 'beginner', label: 'Beginner' }, { id: 'exam', label: 'Exam' }, { id: 'advanced', label: 'Advanced' }]
      : (state.mode === 'speaking' ? ['A1', 'A2', 'B1', 'B2', 'C1'] : ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).map(l => ({ id: l, label: l }));
    const curLvl = getActiveLevel(state.mode);
    lvls.forEach(opt => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lp-ai-pill-btn' + (curLvl === opt.id ? ' active' : '');
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        if (state.mode === 'dmat') state.profile.dmatLevel = opt.id;
        else state.profile.germanLevel = opt.id;
        persistProfile();
        renderHeaderMeta();
        renderPopover();
        renderSpeakingStage();
      });
      lvlsWrap.appendChild(b);
    });

    const isSpeaking = state.mode === 'speaking';
    stylesGroup.style.display = isSpeaking ? 'none' : 'flex';
    scenGroup.style.display = isSpeaking ? 'flex' : 'none';

    if (!isSpeaking) {
      stylesWrap.innerHTML = '';
      [{ id: 'explain', label: 'Explain' }, { id: 'hint', label: 'Hint First' }, { id: 'shortcut', label: 'Shortcuts' }, { id: 'quiz', label: 'Quiz Me' }].forEach(st => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lp-ai-pill-btn' + (state.profile.style === st.id ? ' active' : '');
        b.textContent = st.label;
        b.addEventListener('click', () => {
          state.profile.style = st.id;
          persistProfile();
          renderPopover();
        });
        stylesWrap.appendChild(b);
      });
    } else {
      scenWrap.innerHTML = '';
      SCENARIO_OPTIONS.forEach(sc => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lp-ai-pill-btn' + (state.profile.scenario === sc.id ? ' active' : '');
        b.textContent = sc.label;
        b.addEventListener('click', () => {
          state.profile.scenario = sc.id;
          persistProfile();
          state.settingsOpen = false;
          state.histories.speaking = [];
          state.missionTurns = 0;
          state.missionRewarded = false;
          persistHistories();
          state.lastDe = sc.greetDe;
          state.lastEn = sc.greetEn;
          state.lastTip = '';
          state.lastScore = null;
          state.lastBetter = '';
          state.lastYou = '';
          state.lastNext = [];
          triggerMoodReaction('warm', `${sc.label} mode — los geht's!`, 0);
          renderPopover();
          renderSpeakingStage();
          unlockAudioPlayback();
          speakGerman(sc.greetDe, true, { karaokeId: 'lp-ai-cap-de' });
        });
        scenWrap.appendChild(b);
      });
    }
  }

  function renderSpeakingStage() {
    const panel = document.getElementById('lp-ai-panel');
    const stage = document.getElementById('lp-ai-voice-stage');
    const teacherStage = document.getElementById('lp-ai-teacher-stage');
    const captions = document.getElementById('lp-ai-voice-captions');
    const drillBox = document.getElementById('lp-ai-drill-box');
    const btnChat = document.getElementById('lp-ai-mode-chat');
    const btnDrill = document.getElementById('lp-ai-mode-drill');
    const scenPill = document.getElementById('lp-muse-scenario-pill');
    const replayBtn = document.getElementById('lp-ai-voice-replay');
    const slowBtn = document.getElementById('lp-ai-voice-slow');
    const stripEl = document.getElementById('lp-spk-strip');
    const toolsRow = document.getElementById('lp-spk-tools-row');

    const isSpeaking = state.mode === 'speaking';
    if (panel) panel.classList.toggle('speaking-mode', isSpeaking);
    if (stage) stage.classList.toggle('show', isSpeaking);
    if (!isSpeaking) return;

    const sc = SCENARIO_OPTIONS.find(s => s.id === state.profile.scenario) || SCENARIO_OPTIONS[0];
    if (scenPill) { scenPill.textContent = sc.label; scenPill.style.display = state.drillMode ? 'none' : 'inline-flex'; }
    if (btnChat) btnChat.classList.toggle('active', !state.drillMode);
    if (btnDrill) btnDrill.classList.toggle('active', state.drillMode);
    if (drillBox) drillBox.style.display = state.drillMode ? 'block' : 'none';
    if (captions) captions.style.display = state.drillMode ? 'none' : 'flex';
    if (teacherStage) teacherStage.classList.toggle('compact', state.drillMode);
    if (replayBtn) replayBtn.style.display = state.drillMode ? 'none' : 'inline-flex';
    if (slowBtn) slowBtn.style.display = state.drillMode ? 'none' : 'inline-flex';
    if (stripEl) stripEl.style.display = state.drillMode ? 'none' : 'flex';
    if (toolsRow) toolsRow.style.display = state.drillMode ? 'none' : 'flex';

    const cur = DRILL_PHRASES[state.drillIndex];
    const tEl = document.getElementById('lp-ai-drill-target');
    const eEl = document.getElementById('lp-ai-drill-en');
    const cEl = document.getElementById('lp-ai-drill-cat');
    const pEl = document.getElementById('lp-ai-drill-progress');
    if (tEl) buildClickableGermanWords(tEl, cur.de, 'lp-ai-drill-target');
    if (eEl) eEl.textContent = cur.en;
    if (cEl) cEl.textContent = cur.cat;
    if (pEl) pEl.textContent = `${state.drillIndex + 1} / ${DRILL_PHRASES.length} · ${state.profile.masteredDrills.length} mastered`;

    renderMissionAndGoal();
    if (!state.drillMode) renderVoiceCaptions();
    setVoiceStatus(state.voiceStatus);
  }

  async function evaluatePronunciation(spoken) {
    if (getExamLockState().locked) { syncExamLockUI(); return; }
    const drill = DRILL_PHRASES[state.drillIndex];
    const target = drill.de;
    const scored = (Logic && typeof Logic.scorePronunciation === 'function')
      ? Logic.scorePronunciation(target, spoken)
      : (() => {
          const clean = (s) => s.toLowerCase().replace(/[.,!?¿¡"'„“‚’]/g, '').trim().split(/\s+/).filter(Boolean);
          const targetWords = target.split(/\s+/);
          const spokenSet = new Set(clean(spoken));
          let matched = 0;
          const missed = [];
          const words = targetWords.map(w => {
            const norm = w.toLowerCase().replace(/[.,!?„“‚’]/g, '');
            if (spokenSet.has(norm)) { matched++; return { raw: w, norm, status: 'ok' }; }
            missed.push(norm);
            return { raw: w, norm, status: 'miss' };
          });
          return { pct: Math.round((matched / Math.max(1, targetWords.length)) * 100), words, missed };
        })();

    const pct = scored.pct;
    state.profile.drillsCompleted += 1;
    state.profile.pronScores.push(pct);
    if (state.profile.pronScores.length > 10) state.profile.pronScores = state.profile.pronScores.slice(-10);
    if (pct >= 90 && !state.profile.masteredDrills.includes(state.drillIndex)) state.profile.masteredDrills.push(state.drillIndex);
    (scored.missed || []).forEach(w => {
      const nw = String(w || '').toLowerCase();
      if (nw.length > 2 && !state.profile.weakWords.includes(nw)) state.profile.weakWords.push(nw);
    });
    if (state.profile.weakWords.length > 10) state.profile.weakWords = state.profile.weakWords.slice(-10);
    persistProfile();
    incrementDailySpeakingTurn();

    const pEl = document.getElementById('lp-ai-drill-progress');
    if (pEl) pEl.textContent = `${state.drillIndex + 1} / ${DRILL_PHRASES.length} · ${state.profile.masteredDrills.length} mastered`;
    const resEl = document.getElementById('lp-ai-drill-result');
    if (resEl) {
      const chipsHtml = (scored.words || []).map(w => {
        const cls = w.status === 'ok' ? 'lp-ai-word-ok' : w.status === 'close' ? 'lp-ai-word-close' : 'lp-ai-word-miss';
        const safeWord = escapeHtml(w.raw.replace(/[.,!?]+$/g, ''));
        return `<button type="button" class="${cls}" data-drill-word="${safeWord}" title="Tap to hear slowly">${escapeHtml(w.raw)}${w.status === 'ok' ? ' ✓' : ''}</button>`;
      }).join('');
      resEl.innerHTML = `<div>Heard: "${escapeHtml(spoken)}" · <strong>${pct}%</strong></div><div class="lp-ai-word-chips">${chipsHtml}</div><div class="lp-ai-drill-coach" id="lp-ai-drill-coach">Clara AI is listening closely…</div>`;
      resEl.querySelectorAll('[data-drill-word]').forEach(btn => {
        btn.addEventListener('click', () => {
          unlockAudioPlayback();
          speakGerman(btn.getAttribute('data-drill-word') || '', false, { slow: true, skipAutoListen: true });
        });
      });
    }

    setVoiceStatus('thinking');
    try {
      const r = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'speaking',
          task: 'pronunciation_feedback',
          level: state.profile.germanLevel,
          teacher: state.teacher,
          examActive: getExamLockState().locked,
          targetPhrase: target,
          spokenText: spoken
        })
      });
      const data = await r.json().catch(() => ({}));
      const coachEl = document.getElementById('lp-ai-drill-coach');
      if (r.ok && data.reply && coachEl) {
        const parsed = parseSpeakingReply(data.reply);
        triggerMoodReaction(data.mood || (pct >= 85 ? 'celebrate' : 'encouraging'), data.reaction || 'Nice effort!', data.xp || 12);
        awardXpFloat(data.xp || 12);
        const parts = [];
        if (data.reaction) parts.push(`<div class="lp-muse-drill-react">${escapeHtml(data.reaction)}</div>`);
        if (parsed.tip) parts.push(`<div><strong>Tip:</strong> ${escapeHtml(parsed.tip)}</div>`);
        if (parsed.better) parts.push(`<div style="opacity:.85;margin-top:2px;"><strong>Stress:</strong> ${escapeHtml(parsed.better)}</div>`);
        coachEl.innerHTML = parts.join('');
      } else if (coachEl) {
        coachEl.textContent = pct >= 90 ? 'Crisp! Try the next phrase.' : 'Tap any dashed word to hear it slowly, then hit Shadow.';
      }
    } catch (e) {
      const coachEl = document.getElementById('lp-ai-drill-coach');
      if (coachEl) coachEl.textContent = 'Tap any word to hear it slowly and try again.';
    } finally {
      setVoiceStatus('idle');
    }
  }

  function handleTranscriptResult(transcript) {
    if (!transcript) return;
    if (state.mode === 'speaking' && state.drillMode) evaluatePronunciation(transcript);
    else if (state.mode === 'speaking') { state.lastYou = transcript; renderVoiceCaptions(); sendMessage(transcript); }
    else {
      const inp = document.getElementById('lp-ai-input');
      if (inp) inp.value = transcript;
      sendMessage();
    }
  }

  function startBrowserSpeechFallback(micBtn) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) { showInlineNotice('Voice input requires Chrome, Edge, or Safari.'); return; }
    const rec = new SpeechRec();
    rec.lang = state.mode === 'speaking' ? 'de-DE' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    state.recognition = rec;
    state.recording = true;
    if (micBtn) micBtn.classList.add('recording');
    if (state.mode === 'speaking') setVoiceStatus('listening');
    rec.onresult = (ev) => handleTranscriptResult((ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || '');
    rec.onerror = () => { state.recording = false; if (micBtn) micBtn.classList.remove('recording'); if (state.mode === 'speaking') setVoiceStatus('idle'); showInlineNotice('Could not hear voice. Try again.'); };
    rec.onend = () => { state.recording = false; if (micBtn) micBtn.classList.remove('recording'); };
    rec.start();
  }

  async function toggleMic() {
    if (getExamLockState().locked) { syncExamLockUI(); return; }
    if (!getLoggedInUser()) { openPortalLoginModal(); return; }
    const micBtn = document.getElementById('lp-ai-mic');
    if (state.recording) {
      if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') { state.mediaRecorder.stop(); return; }
      if (state.recognition) { state.recognition.stop(); return; }
    }
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        state.audioStream = stream;
        state.audioChunks = [];
        const chosenMime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => {
          try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; }
        }) || '';
        const recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
        state.mediaRecorder = recorder;
        state.cancelRecording = false;
        state.recording = true;
        if (micBtn) micBtn.classList.add('recording');
        if (state.mode === 'speaking') setVoiceStatus('listening');
        recorder.ondataavailable = (ev) => { if (ev.data && ev.data.size > 0) state.audioChunks.push(ev.data); };
        recorder.onstop = async () => {
          state.recording = false;
          if (micBtn) micBtn.classList.remove('recording');
          if (state.audioStream) { state.audioStream.getTracks().forEach(t => t.stop()); state.audioStream = null; }
          const cancelled = state.cancelRecording; state.cancelRecording = false;
          const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
          const blob = new Blob(state.audioChunks, { type: mimeType });
          state.audioChunks = [];
          if (cancelled) { if (state.mode === 'speaking') setVoiceStatus('idle'); return; }
          if (blob.size < 400) {
            if (state.mode === 'speaking') { setVoiceStatus('idle'); const l = document.getElementById('lp-ai-voice-status'); if (l) l.textContent = 'Too short — try speaking again'; }
            else showInlineNotice('Recording was too short.');
            return;
          }
          if (state.mode === 'speaking') setVoiceStatus('thinking');
          const inp = document.getElementById('lp-ai-input');
          const oldPh = inp ? inp.placeholder : '';
          if (inp) inp.placeholder = 'Listening…';
          try {
            const b64 = await new Promise((resolve, reject) => {
              const rd = new FileReader(); rd.onload = () => resolve(String(rd.result || '')); rd.onerror = reject; rd.readAsDataURL(blob);
            });
            const lang = state.mode === 'speaking' ? (state.drillMode ? 'de' : '') : 'en';
            const r = await fetch('/api/transcribe', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: b64, audioMime: mimeType, language: lang })
            });
            const data = await r.json().catch(() => ({}));
            if (r.ok && data.text) handleTranscriptResult(data.text);
            else {
              const msg = data.error || 'Could not hear clearly — try again.';
              if (state.mode === 'speaking') { setVoiceStatus('idle'); const l = document.getElementById('lp-ai-voice-status'); if (l) l.textContent = msg; }
              else showInlineNotice(msg);
            }
          } catch (e) {
            if (state.mode === 'speaking') setVoiceStatus('idle');
            showInlineNotice('Network error during transcription.');
          } finally {
            if (inp) inp.placeholder = oldPh;
          }
        };
        recorder.start(250);
        return;
      } catch (err) {
        if (err && err.name === 'NotAllowedError') { showInlineNotice('Allow microphone access to talk with Clara AI.'); return; }
      }
    }
    startBrowserSpeechFallback(micBtn);
  }

  function renderImagePreview() {
    const prev = document.getElementById('lp-ai-img-preview');
    const nameEl = document.getElementById('lp-ai-img-name');
    if (!prev) return;
    prev.classList.toggle('show', !!state.imageBase64);
    if (nameEl) nameEl.textContent = `Attached: ${state.imageName}`;
  }

  const DE_SPEAK_SVG = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>';
  const DE_LISTEN_COL_RE = /^(german|deutsch|pronoun|pronouns|personalpronomen|verb|verbs|example|examples|beispiel|beispiele|sentence|sentences|satz|sätze|phrase|phrases|word|words|article|artikel|singular|plural|form|forms|infinitiv|partizip|nominativ|akkusativ|dativ|genitiv)\b/i;
  const DE_SKIP_COL_RE = /^(english|englisch|translation|übersetzung|meaning|context|kontext|pronunciation|phonetic|aussprache|note|notes|tip|when|use|gender|kasus|case)\b/i;
  const DE_PRONOUN_ONLY_RE = /^(?:ich|du|er|sie|es|wir|ihr|mir|dir|ihm|ihnen|uns|euch|mich|dich|sich|mein|dein|sein|unser|euer)(?:\s*\/\s*(?:ich|du|er|sie|es|wir|ihr|mir|dir|ihm|ihnen|uns|euch|mich|dich|sich))*$/i;
  const DE_WORD_RE = /\b(ich|du|er|sie|es|wir|ihr|mir|dir|ihnen|bin|bist|ist|sind|seid|habe|hast|hat|haben|habt|der|die|das|den|dem|des|ein|eine|einen|einem|einer|kein|keine|hallo|guten|gute|guter|morgen|tag|abend|nacht|tschüs|tschüss|grüß|gott|servus|danke|bitte|entschuldigung|entschuldigen|wiedersehen|wiederhören|bald|später|wie|geht|heiße|heißt|heißen|komme|kommst|kommen|wohne|wohnst|wohnen|spreche|sprichst|sprechen|deutsch|und|oder|nicht|hier|sehr|gut|cool|nett|groß|müde|krank|vielen|leider|leid|ahnung|problem|moment|ja|nein|vielleicht|wo|woher|was|wer|wann|warum|welche|welcher|welches|gern|gerne|hätte|möchte|kann|muss|will|darf|heute|gestern|auto|haus|buch|bücher|kind|kinder|mann|frau|stadt|kaffee|milch|büro|schule|arbeit|bahnhof|zeit|geld|eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwanzig|hundert)\b/i;
  const EN_STOP_RE = /\b(the|this|that|you|your|yours|are|was|were|have|has|had|don't|dont|doesn't|with|from|when|only|always|never|should|would|could|because|before|after|until|use|used|say|says|mean|means|implies|sounds|like|very|common|formal|informal|hello|good|morning|evening|night|thank|thanks|bye|welcome|answer|rule|mistake|sneaky|challenge|lesson|pronunciation|phonetic|translation|example|examples|context|english|german|gender|plural|singular|question|sentence|verb|noun|article|position|remember|dodge|tip|hint|note|try|practice|sleeping|immediately|friend|neighbor|southern|universal|daytime|before|noon)\b/i;
  const HEADING_SKIP_RE = /^(lesson|direct answer|crisp rule|the rule|key examples?|examples?|sneaky mistake|mini-challenge|pronunciation|sound cue|phonetic|tip|note|warning|answer|quiz|summary|practice|grammar|vocab|vocabulary|formal vs|informal|common mistake|quick tip)\b/i;

  function unescapeBasicHtml(s) {
    return String(s || '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"');
  }

  function cleanGermanForSpeech(rawHtmlOrEsc) {
    let s = unescapeBasicHtml(rawHtmlOrEsc).replace(/<[^>]+>/g, '');
    s = s.replace(/\([^)]*\)/g, ' '); // drop English glosses like "(I)", "(formal)"
    s = s.replace(/[*_`~]/g, '');
    s = s.replace(/^["„“'‘]+|["„“'’]+$/g, '');
    s = s.replace(/\s*\/\s*/g, ', ');
    s = s.replace(/^(?:e\.g\.|z\.B\.)\s*/i, '');
    s = s.replace(/\s+/g, ' ').replace(/\s*,\s*$/g, '').trim();
    if (!s || s === '-' || s === '—' || s === '–' || /^[:;.,!?]+$/.test(s)) return '';
    return s.slice(0, 180);
  }

  function makeDeSpeakBtn(phrase) {
    const clean = cleanGermanForSpeech(phrase);
    if (!clean) return '';
    const safe = escapeHtml(clean);
    return `<button type="button" class="lp-de-speak-ico" data-de="${safe}" title="Listen in German: ${safe}" aria-label="Listen to ${safe}">${DE_SPEAK_SVG}</button>`;
  }

  function looksGermanPhrase(rawText) {
    const plain = cleanGermanForSpeech(rawText);
    if (!plain || plain.length < 2) return false;
    if (HEADING_SKIP_RE.test(plain)) return false;
    if (plain.endsWith(':') && plain.split(/\s+/).length <= 4 && !/[äöüß]/i.test(plain)) return false;
    // Direct German pronoun match (e.g. Ich, Du, Er/Sie/Es, Wir, Ihr, Sie)
    const rawUnesc = unescapeBasicHtml(rawText).replace(/<[^>]+>/g, '').replace(/\([^)]*\)/g, '').replace(/[*_`~]/g, '').trim();
    if (DE_PRONOUN_ONLY_RE.test(rawUnesc)) return true;
    // Phonetic cue like "HAH-loh" or "GOO-ten"
    if (/^[A-ZÄÖÜ]{2,}[- ][a-zäöü]{2,}/.test(plain) && /[A-Z]{2,}/.test(plain)) return false;
    if (/^[a-zäöüß]+-[a-zäöüß]+(-[a-zäöüß]+)+$/i.test(plain)) return false;
    // Reject English explanatory sentences
    const enMatches = (plain.match(new RegExp(EN_STOP_RE.source, 'gi')) || []).length;
    const hasDeChars = /[äöüß]/i.test(plain);
    const deMatches = (plain.match(new RegExp(DE_WORD_RE.source, 'gi')) || []).length;
    if (enMatches >= 1 && !hasDeChars && deMatches < 2) return false;
    if (enMatches >= 2 && deMatches <= enMatches) return false;
    return hasDeChars || deMatches >= 1;
  }

  function formatInlineMd(escaped, opts) {
    let html = escaped
      .replace(/\$\$([\s\S]*?)\$\$/g, '<strong class="lp-ai-math">$1</strong>')
      .replace(/\$([^$\n]+)\$/g, '<span class="lp-ai-math">$1</span>')
      .replace(/\\Rightarrow/g, '⇒')
      .replace(/\\rightarrow|\\to/g, '→')
      .replace(/\\times/g, '×')
      .replace(/\\div/g, '÷')
      .replace(/\\neq/g, '≠')
      .replace(/\\leq/g, '≤')
      .replace(/\\geq/g, '≥')
      .replace(/\\pm/g, '±')
      .replace(/`([^`]+)`/g, '<code class="lp-ai-code">$1</code>')
      .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');

    if (opts && opts.inlineListen) {
      // Attach speaker button right after bold German pronouns, words, or sentences (outside phonetic/English tips)
      html = html.replace(/<strong>([^<]{2,110})<\/strong>/g, (full, inner) => {
        if (looksGermanPhrase(inner)) {
          return full + makeDeSpeakBtn(inner);
        }
        return full;
      });
    }
    return html;
  }

  function parseTableRow(line) {
    return line.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
  }

  function formatMarkdown(raw, opts) {
    const inlineListen = Boolean(opts && opts.inlineListen);
    const lines = escapeHtml(stripLeakedMeta(raw)).split(/\r?\n/);
    const out = [];
    let listType = null;
    let inPronSection = false;
    const closeList = () => { if (listType) { out.push(`</${listType}>`); listType = null; } };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) { closeList(); continue; }
      if (line.includes('|') && i + 1 < lines.length && /^\|?[\s:|-]+\|[\s:|-]+\|?$/.test(lines[i + 1].trim())) {
        closeList();
        inPronSection = false;
        const headers = parseTableRow(line);
        const colShouldListen = headers.map(h => {
          if (!inlineListen) return false;
          const cleanH = unescapeBasicHtml(h).replace(/[*_`]/g, '').trim();
          if (DE_SKIP_COL_RE.test(cleanH)) return false;
          return DE_LISTEN_COL_RE.test(cleanH);
        });
        out.push('<div class="lp-ai-table-wrap"><table class="lp-ai-table"><thead><tr>');
        headers.forEach(h => out.push(`<th>${formatInlineMd(h)}</th>`));
        out.push('</tr></thead><tbody>');
        i += 2;
        while (i < lines.length && lines[i].trim().includes('|')) {
          const cells = parseTableRow(lines[i].trim());
          out.push('<tr>');
          cells.forEach((c, cIdx) => {
            const cellHtml = formatInlineMd(c);
            let listenBtn = '';
            if (colShouldListen[cIdx]) {
              const cleanedCell = cleanGermanForSpeech(c);
              if (cleanedCell && !/^[A-ZÄÖÜ]{2,}[- ]/.test(cleanedCell)) {
                listenBtn = makeDeSpeakBtn(cleanedCell);
              }
            }
            out.push(`<td>${listenBtn ? `<span class="lp-de-cell">${cellHtml}${listenBtn}</span>` : cellHtml}</td>`);
          });
          out.push('</tr>');
          i++;
        }
        i--;
        out.push('</tbody></table></div>');
        continue;
      }
      if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) { closeList(); inPronSection = false; out.push('<hr class="lp-ai-hr" />'); continue; }
      const plainLine = unescapeBasicHtml(line).replace(/^#{1,4}\s+/, '').replace(/[*_`]/g, '').trim();
      if (/pronunciation|sound cue|phonetic|sneaky mistake|mini-challenge|challenge/i.test(plainLine) && plainLine.length < 48) {
        inPronSection = /pronunciation|sound cue|phonetic/i.test(plainLine);
      } else if (/^#{1,4}\s+/.test(line) || /example|greeting|vocab|core/i.test(plainLine)) {
        inPronSection = false;
      }
      const allowInline = inlineListen && !inPronSection && !/^(lesson\s+\d|phonetic:)/i.test(plainLine);
      const hMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (hMatch) { closeList(); out.push(`<div class="lp-ai-h">${formatInlineMd(hMatch[1])}</div>`); continue; }
      const ulMatch = line.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (listType !== 'ul') { closeList(); out.push('<ul class="lp-ai-list">'); listType = 'ul'; }
        out.push(`<li>${formatInlineMd(ulMatch[1], { inlineListen: allowInline })}</li>`); continue;
      }
      const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
      if (olMatch) {
        if (listType !== 'ol') { closeList(); out.push('<ol class="lp-ai-list">'); listType = 'ol'; }
        out.push(`<li>${formatInlineMd(olMatch[1], { inlineListen: allowInline })}</li>`); continue;
      }
      closeList();
      out.push(`<p class="lp-ai-p">${formatInlineMd(line, { inlineListen: allowInline })}</p>`);
    }
    closeList();
    return out.join('');
  }

  function renderEmptyWelcome(box) {
    const first = getUserFirstName();
    const wrap = document.createElement('div');
    wrap.className = 'lp-muse-welcome';
    const tagline = state.mode === 'dmat'
      ? 'Ready to crush Equations, Latin Squares & Figures?'
      : `Let’s make German ${state.profile.germanLevel} actually click.`;
    wrap.innerHTML = `
      <img class="lp-clara-welcome-logo" src="${CLARA_LOGO_STACKED}" alt="Clara AI" />
      <div class="lp-muse-welcome-title">${first ? `Hey ${escapeHtml(first)}, I’m Clara AI.` : 'Hey, I’m Clara AI.'}</div>
      <div class="lp-muse-welcome-sub">${escapeHtml(tagline)}</div>
    `;
    const cards = document.createElement('div');
    cards.className = 'lp-muse-starters';
    (STARTERS[state.mode] || []).forEach(st => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lp-muse-starter-card';
      btn.innerHTML = `<div class="lp-muse-st-title">${escapeHtml(st.title)}</div><div class="lp-muse-st-sub">${escapeHtml(st.sub)}</div>`;
      btn.addEventListener('click', () => sendMessage(st.prompt, st.styleOverride ? { styleOverride: st.styleOverride } : undefined));
      cards.appendChild(btn);
    });
    wrap.appendChild(cards);
    box.appendChild(wrap);
  }

  function renderMessages() {
    const box = document.getElementById('lp-ai-messages');
    if (!box) return;
    const list = state.histories[state.mode];
    box.innerHTML = '';

    if (!list.length) {
      renderEmptyWelcome(box);
      return;
    }

    list.forEach((msg, idx) => {
      const div = document.createElement('div');
      div.className = `lp-ai-msg ${msg.role === 'user' ? 'user' : 'model'}`;

      if (msg.isThinking) {
        div.innerHTML = `<div class="lp-muse-thinking"><div class="lp-ai-typing-dots"><span></span><span></span><span></span></div><span>${escapeHtml(getTeacherMeta().name)} is thinking…</span></div>`;
        box.appendChild(div);
        return;
      }

      if (msg.role === 'model' && msg.reaction) {
        const mood = MOOD_ICONS[msg.mood] ? msg.mood : 'warm';
        const reactBar = document.createElement('div');
        reactBar.className = `lp-muse-react-line mood-${mood}`;
        reactBar.innerHTML = `<span class="lp-mood-ico">${MOOD_ICONS[mood]}</span><span class="lp-muse-react-txt">${escapeHtml(msg.reaction)}</span>${msg.xp ? `<span class="lp-muse-xp-chip">+${msg.xp} XP</span>` : ''}`;
        div.appendChild(reactBar);
      }

      const content = document.createElement('div');
      content.className = 'lp-muse-msg-body';
      if (msg.role === 'model') {
        content.innerHTML = formatMarkdown(msg.text, { inlineListen: state.mode === 'german' });
        if (state.mode === 'german') {
          content.addEventListener('click', (e) => {
            const btn = e.target.closest('.lp-de-speak-ico');
            if (!btn) return;
            e.stopPropagation();
            const phrase = btn.getAttribute('data-de') || '';
            if (!phrase) return;
            unlockAudioPlayback();
            // Per-button speed cycle: 1st click = 1.0x, 2nd click = 0.75x, 3rd click resets to 1.0x
            const step = btn.getAttribute('data-speed-step') === '1' ? 1 : 0;
            const playSlow = step === 1;
            const nextStep = playSlow ? '0' : '1';
            btn.setAttribute('data-speed-step', nextStep);
            btn.classList.toggle('slow-next', nextStep === '1');
            btn.setAttribute('title', nextStep === '1' ? `Playing 1x · click again for 0.75x: ${phrase}` : `Playing 0.75x · click again for 1x: ${phrase}`);
            document.querySelectorAll('.lp-de-speak-ico.playing').forEach(x => {
              x.classList.remove('playing', 'slow');
              x.removeAttribute('data-playing-speed');
            });
            btn.classList.add('playing');
            if (playSlow) btn.classList.add('slow');
            btn.setAttribute('data-playing-speed', playSlow ? '0.75x' : '1x');
            speakGerman(phrase, false, {
              slow: playSlow,
              onEnd: () => {
                btn.classList.remove('playing', 'slow');
                btn.removeAttribute('data-playing-speed');
                btn.setAttribute('title', nextStep === '1' ? `Click for 0.75x slow: ${phrase}` : `Listen at 1x: ${phrase}`);
              }
            });
          });
        }
      } else {
        content.textContent = msg.text;
      }
      div.appendChild(content);

      if (msg.role === 'model') {
        const actions = document.createElement('div');
        actions.className = 'lp-ai-msg-actions';
        const btnCopy = document.createElement('button');
        btnCopy.type = 'button';
        btnCopy.className = 'lp-ai-speak-btn';
        btnCopy.textContent = 'Copy';
        btnCopy.addEventListener('click', () => {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(stripLeakedMeta(msg.text)).then(() => {
              btnCopy.textContent = 'Copied';
              setTimeout(() => { btnCopy.textContent = 'Copy'; }, 1200);
            }).catch(() => {});
          }
        });
        actions.appendChild(btnCopy);
        div.appendChild(actions);

        // Dynamic context-aware follow-up chips on the latest Muse reply
        if (idx === list.length - 1 && Array.isArray(msg.next) && msg.next.length) {
          const nextWrap = document.createElement('div');
          nextWrap.className = 'lp-muse-next-row';
          msg.next.slice(0, 3).forEach(label => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'lp-muse-next-chip';
            chip.textContent = label;
            chip.addEventListener('click', () => sendMessage(label));
            nextWrap.appendChild(chip);
          });
          div.appendChild(nextWrap);
        }
      }

      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
  }

  function syncExamLockUI() {
    const panel = document.getElementById('lp-ai-panel');
    const fab = document.getElementById('lp-ai-fab');
    const titleEl = document.getElementById('lp-clara-exam-gate-title');
    const subEl = document.getElementById('lp-clara-exam-gate-sub');
    const lock = getExamLockState();
    const wasLocked = state.examLocked;
    state.examLocked = lock.locked;

    if (panel) panel.classList.toggle('exam-locked', lock.locked);
    if (fab) {
      fab.classList.toggle('exam-locked', lock.locked);
      fab.setAttribute('aria-label', lock.locked ? 'Clara AI paused during exam' : 'Open Clara AI');
      fab.setAttribute('title', lock.locked ? 'Clara AI is paused until you submit your test' : 'Clara AI');
    }
    if (lock.locked) {
      if (titleEl && lock.title) titleEl.textContent = lock.title;
      if (subEl && lock.subtitle) subEl.textContent = lock.subtitle;
      if (!wasLocked) {
        state.settingsOpen = false;
        stopSpeaking();
        state.cancelRecording = true;
        if (state.recording && state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
          try { state.mediaRecorder.stop(); } catch (e) {}
        } else if (state.recording && state.recognition) {
          try { state.recognition.stop(); } catch (e) {}
        }
        setVoiceStatus('idle');
      }
    }
  }

  let _examObserver = null;
  function observeExamTransitions() {
    if (_examObserver || typeof MutationObserver === 'undefined') return;
    const targets = ['view-exam', 'view-transition', 'assessView']
      .map(id => document.getElementById(id))
      .filter(Boolean);
    if (!targets.length) return;
    _examObserver = new MutationObserver(() => {
      syncExamLockUI();
    });
    targets.forEach(el => {
      _examObserver.observe(el, { attributes: true, attributeFilter: ['class', 'style'], subtree: true });
    });
  }

  function syncAuthUI() {
    const panel = document.getElementById('lp-ai-panel');
    if (!panel) return;
    const authed = !!getLoggedInUser();
    panel.classList.toggle('logged-out', !authed);
    if (!authed) {
      state.settingsOpen = false;
      stopSpeaking();
    }
  }

  function renderAll() {
    const panel = document.getElementById('lp-ai-panel');
    if (!panel) return;
    syncExamLockUI();
    syncAuthUI();
    panel.querySelectorAll('.lp-ai-tab').forEach(t => {
      t.classList.toggle('active', t.getAttribute('data-mode') === state.mode);
    });
    const inp = document.getElementById('lp-ai-input');
    if (inp) {
      inp.placeholder = state.mode === 'dmat'
        ? 'Ask Clara AI a dMAT doubt or paste an image…'
        : `Ask Clara AI in German (${state.profile.germanLevel})…`;
    }
    renderHeaderMeta();
    if (!getLoggedInUser() || state.examLocked) return;
    renderPopover();
    renderSpeakingStage();
    renderMessages();
  }

  async function sendMessage(overrideText, opts) {
    const lock = getExamLockState();
    if (lock.locked) { syncExamLockUI(); return; }
    if (!getLoggedInUser()) { openPortalLoginModal(); return; }
    if (state.sending) return;
    const inp = document.getElementById('lp-ai-input');
    const sendBtn = document.getElementById('lp-ai-send');
    const text = (overrideText !== undefined ? String(overrideText) : (inp ? inp.value : '')).trim();
    if (!text && !state.imageBase64) return;

    const activeMode = state.mode;
    const userDisplay = text || '[Question screenshot]';
    const prevHistory = state.histories[activeMode].filter(m => !m.isThinking).slice(-12);

    state.histories[activeMode].push({ role: 'user', text: userDisplay });
    if (inp && overrideText === undefined) inp.value = '';
    const imgB64 = activeMode === 'speaking' ? '' : state.imageBase64;
    const imgMime = activeMode === 'speaking' ? '' : state.imageMime;
    if (activeMode !== 'speaking') { state.imageBase64 = ''; state.imageMime = ''; state.imageName = ''; renderImagePreview(); }

    const missionBefore = getMissionState();
    state.sending = true;
    if (sendBtn) sendBtn.disabled = true;
    if (activeMode === 'speaking') {
      setVoiceStatus('thinking');
    } else {
      state.histories[activeMode].push({ role: 'model', text: '', isThinking: true });
      renderMessages();
    }

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activeMode,
          level: getActiveLevel(activeMode),
          style: (opts && opts.styleOverride) ? opts.styleOverride : state.profile.style,
          scenario: state.profile.scenario,
          teacher: state.teacher,
          examActive: getExamLockState().locked,
          missionStep: activeMode === 'speaking' ? missionBefore.activeLabel : '',
          pageContext: { ...getPageContext(), examActive: getExamLockState().locked },
          learnerProfile: {
            name: getUserDisplayName(),
            firstName: getUserFirstName(),
            xp: state.profile.xp,
            streak: state.profile.streak,
            avgPronScore: getAvgPronScore(),
            weakWords: state.profile.weakWords
          },
          message: text || 'Carefully read and solve the question in this image step by step, verifying your answer.',
          history: prevHistory,
          imageBase64: imgB64,
          imageMime: imgMime
        })
      });
      const data = await res.json().catch(() => ({}));
      if (activeMode !== 'speaking') state.histories[activeMode].pop();

      if (res.status === 403 && data.examLocked) {
        syncExamLockUI();
        return;
      }

      if (!res.ok || !data.reply) {
        const errMsg = data.error || 'Could not reach Clara AI right now. Please try again.';
        state.histories[activeMode].push({ role: 'model', text: errMsg, mood: 'encouraging', reaction: 'Quick hiccup — let us retry!' });
        if (activeMode === 'speaking') {
          state.lastDe = errMsg; state.lastEn = ''; state.lastTip = ''; state.lastScore = null; state.lastBetter = ''; state.lastNext = [];
          renderVoiceCaptions(); setVoiceStatus('idle');
        }
      } else {
        const mood = MOOD_ICONS[data.mood] ? data.mood : 'warm';
        const reaction = data.reaction || 'Nice one — keep going!';
        const xpGain = Number(data.xp) || 10;
        const nextChips = Array.isArray(data.next) ? data.next.slice(0, 3) : [];
        state.lastNext = nextChips;
        triggerMoodReaction(mood, reaction, xpGain);
        awardXpFloat(xpGain);

        state.histories[activeMode].push({
          role: 'model',
          text: data.reply,
          mood,
          reaction,
          xp: xpGain,
          next: nextChips
        });

        if (activeMode === 'speaking') {
          state.missionTurns += 1;
          incrementDailySpeakingTurn();
          const mAfter = getMissionState();
          if (mAfter.done && !state.missionRewarded) {
            state.missionRewarded = true;
            triggerMoodReaction('celebrate', `${mAfter.title} complete!`, 15);
            awardXpFloat(15);
          }
          const parsed = parseSpeakingReply(data.reply);
          state.lastDe = parsed.de;
          state.lastEn = parsed.en;
          state.lastTip = parsed.tip;
          state.lastScore = parsed.score;
          state.lastBetter = parsed.better;
          renderMissionAndGoal();
          renderVoiceCaptions();
          speakGerman(parsed.de, true, { karaokeId: 'lp-ai-cap-de' });
        }
      }
      persistHistories();
    } catch (err) {
      if (activeMode !== 'speaking') state.histories[activeMode].pop();
      const netMsg = 'Network error. Check that the server is running and try again.';
      state.histories[activeMode].push({ role: 'model', text: netMsg, mood: 'encouraging', reaction: 'Connection dropped for a sec.' });
      if (activeMode === 'speaking') {
        state.lastDe = netMsg; state.lastEn = ''; state.lastTip = ''; state.lastScore = null; state.lastBetter = ''; state.lastNext = [];
        renderVoiceCaptions(); setVoiceStatus('idle');
      }
    } finally {
      state.sending = false;
      if (sendBtn) sendBtn.disabled = false;
      if (activeMode !== 'speaking') {
        renderMessages();
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildWidget);
  else buildWidget();
})();
