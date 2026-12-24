/* ai_tutor.js — Clara AI v2 (Clean Monochrome Learning Companion) */
(function () {
  'use strict';

  if (window.__claraV2Initialized) return;
  window.__claraV2Initialized = true;

  const STORAGE_PROFILE_KEY = 'lp_muse_profile_v1';
  const STORAGE_STATE_KEY = 'lp_clara_v2_state';
  const VALID_MODES = ['german', 'speaking', 'dmat'];
  const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const DMAT_STYLES = [
    { id: 'explain', label: 'Explain' },
    { id: 'hint', label: 'Hint' },
    { id: 'shortcut', label: 'Shortcut' },
    { id: 'quiz', label: 'Quiz' }
  ];
  const SCENARIOS = [
    { id: 'general', label: 'Daily Conversation' },
    { id: 'cafe', label: 'Berlin Café' },
    { id: 'directions', label: 'Munich Directions' },
    { id: 'university', label: 'Master’s Advisor' },
    { id: 'doctor', label: 'Doctor’s Visit' },
    { id: 'job', label: 'Job Interview' },
    { id: 'goethe', label: 'Goethe Oral Exam' },
    { id: 'shopping', label: 'At the Store' }
  ];

  const GERMAN_STARTERS = [
    'Correct my German sentence: Ich gehe zu Schule jeden Tag.',
    'Explain der, die, and das with simple beginner examples.',
    'Teach me 5 polite ways to introduce myself in A1 German.'
  ];

  const DMAT_STARTERS = [
    'How do I spot rotation patterns in Figure Sequences?',
    'Walk me through solving a 4×4 Latin Square quickly.',
    'Give me one practice Mathematical Equations question.'
  ];

  const AVATAR_SRCS = {
    idle: 'assets/anna_idle.png',
    speak: 'assets/anna_speak.png',
    think: 'assets/anna_think.png'
  };

  /* ── SVG Icons (crisp 1.8px monochrome strokes) ── */
  const ICONS = {
    close: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6L6 18M6 6l12 12"/></svg>',
    trash: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
    send: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>',
    clip: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 01-8.49-8.49l9.19-9.19a4 4 0 015.66 5.66l-9.2 9.19a2 2 0 01-2.83-2.83l8.49-8.48"/></svg>',
    mic: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0"/><path d="M12 18v3"/><path d="M9 21h6"/></svg>',
    speaker: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 010 7.07"/></svg>',
    shield: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4v5c0 5-3.4 8.4-8 9-4.6-.6-8-4-8-9V7l8-4z"/><path d="M9 12l2 2 4-4"/></svg>'
  };

  /* ── Safe Helpers ── */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayIso() {
    return new Date().toISOString().slice(0, 10);
  }

  function detectDefaultMode() {
    const p = window.location.pathname.toLowerCase();
    if (/dmat|figure|math|latin|official_exam|subject/.test(p)) return 'dmat';
    return 'german';
  }

  function getAuthUser() {
    try {
      if (window.AuthManager && typeof window.AuthManager.getUser === 'function') {
        return window.AuthManager.getUser();
      }
    } catch (_) {}
    return null;
  }

  function isLoggedIn() {
    try {
      return !!(window.AuthManager && typeof window.AuthManager.isLoggedIn === 'function' && window.AuthManager.isLoggedIn());
    } catch (_) {
      return false;
    }
  }

  function loadProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_PROFILE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          xp: Math.max(0, Number(parsed.xp) || 0),
          streak: Math.max(0, Number(parsed.streak) || 0),
          lastDate: parsed.lastDate || ''
        };
      }
    } catch (_) {}
    return { xp: 0, streak: 0, lastDate: '' };
  }

  function awardXp(amount) {
    const delta = Math.max(0, Math.min(40, Number(amount) || 0));
    if (!delta) return loadProfile();
    const prof = loadProfile();
    const today = todayIso();
    if (prof.lastDate !== today) {
      const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
      prof.streak = prof.lastDate === yesterday ? prof.streak + 1 : 1;
      prof.lastDate = today;
    }
    prof.xp += delta;
    try {
      localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(prof));
      window.dispatchEvent(new CustomEvent('lp-progress-updated', { detail: prof }));
    } catch (_) {}
    return prof;
  }

  function loadSavedState() {
    const def = {
      mode: detectDefaultMode(),
      level: 'A1',
      style: 'explain',
      scenario: 'general',
      threads: { german: [], speaking: [], dmat: [] }
    };
    try {
      const raw = sessionStorage.getItem(STORAGE_STATE_KEY);
      if (!raw) return def;
      const s = JSON.parse(raw);
      return {
        mode: VALID_MODES.includes(s.mode) ? s.mode : def.mode,
        level: CEFR_LEVELS.includes(s.level) ? s.level : 'A1',
        style: DMAT_STYLES.some(x => x.id === s.style) ? s.style : 'explain',
        scenario: SCENARIOS.some(x => x.id === s.scenario) ? s.scenario : 'general',
        threads: {
          german: Array.isArray(s.threads && s.threads.german) ? s.threads.german.slice(-24) : [],
          speaking: Array.isArray(s.threads && s.threads.speaking) ? s.threads.speaking.slice(-20) : [],
          dmat: Array.isArray(s.threads && s.threads.dmat) ? s.threads.dmat.slice(-24) : []
        }
      };
    } catch (_) {
      return def;
    }
  }

  function saveState() {
    try {
      const slim = {
        mode: state.mode,
        level: state.level,
        style: state.style,
        scenario: state.scenario,
        threads: {
          german: state.threads.german.slice(-24).map(stripImageData),
          speaking: state.threads.speaking.slice(-20).map(stripImageData),
          dmat: state.threads.dmat.slice(-24).map(stripImageData)
        }
      };
      sessionStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(slim));
    } catch (_) {}
  }

  function stripImageData(msg) {
    if (!msg || !msg.imagePreview) return msg;
    const copy = Object.assign({}, msg);
    delete copy.imagePreview;
    return copy;
  }

  function isElementVisible(id) {
    const el = document.getElementById(id);
    if (!el) return false;
    if (el.classList.contains('hidden')) return false;
    const style = window.getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }

  function getExamLockState() {
    const assessEl = document.getElementById('assess-view');
    const assessAnswersRevealed = !!(
      assessEl &&
      (assessEl.dataset.answersRevealed === 'true' ||
        assessEl.querySelector('.answer-box.show, .assess-answer.show, .solution-box.open, [data-revealed="true"]'))
    );
    const snapshot = {
      viewExamVisible: isElementVisible('view-exam'),
      viewTransitionVisible: isElementVisible('view-transition'),
      assessViewVisible: isElementVisible('assess-view'),
      assessAnswersRevealed
    };
    if (window.ClaraLogic && typeof window.ClaraLogic.isExamStateActive === 'function') {
      return window.ClaraLogic.isExamStateActive(snapshot);
    }
    return { locked: snapshot.viewExamVisible || snapshot.viewTransitionVisible, reason: 'exam', title: 'Exam in Progress', subtitle: 'Clara AI is paused until you submit your test.' };
  }

  function getPageContext() {
    const h1 = document.querySelector('h1');
    return {
      path: window.location.pathname,
      title: document.title || '',
      topic: h1 ? h1.textContent.trim().slice(0, 120) : ''
    };
  }

  function parseInlineMarkdown(escapedText) {
    return escapedText
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  }

  function renderMarkdown(rawText) {
    const safe = escapeHtml(String(rawText || '').trim());
    if (!safe) return '';
    const lines = safe.split(/\r?\n/);
    const out = [];
    let listType = null;
    let tableRows = [];

    const closeList = () => {
      if (listType) {
        out.push(`</${listType}>`);
        listType = null;
      }
    };

    const flushTable = () => {
      if (!tableRows.length) return;
      const bodyRows = tableRows.filter(r => !/^[\s|:-]+$/.test(r));
      if (bodyRows.length) {
        out.push('<div class="clara-table-wrap"><table class="clara-table">');
        bodyRows.forEach((row, idx) => {
          const cells = row.replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim());
          const tag = idx === 0 ? 'th' : 'td';
          out.push('<tr>' + cells.map(c => `<${tag}>${parseInlineMarkdown(c)}</${tag}>`).join('') + '</tr>');
        });
        out.push('</table></div>');
      }
      tableRows = [];
    };

    lines.forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed) {
        closeList();
        flushTable();
        return;
      }
      if (/^\|.*\|$/.test(trimmed)) {
        closeList();
        tableRows.push(trimmed);
        return;
      }
      flushTable();

      const ulMatch = trimmed.match(/^[-•*]\s+(.*)$/);
      if (ulMatch) {
        if (listType !== 'ul') { closeList(); out.push('<ul>'); listType = 'ul'; }
        out.push(`<li>${parseInlineMarkdown(ulMatch[1])}</li>`);
        return;
      }
      const olMatch = trimmed.match(/^\d+[.)]\s+(.*)$/);
      if (olMatch) {
        if (listType !== 'ol') { closeList(); out.push('<ol>'); listType = 'ol'; }
        out.push(`<li>${parseInlineMarkdown(olMatch[1])}</li>`);
        return;
      }
      closeList();
      const headMatch = trimmed.match(/^#{1,3}\s+(.*)$/);
      if (headMatch) {
        out.push(`<p><strong>${parseInlineMarkdown(headMatch[1])}</strong></p>`);
      } else {
        out.push(`<p>${parseInlineMarkdown(trimmed)}</p>`);
      }
    });

    closeList();
    flushTable();
    return out.join('');
  }

  function parseSpeakingReply(rawText) {
    const text = String(rawText || '').trim();
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    let de = '';
    let en = '';
    let tip = '';
    let score = '';
    let better = '';
    lines.forEach((l) => {
      if (/^DE\s*:/i.test(l)) de = l.replace(/^DE\s*:/i, '').trim();
      else if (/^EN\s*:/i.test(l)) en = l.replace(/^EN\s*:/i, '').trim();
      else if (/^Tip\s*:/i.test(l)) tip = l.replace(/^Tip\s*:/i, '').trim();
      else if (/^Score\s*:/i.test(l)) score = l.replace(/^Score\s*:/i, '').trim();
      else if (/^Better\s*:/i.test(l)) better = l.replace(/^Better\s*:/i, '').trim();
    });
    if (!de && !en) {
      de = text;
    }
    return { de, en, tip, score, better };
  }

  function extractGermanForSpeech(rawText) {
    const parsed = parseSpeakingReply(rawText);
    if (parsed.de && parsed.de !== rawText) return parsed.de;
    return String(rawText || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/[*_`#]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 420);
  }

  /* ── Speech Synthesis (browser-native, zero /api/tts 502 noise) ── */
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  let cachedVoices = [];
  if (synth) {
    const loadVoices = () => { try { cachedVoices = synth.getVoices() || []; } catch (_) {} };
    loadVoices();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', loadVoices);
  }

  function stopSpeaking() {
    if (!synth) return;
    try { synth.cancel(); } catch (_) {}
    if (avatarState === 'speak') {
      avatarState = 'idle';
      updateSpeakVisuals();
    }
  }

  function speakText(text, lang, rate) {
    if (!synth || !text) return;
    stopSpeaking();
    const utter = new SpeechSynthesisUtterance(String(text));
    const useLang = lang || 'de-DE';
    utter.lang = useLang;
    utter.rate = rate || (useLang.startsWith('de') ? 0.94 : 1.0);
    utter.pitch = 1.0;

    if (useLang.startsWith('de') && cachedVoices.length) {
      let best = null;
      if (window.ClaraLogic && typeof window.ClaraLogic.pickBestGermanVoice === 'function') {
        best = window.ClaraLogic.pickBestGermanVoice(cachedVoices, 'female');
      } else {
        best = cachedVoices.find(v => String(v.lang).toLowerCase().startsWith('de')) || null;
      }
      if (best) utter.voice = best;
    }

    utter.onstart = () => {
      avatarState = 'speak';
      updateSpeakVisuals();
    };
    utter.onend = () => {
      if (avatarState === 'speak') avatarState = 'idle';
      updateSpeakVisuals();
    };
    utter.onerror = () => {
      if (avatarState === 'speak') avatarState = 'idle';
      updateSpeakVisuals();
    };

    try { synth.speak(utter); } catch (_) {}
  }

  /* ── Speech Recognition (Mic in Speak tab) ── */
  const SpeechRec = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition || null) : null;
  let recognition = null;
  let isListening = false;

  function stopListening() {
    isListening = false;
    if (recognition) {
      try { recognition.abort(); } catch (_) {}
      recognition = null;
    }
    updateSpeakVisuals();
  }

  function toggleListening() {
    if (isListening) {
      stopListening();
      return;
    }
    if (!SpeechRec) {
      lastError = 'Voice input is not supported in this browser. Type your German reply below.';
      renderPanel();
      return;
    }
    stopSpeaking();
    lastError = '';
    try {
      recognition = new SpeechRec();
      recognition.lang = 'de-DE';
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      let finalTranscript = '';

      recognition.onstart = () => {
        isListening = true;
        heardText = '';
        updateSpeakVisuals();
      };
      recognition.onresult = (e) => {
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const piece = e.results[i][0].transcript;
          if (e.results[i].isFinal) finalTranscript += piece + ' ';
          else interim += piece;
        }
        heardText = (finalTranscript + interim).trim();
        updateSpeakVisuals();
      };
      recognition.onerror = (e) => {
        isListening = false;
        if (e && e.error !== 'no-speech' && e.error !== 'aborted') {
          lastError = 'Could not hear audio clearly. Try again or type below.';
        }
        renderPanel();
      };
      recognition.onend = () => {
        const spoken = heardText.trim();
        isListening = false;
        recognition = null;
        if (spoken) {
          sendMessage(spoken);
        } else {
          updateSpeakVisuals();
        }
      };
      recognition.start();
    } catch (_) {
      isListening = false;
      lastError = 'Microphone permission was blocked. You can type your reply below.';
      renderPanel();
    }
  }

  /* ── Runtime State ── */
  const state = loadSavedState();
  let isOpen = false;
  let isSending = false;
  let lastError = '';
  let avatarState = 'idle'; // idle | speak | think
  let heardText = '';
  let pendingImage = null; // { base64, mime, name, dataUrl }

  /* ── Build Persistent DOM Shell ── */
  const fab = document.createElement('button');
  fab.id = 'lp-ai-fab';
  fab.type = 'button';
  fab.className = 'lp-ai-fab';
  fab.setAttribute('aria-label', 'Open Clara AI');
  fab.setAttribute('aria-expanded', 'false');
  fab.innerHTML = `<img class="lp-ai-fab-mark" src="assets/clara_mark.png" alt="" aria-hidden="true" /><span>CLARA AI</span><span class="lp-ai-fab-dot" aria-hidden="true"></span>`;

  const backdrop = document.createElement('div');
  backdrop.className = 'clara-backdrop';
  backdrop.setAttribute('aria-hidden', 'true');

  const panel = document.createElement('aside');
  panel.id = 'lp-ai-panel';
  panel.className = 'lp-ai-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-modal', 'false');
  panel.setAttribute('aria-label', 'Clara AI Study Companion');

  document.body.appendChild(backdrop);
  document.body.appendChild(panel);
  document.body.appendChild(fab);

  function syncFabExamState() {
    const lock = getExamLockState();
    fab.classList.toggle('exam-locked', lock.locked);
    fab.setAttribute('aria-label', lock.locked ? 'Clara AI paused during exam' : 'Open Clara AI');
    return lock;
  }

  function openPanel() {
    isOpen = true;
    fab.classList.add('is-open');
    fab.setAttribute('aria-expanded', 'true');
    panel.classList.add('is-open');
    if (window.innerWidth <= 640) {
      backdrop.classList.add('is-open');
    }
    renderPanel();
    setTimeout(() => {
      const inp = document.getElementById('lp-ai-input');
      if (inp && window.innerWidth > 640) inp.focus();
    }, 180);
  }

  function closePanel() {
    isOpen = false;
    stopSpeaking();
    stopListening();
    fab.classList.remove('is-open');
    fab.setAttribute('aria-expanded', 'false');
    panel.classList.remove('is-open');
    backdrop.classList.remove('is-open');
  }

  function updateSpeakVisuals() {
    const wrap = panel.querySelector('.clara-avatar-wrap');
    const img = panel.querySelector('.clara-avatar-circle img');
    const status = panel.querySelector('.clara-speak-status');
    const micBtn = panel.querySelector('.clara-mic-btn');
    const heardBox = panel.querySelector('.clara-heard-chip');

    const visual = isListening ? 'listening' : (isSending ? 'thinking' : (avatarState === 'speak' ? 'speaking' : 'idle'));
    if (wrap) {
      wrap.classList.toggle('is-speaking', visual === 'speaking');
      wrap.classList.toggle('is-listening', visual === 'listening');
      wrap.classList.toggle('is-thinking', visual === 'thinking');
    }
    if (img) {
      const want = visual === 'speaking' ? AVATAR_SRCS.speak : (visual === 'thinking' ? AVATAR_SRCS.think : AVATAR_SRCS.idle);
      if (img.getAttribute('src') !== want) img.setAttribute('src', want);
    }
    if (status) {
      status.textContent = visual === 'listening'
        ? 'Listening… speak German'
        : visual === 'thinking'
          ? 'Clara is thinking…'
          : visual === 'speaking'
            ? 'Clara is speaking…'
            : 'Tap the mic or type below';
    }
    if (micBtn) {
      micBtn.classList.toggle('is-listening', isListening);
      micBtn.setAttribute('aria-label', isListening ? 'Stop listening' : 'Speak German');
    }
    if (heardBox) {
      heardBox.innerHTML = heardText
        ? `Heard: <strong>${escapeHtml(heardText)}</strong>`
        : 'Ready when you are.';
      heardBox.style.display = (isListening || heardText) ? 'block' : 'none';
    }
  }

  function buildHeaderHtml(showClear) {
    const prof = loadProfile();
    const xpHtml = isLoggedIn() && prof.xp > 0
      ? `<span class="clara-xp-badge" title="Total Clara AI XP">${prof.xp} XP</span>`
      : '';
    const subText = state.mode === 'dmat'
      ? `dMAT Coach · ${DMAT_STYLES.find(s => s.id === state.style)?.label || 'Explain'}`
      : state.mode === 'speaking'
        ? `Speaking · ${state.level}`
        : `German Tutor · ${state.level}`;

    return `
      <div class="clara-head">
        <div class="clara-brand">
          <div class="clara-brand-mark">
            <img src="assets/clara_mark.png" alt="Clara AI" />
          </div>
          <div class="clara-brand-text">
            <span class="clara-title">Clara AI</span>
            <span class="clara-sub">${escapeHtml(subText)}</span>
          </div>
        </div>
        <div class="clara-head-actions">
          ${xpHtml}
          ${showClear ? `<button type="button" class="clara-icon-btn" data-action="clear" aria-label="Clear conversation" title="New chat">${ICONS.trash}</button>` : ''}
          <button type="button" class="clara-icon-btn" data-action="close" aria-label="Close Clara AI" title="Close">${ICONS.close}</button>
        </div>
      </div>
    `;
  }

  function buildTabsHtml() {
    const tabs = [
      { id: 'german', label: 'Chat' },
      { id: 'speaking', label: 'Speak' },
      { id: 'dmat', label: 'dMAT' }
    ];
    let subHtml = '';
    if (state.mode === 'german') {
      subHtml = `<div class="clara-subbar" aria-label="German level">${CEFR_LEVELS.map(lvl =>
        `<button type="button" class="clara-pill${state.level === lvl ? ' is-active' : ''}" data-level="${lvl}">${lvl}</button>`
      ).join('')}</div>`;
    } else if (state.mode === 'dmat') {
      subHtml = `<div class="clara-subbar" aria-label="Coaching style">${DMAT_STYLES.map(st =>
        `<button type="button" class="clara-pill${state.style === st.id ? ' is-active' : ''}" data-style="${st.id}">${escapeHtml(st.label)}</button>`
      ).join('')}</div>`;
    }

    return `
      <div class="clara-tabs-wrap">
        <div class="clara-tabs" role="tablist" aria-label="Clara AI modes">
          ${tabs.map(t => `<button type="button" role="tab" aria-selected="${state.mode === t.id}" class="clara-tab${state.mode === t.id ? ' is-active' : ''}" data-mode="${t.id}">${t.label}</button>`).join('')}
        </div>
        ${subHtml}
      </div>
    `;
  }

  function buildChatBodyHtml() {
    const thread = state.threads[state.mode] || [];
    if (!thread.length && !isSending && !lastError) {
      const starters = state.mode === 'dmat' ? DMAT_STARTERS : GERMAN_STARTERS;
      const title = state.mode === 'dmat' ? 'Ask a dMAT question' : `Practice German (${state.level})`;
      const desc = state.mode === 'dmat'
        ? 'Get step-by-step explanations, hints, shortcuts, or practice questions.'
        : 'Correct sentences, learn grammar clearly, or ask about any A1 lesson.';
      return `
        <div class="clara-messages" id="clara-messages">
          <div class="clara-empty">
            <div class="clara-empty-mark"><img src="assets/clara_mark.png" alt="" /></div>
            <h3 class="clara-empty-title">${escapeHtml(title)}</h3>
            <p class="clara-empty-desc">${escapeHtml(desc)}</p>
            <div class="clara-starters">
              ${starters.map(s => `<button type="button" class="clara-starter-btn" data-send="${escapeHtml(s)}">${escapeHtml(s)}</button>`).join('')}
            </div>
          </div>
        </div>
      `;
    }

    const items = thread.map((m, idx) => {
      const isLast = idx === thread.length - 1;
      if (m.role === 'user') {
        const imgTag = m.imagePreview ? `<img class="clara-msg-img" src="${escapeHtml(m.imagePreview)}" alt="Attached question" />` : '';
        return `<div class="clara-msg is-user"><div class="clara-bubble">${imgTag}${renderMarkdown(m.text)}</div></div>`;
      }
      const nextChips = isLast && !isSending && Array.isArray(m.next) && m.next.length
        ? `<div class="clara-followups">${m.next.slice(0, 3).map(n => `<button type="button" class="clara-followup-btn" data-send="${escapeHtml(n)}">${escapeHtml(n)}</button>`).join('')}</div>`
        : '';
      const listenBtn = state.mode === 'german'
        ? `<button type="button" class="clara-mini-btn" data-speak-idx="${idx}" aria-label="Listen">${ICONS.speaker} Listen</button>`
        : '';
      const reactionHtml = m.reaction ? `<span class="clara-reaction">${escapeHtml(m.reaction)}</span>` : '';
      return `
        <div class="clara-msg is-assistant">
          <div class="clara-bubble">${renderMarkdown(m.text)}</div>
          ${(listenBtn || reactionHtml) ? `<div class="clara-msg-meta">${listenBtn}${reactionHtml}</div>` : ''}
          ${nextChips}
        </div>
      `;
    }).join('');

    const typingHtml = isSending
      ? `<div class="clara-msg is-assistant"><div class="clara-bubble"><div class="clara-typing" aria-label="Clara is replying"><span></span><span></span><span></span></div></div></div>`
      : '';
    const errHtml = lastError ? `<div class="clara-error" role="alert">${escapeHtml(lastError)}</div>` : '';

    return `<div class="clara-messages" id="clara-messages">${items}${typingHtml}${errHtml}</div>`;
  }

  function buildSpeakBodyHtml() {
    const thread = state.threads.speaking || [];
    const userTurns = thread.filter(m => m.role === 'user').length;
    const lastAssistant = [...thread].reverse().find(m => m.role === 'assistant');
    const mission = window.ClaraLogic && typeof window.ClaraLogic.computeMissionProgress === 'function'
      ? window.ClaraLogic.computeMissionProgress(state.scenario, userTurns)
      : { title: 'Daily Conversation', activeLabel: 'Say hello & mood', completedSteps: 0, totalSteps: 4, pct: 0, starters: ['Hallo! Mir geht es gut.'] };

    const user = getAuthUser();
    const firstName = user && user.name ? user.name.trim().split(/\s+/)[0] : '';
    const defaultDe = firstName
      ? `Hallo ${firstName}! Ich bin Clara. Wie geht es dir heute?`
      : 'Hallo! Ich bin Clara. Wie geht es dir heute?';
    const defaultEn = 'Hi! I am Clara. How are you today?';

    const parsed = lastAssistant ? parseSpeakingReply(lastAssistant.text) : { de: defaultDe, en: defaultEn, tip: '', score: '', better: '' };
    const chips = lastAssistant && Array.isArray(lastAssistant.next) && lastAssistant.next.length
      ? lastAssistant.next.slice(0, 3)
      : mission.starters.slice(0, 3);

    const tipParts = [parsed.score, parsed.better, parsed.tip].filter(Boolean);
    const tipHtml = tipParts.length
      ? `<div class="clara-caption-tip">${tipParts.map(t => escapeHtml(t)).join(' · ')}</div>`
      : '';

    const errHtml = lastError ? `<div class="clara-error" role="alert" style="width:100%">${escapeHtml(lastError)}</div>` : '';

    return `
      <div class="clara-speak-stage">
        <div class="clara-speak-top">
          <select class="clara-select" id="clara-scenario-select" aria-label="Speaking scenario">
            ${SCENARIOS.map(sc => `<option value="${sc.id}"${sc.id === state.scenario ? ' selected' : ''}>${escapeHtml(sc.label)}</option>`).join('')}
          </select>
          <select class="clara-select" id="clara-speak-level" aria-label="Speaking level" style="width:74px;">
            ${CEFR_LEVELS.map(lvl => `<option value="${lvl}"${lvl === state.level ? ' selected' : ''}>${lvl}</option>`).join('')}
          </select>
        </div>

        <div class="clara-mission-bar">
          <div class="clara-mission-row">
            <strong>${escapeHtml(mission.activeLabel)}</strong>
            <span>${mission.completedSteps}/${mission.totalSteps}</span>
          </div>
          <div class="clara-progress-track">
            <div class="clara-progress-fill" style="width:${mission.pct}%"></div>
          </div>
        </div>

        <div class="clara-avatar-wrap">
          <div class="clara-avatar-ring"></div>
          <div class="clara-avatar-circle">
            <img src="${AVATAR_SRCS.idle}" alt="Clara AI teacher" />
          </div>
        </div>

        <div class="clara-speak-status">Tap the mic or type below</div>

        <div class="clara-caption-card">
          <p class="clara-caption-de">${escapeHtml(parsed.de)}</p>
          ${parsed.en ? `<p class="clara-caption-en">${escapeHtml(parsed.en)}</p>` : ''}
          ${tipHtml}
        </div>

        <div class="clara-heard-chip" style="display:${(isListening || heardText) ? 'block' : 'none'}">
          ${heardText ? `Heard: <strong>${escapeHtml(heardText)}</strong>` : 'Ready when you are.'}
        </div>

        ${errHtml}

        <div class="clara-speak-controls">
          <button type="button" class="clara-ctrl-pill" data-action="replay-slow" title="Listen slowly (0.75x)">Slow</button>
          <button type="button" class="clara-mic-btn${isListening ? ' is-listening' : ''}" data-action="mic" aria-label="${isListening ? 'Stop listening' : 'Speak German'}">${ICONS.mic}</button>
          <button type="button" class="clara-ctrl-pill" data-action="replay" title="Replay Clara">Replay</button>
        </div>

        <div class="clara-speak-starters">
          ${chips.map(c => `<button type="button" class="clara-followup-btn" data-send="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}
        </div>
      </div>
    `;
  }

  function buildComposerHtml() {
    const placeholder = state.mode === 'dmat'
      ? 'Ask a dMAT question…'
      : state.mode === 'speaking'
        ? 'Or type your German reply…'
        : 'Ask Clara anything in English or German…';

    const attachPreview = pendingImage
      ? `<div class="clara-attach-preview"><img src="${escapeHtml(pendingImage.dataUrl)}" alt="Attachment preview" /><span>${escapeHtml(pendingImage.name || 'Image attached')}</span><button type="button" class="clara-attach-remove" data-action="remove-image" aria-label="Remove image">&times;</button></div>`
      : '';

    const attachBtn = state.mode === 'dmat'
      ? `<button type="button" class="clara-compose-icon" data-action="attach" aria-label="Attach question image" title="Attach image">${ICONS.clip}</button><input type="file" id="clara-file-input" accept="image/*" hidden />`
      : '';

    return `
      <div class="clara-composer">
        ${attachPreview}
        <div class="lp-ai-input-row">
          ${attachBtn}
          <textarea id="lp-ai-input" class="lp-ai-input" rows="1" placeholder="${escapeHtml(placeholder)}" aria-label="Message Clara AI"></textarea>
          <button type="button" class="clara-send-btn" data-action="send" ${isSending ? 'disabled' : ''} aria-label="Send message">${ICONS.send}</button>
        </div>
      </div>
    `;
  }

  function renderPanel() {
    const lock = syncFabExamState();
    const prevInp = document.getElementById('lp-ai-input');
    const prevVal = prevInp ? prevInp.value : '';

    if (lock.locked) {
      panel.innerHTML = `
        ${buildHeaderHtml(false)}
        <div class="clara-gate">
          <div class="clara-gate-icon">${ICONS.shield}</div>
          <h3 class="clara-gate-title">${escapeHtml(lock.title || 'Exam in Progress')}</h3>
          <p class="clara-gate-desc">${escapeHtml(lock.subtitle || 'Clara AI is paused while you take your test.')}</p>
        </div>
      `;
      return;
    }

    if (!isLoggedIn()) {
      panel.innerHTML = `
        ${buildHeaderHtml(false)}
        <div class="clara-gate">
          <div class="clara-gate-icon"><img src="assets/clara_mark.png" alt="Clara AI" /></div>
          <h3 class="clara-gate-title">Meet Clara AI</h3>
          <p class="clara-gate-desc">Sign in to practice German conversations, check sentences, and get step-by-step dMAT coaching.</p>
          <button type="button" class="clara-gate-btn" data-action="signin">Sign In</button>
        </div>
      `;
      return;
    }

    const bodyHtml = state.mode === 'speaking' ? buildSpeakBodyHtml() : buildChatBodyHtml();
    panel.innerHTML = `
      ${buildHeaderHtml((state.threads[state.mode] || []).length > 0)}
      ${buildTabsHtml()}
      <div class="clara-body">${bodyHtml}</div>
      ${buildComposerHtml()}
    `;

    const newInp = document.getElementById('lp-ai-input');
    if (newInp && prevVal) {
      newInp.value = prevVal;
      autoResize(newInp);
    }

    const msgBox = document.getElementById('clara-messages');
    if (msgBox) {
      msgBox.scrollTop = msgBox.scrollHeight;
    }

    if (state.mode === 'speaking') {
      updateSpeakVisuals();
    }
  }

  function autoResize(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(110, el.scrollHeight) + 'px';
  }

  function currentSpokenDe() {
    const thread = state.threads.speaking || [];
    const lastAssistant = [...thread].reverse().find(m => m.role === 'assistant');
    if (lastAssistant) return parseSpeakingReply(lastAssistant.text).de;
    const user = getAuthUser();
    const firstName = user && user.name ? user.name.trim().split(/\s+/)[0] : '';
    return firstName ? `Hallo ${firstName}! Ich bin Clara. Wie geht es dir heute?` : 'Hallo! Ich bin Clara. Wie geht es dir heute?';
  }

  function getAuthHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    try {
      if (window.AuthManager && typeof window.AuthManager.getToken === 'function') {
        const tok = window.AuthManager.getToken();
        if (tok) headers['Authorization'] = 'Bearer ' + tok;
      }
    } catch (_) {}
    return headers;
  }

  async function sendMessage(overrideText) {
    if (isSending) return;
    const lock = getExamLockState();
    if (lock.locked || !isLoggedIn()) {
      renderPanel();
      return;
    }

    const inp = document.getElementById('lp-ai-input');
    const text = String(overrideText != null ? overrideText : (inp ? inp.value : '')).trim();
    const imgPayload = pendingImage ? { base64: pendingImage.base64, mime: pendingImage.mime, dataUrl: pendingImage.dataUrl } : null;

    if (!text && !imgPayload) return;

    lastError = '';
    if (inp && overrideText == null) {
      inp.value = '';
      autoResize(inp);
    }
    pendingImage = null;
    stopSpeaking();

    const mode = state.mode;
    const thread = state.threads[mode];
    const historyForApi = thread.slice(-10).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.text
    }));

    thread.push({
      role: 'user',
      text: text || 'Please analyze this question image.',
      imagePreview: imgPayload ? imgPayload.dataUrl : undefined
    });

    isSending = true;
    avatarState = 'think';
    saveState();
    renderPanel();

    const missionStep = mode === 'speaking' && window.ClaraLogic && typeof window.ClaraLogic.computeMissionProgress === 'function'
      ? window.ClaraLogic.computeMissionProgress(state.scenario, thread.filter(m => m.role === 'user').length - 1).activeLabel
      : '';

    const user = getAuthUser();
    const prof = loadProfile();

    try {
      const resp = await fetch('/api/chat', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          message: text || 'Please solve and explain the question in this image.',
          history: historyForApi,
          mode,
          level: mode === 'dmat' ? 'exam' : state.level,
          style: state.style,
          scenario: state.scenario,
          task: 'chat',
          pageContext: getPageContext(),
          learnerProfile: { name: user && user.name ? user.name : '', xp: prof.xp, streak: prof.streak },
          missionStep,
          examActive: lock.locked,
          imageBase64: imgPayload ? imgPayload.base64 : undefined,
          imageMime: imgPayload ? imgPayload.mime : undefined
        })
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        if (resp.status === 403 && data && data.examLocked) {
          lastError = data.error || 'Clara AI is paused during exams.';
        } else {
          lastError = (data && data.error) || 'Could not reach Clara AI. Please try again.';
        }
        return;
      }

      const replyText = String(data.reply || '').trim() || 'Let’s try asking that another way.';
      thread.push({
        role: 'assistant',
        text: replyText,
        reaction: data.reaction || '',
        next: Array.isArray(data.next) ? data.next.slice(0, 3) : []
      });

      if (data.xp) awardXp(data.xp);
      saveState();

      if (mode === 'speaking' && isOpen) {
        const spokenDe = parseSpeakingReply(replyText).de;
        setTimeout(() => {
          if (isOpen && state.mode === 'speaking') speakText(spokenDe, 'de-DE', 0.94);
        }, 120);
      }
    } catch (_) {
      lastError = 'Network issue while contacting Clara AI. Please try again.';
    } finally {
      isSending = false;
      if (avatarState === 'think') avatarState = 'idle';
      heardText = '';
      renderPanel();
    }
  }

  function handleImageFile(file) {
    if (!file || !file.type.startsWith('image/')) return;
    if (file.size > 4 * 1024 * 1024) {
      lastError = 'Please choose an image smaller than 4 MB.';
      renderPanel();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const comma = dataUrl.indexOf(',');
      if (comma === -1) return;
      pendingImage = {
        dataUrl,
        base64: dataUrl.slice(comma + 1),
        mime: file.type || 'image/png',
        name: file.name || 'image.png'
      };
      lastError = '';
      renderPanel();
    };
    reader.readAsDataURL(file);
  }

  /* ── Delegated Event Handling ── */
  fab.addEventListener('click', () => {
    if (isOpen) closePanel();
    else openPanel();
  });

  backdrop.addEventListener('click', closePanel);

  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;

    const action = btn.getAttribute('data-action');
    if (action === 'close') { closePanel(); return; }
    if (action === 'clear') {
      stopSpeaking();
      stopListening();
      state.threads[state.mode] = [];
      lastError = '';
      heardText = '';
      pendingImage = null;
      saveState();
      renderPanel();
      return;
    }
    if (action === 'signin') {
      if (window.AuthManager && typeof window.AuthManager.openModal === 'function') {
        closePanel();
        window.AuthManager.openModal();
      }
      return;
    }
    if (action === 'send') { sendMessage(); return; }
    if (action === 'mic') { toggleListening(); return; }
    if (action === 'replay') { speakText(currentSpokenDe(), 'de-DE', 0.94); return; }
    if (action === 'replay-slow') { speakText(currentSpokenDe(), 'de-DE', 0.75); return; }
    if (action === 'attach') {
      const fileInp = document.getElementById('clara-file-input');
      if (fileInp) fileInp.click();
      return;
    }
    if (action === 'remove-image') {
      pendingImage = null;
      renderPanel();
      return;
    }

    const modeAttr = btn.getAttribute('data-mode');
    if (modeAttr && VALID_MODES.includes(modeAttr) && modeAttr !== state.mode) {
      stopSpeaking();
      stopListening();
      state.mode = modeAttr;
      lastError = '';
      heardText = '';
      saveState();
      renderPanel();
      return;
    }

    const levelAttr = btn.getAttribute('data-level');
    if (levelAttr && CEFR_LEVELS.includes(levelAttr)) {
      state.level = levelAttr;
      saveState();
      renderPanel();
      return;
    }

    const styleAttr = btn.getAttribute('data-style');
    if (styleAttr && DMAT_STYLES.some(x => x.id === styleAttr)) {
      state.style = styleAttr;
      saveState();
      renderPanel();
      return;
    }

    const sendAttr = btn.getAttribute('data-send');
    if (sendAttr) {
      sendMessage(sendAttr);
      return;
    }

    const speakIdx = btn.getAttribute('data-speak-idx');
    if (speakIdx != null) {
      const msg = (state.threads[state.mode] || [])[Number(speakIdx)];
      if (msg && msg.text) {
        const snippet = extractGermanForSpeech(msg.text);
        speakText(snippet, state.mode === 'dmat' ? 'en-US' : 'de-DE', 0.94);
      }
    }
  });

  panel.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'clara-scenario-select') {
      stopSpeaking();
      stopListening();
      state.scenario = t.value;
      state.threads.speaking = [];
      heardText = '';
      lastError = '';
      saveState();
      renderPanel();
    } else if (t.id === 'clara-speak-level') {
      state.level = t.value;
      saveState();
      renderPanel();
    } else if (t.id === 'clara-file-input' && t.files && t.files[0]) {
      handleImageFile(t.files[0]);
      t.value = '';
    }
  });

  panel.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'lp-ai-input') {
      autoResize(e.target);
    }
  });

  panel.addEventListener('keydown', (e) => {
    if (e.target && e.target.id === 'lp-ai-input' && e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  panel.addEventListener('paste', (e) => {
    if (state.mode !== 'dmat' || !e.clipboardData) return;
    const items = e.clipboardData.items || [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type && items[i].type.startsWith('image/')) {
        handleImageFile(items[i].getAsFile());
        break;
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) closePanel();
  });

  window.addEventListener('resize', () => {
    if (isOpen) {
      backdrop.classList.toggle('is-open', window.innerWidth <= 640);
    }
  });

  /* ── Keep Exam Lock State Live ── */
  const obs = new MutationObserver(() => {
    const prevLocked = fab.classList.contains('exam-locked');
    const lock = syncFabExamState();
    if (isOpen && lock.locked !== prevLocked) {
      stopSpeaking();
      stopListening();
      renderPanel();
    }
  });
  obs.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class', 'style', 'data-revealed'] });

  // Initial sync
  syncFabExamState();

  // Lightweight public hook
  window.ClaraAI = {
    open: openPanel,
    close: closePanel,
    setMode: (m) => {
      if (VALID_MODES.includes(m)) {
        state.mode = m;
        saveState();
        if (isOpen) renderPanel();
      }
    }
  };
})();
