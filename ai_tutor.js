// ai_tutor.js – Floating AI Chatbot (dMAT Doubts + German Tutor + AI Speaking & Pronunciation Coach)

(function () {
  'use strict';

  const DRILL_PHRASES = [
    'Guten Morgen, wie geht es Ihnen?',
    'Ich lerne Deutsch für mein Studium in Deutschland.',
    'Könnten Sie das bitte etwas langsamer wiederholen?',
    'Wo befindet sich der nächste Bahnhof?',
    'Ich hätte gern eine Tasse Kaffee, bitte.'
  ];

  function detectDefaultMode() {
    const p = window.location.pathname.toLowerCase();
    if (p.includes('learn') || p.includes('practice') || p.includes('assessment') || p.includes('a1')) {
      return 'german';
    }
    return 'dmat';
  }

  const state = {
    open: false,
    mode: detectDefaultMode(),
    histories: { dmat: [], german: [], speaking: [] },
    sending: false,
    slowSpeech: false,
    drillMode: false,
    drillIndex: 0,
    teacher: (function () {
      try { return localStorage.getItem('lp_ai_teacher') === 'male' ? 'male' : 'female'; } catch (e) { return 'female'; }
    })(),
    recording: false,
    cancelRecording: false,
    speakingNow: false,
    voiceStatus: 'idle', // idle | listening | thinking | speaking
    lastYou: '',
    lastDe: 'Hallo! Ich bin dein Deutsch-Sprachcoach. Tippe auf das Mikrofon und sprich Deutsch!',
    lastEn: 'Hello! I am your German speaking coach. Tap the microphone and speak in German!',
    lastTip: '',
    recognition: null,
    mediaRecorder: null,
    audioChunks: [],
    audioStream: null,
    avatar3d: null,
    activeAudio: null,
    player: null,
    audioCtx: null,
    analyser: null,
    analyserSrcConnected: false,
    lipSyncRaf: null,
    ttsReqId: 0,
    imageBase64: '',
    imageMime: '',
    imageName: ''
  };

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function parseSpeakingReply(raw) {
    const text = String(raw || '').trim();
    const deMatch = text.match(/DE:\s*([\s\S]*?)(?=\n\s*(?:EN:|Tip:)|$)/i);
    const enMatch = text.match(/EN:\s*([\s\S]*?)(?=\n\s*Tip:|$)/i);
    const tipMatch = text.match(/(?:Tip:|\[Tip:)\s*([\s\S]*?)(?:\]|$)/i);
    const de = deMatch ? deMatch[1].trim() : text.replace(/\[Tip:[\s\S]*?\]/gi, '').trim();
    const en = enMatch ? enMatch[1].trim() : '';
    const tip = tipMatch ? tipMatch[1].trim() : '';
    return { de, en, tip };
  }

  function getTeacherMeta() {
    if (state.teacher === 'male') {
      return { name: 'Lukas', img: '/assets/teacher_male.jpg' };
    }
    return { name: 'Anna', img: '/assets/teacher_female.jpg' };
  }

  const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

  function ensureAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!state.audioCtx) state.audioCtx = new Ctx();
    if (state.audioCtx.state === 'suspended') {
      state.audioCtx.resume().catch(() => {});
    }
    return state.audioCtx;
  }

  function unlockAudioPlayback() {
    ensureAudioCtx();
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

  function loadAvatarScript() {
    if (window.LPAvatar3D) return Promise.resolve(window.LPAvatar3D);
    return new Promise((resolve) => {
      const existing = document.querySelector('script[src="/ai_avatar_3d.js"], script[src="ai_avatar_3d.js"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(window.LPAvatar3D || null));
        return;
      }
      const s = document.createElement('script');
      s.src = '/ai_avatar_3d.js';
      s.async = true;
      s.onload = () => resolve(window.LPAvatar3D || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
  }

  async function mountAvatar3D() {
    if (!state.open || state.mode !== 'speaking') return;
    const wrap = document.getElementById('lp-ai-teacher-canvas-wrap');
    if (!wrap) return;
    if (state.avatar3d) {
      state.avatar3d.handleResize();
      state.avatar3d.triggerWave();
      return;
    }
    const mod = await loadAvatarScript();
    if (!mod || state.avatar3d || state.mode !== 'speaking') return;
    state.avatar3d = mod.mount(wrap, state.teacher);
    if (state.avatar3d) {
      state.avatar3d.setStatus(state.voiceStatus);
    }
  }

  function updateTeacherUI() {
    const meta = getTeacherMeta();
    const imgEl = document.getElementById('lp-ai-teacher-img');
    if (imgEl && imgEl.getAttribute('src') !== meta.img) {
      imgEl.setAttribute('src', meta.img);
      imgEl.setAttribute('alt', meta.name);
    }
    if (state.avatar3d) {
      state.avatar3d.setGender(state.teacher);
    }
    document.querySelectorAll('.lp-ai-teacher-opt').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-teacher') === state.teacher);
    });
  }

  function pickGermanVoice() {
    const voices = window.speechSynthesis.getVoices() || [];
    const deVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('de'));
    if (!deVoices.length) return null;
    const femaleHints = /anna|hedda|katja|amala|amelie|helena|marlene|vicki|petra|female|frau|claudia|julia|sarah|eva/i;
    const maleHints = /stefan|markus|martin|conrad|killian|daniel|hans|yannick|male|herr|klaus|jonas|lukas|florian/i;
    if (state.teacher === 'male') {
      return deVoices.find(v => maleHints.test(v.name)) || deVoices[0];
    }
    return deVoices.find(v => femaleHints.test(v.name)) || deVoices[0];
  }

  function setVoiceStatus(status) {
    state.voiceStatus = status;
    if (state.avatar3d) state.avatar3d.setStatus(status);
    const aura = document.getElementById('lp-ai-teacher-aura');
    const frame = document.getElementById('lp-ai-teacher-frame');
    const orb = document.getElementById('lp-ai-orb-btn');
    const lbl = document.getElementById('lp-ai-voice-status');
    const icon = document.getElementById('lp-ai-orb-icon');
    const meta = getTeacherMeta();
    if (aura) {
      aura.classList.toggle('listening', status === 'listening');
      aura.classList.toggle('speaking', status === 'speaking');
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
        ? 'Listening... Tap to stop'
        : status === 'thinking'
          ? `${meta.name} is thinking...`
          : status === 'speaking'
            ? `${meta.name} is speaking... Tap to interrupt`
            : `Tap mic to speak with ${meta.name}`;
    }
    if (icon) {
      if (status === 'listening') {
        icon.innerHTML = `<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>`;
      } else if (status === 'speaking') {
        icon.innerHTML = `<line x1="6" y1="9" x2="6" y2="15" stroke-width="2.5"/><line x1="10" y1="5" x2="10" y2="19" stroke-width="2.5"/><line x1="14" y1="7" x2="14" y2="17" stroke-width="2.5"/><line x1="18" y1="10" x2="18" y2="14" stroke-width="2.5"/>`;
      } else {
        icon.innerHTML = `<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/>`;
      }
    }
  }

  function renderVoiceCaptions() {
    const deEl = document.getElementById('lp-ai-cap-de');
    const enEl = document.getElementById('lp-ai-cap-en');
    const tipEl = document.getElementById('lp-ai-cap-tip');
    const youEl = document.getElementById('lp-ai-cap-you');
    if (deEl) deEl.textContent = state.lastDe || '';
    if (enEl) {
      enEl.textContent = state.lastEn || '';
      enEl.style.display = state.lastEn ? 'block' : 'none';
    }
    if (tipEl) {
      tipEl.textContent = state.lastTip ? `Tip: ${state.lastTip}` : '';
      tipEl.style.display = state.lastTip ? 'block' : 'none';
    }
    if (youEl) {
      youEl.textContent = state.lastYou ? `You: "${state.lastYou}"` : '';
      youEl.style.display = state.lastYou ? 'block' : 'none';
    }
  }

  function stopSpeaking() {
    state.ttsReqId++;
    state.speakingNow = false;
    if (state.lipSyncRaf) {
      cancelAnimationFrame(state.lipSyncRaf);
      state.lipSyncRaf = null;
    }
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
    if (state.avatar3d) state.avatar3d.setMouthOpen(0);
  }

  function startFallbackLipSync() {
    if (state.lipSyncRaf) cancelAnimationFrame(state.lipSyncRaf);
    const loop = () => {
      if (!state.speakingNow) {
        if (state.avatar3d) state.avatar3d.setMouthOpen(0);
        return;
      }
      const t = performance.now() / 1000;
      const env = Math.max(0.08, Math.abs(Math.sin(t * 11.5)) * 0.65 + Math.abs(Math.sin(t * 5.2)) * 0.35);
      if (state.avatar3d) state.avatar3d.setMouthOpen(env);
      state.lipSyncRaf = requestAnimationFrame(loop);
    };
    state.lipSyncRaf = requestAnimationFrame(loop);
  }

  const ttsCache = new Map();

  function speakWithBrowserTTS(spoken, onVoiceState, reqId) {
    if (reqId !== state.ttsReqId) return;
    if (!('speechSynthesis' in window) || !spoken) {
      if (onVoiceState && !state.recording && !state.sending) setVoiceStatus('idle');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(spoken);
    utter.lang = 'de-DE';
    utter.rate = state.slowSpeech ? 0.75 : 1.0;
    const deVoice = pickGermanVoice();
    if (deVoice) utter.voice = deVoice;
    const hasMaleVoice = Boolean(deVoice && /stefan|markus|martin|conrad|killian|daniel|hans|yannick|male|herr|klaus|jonas|lukas|florian/i.test(deVoice.name));
    utter.pitch = state.teacher === 'male' ? (hasMaleVoice ? 0.92 : 0.65) : 1.08;
    utter.onstart = () => {
      if (reqId !== state.ttsReqId) return;
      state.speakingNow = true;
      if (onVoiceState) setVoiceStatus('speaking');
      startFallbackLipSync();
    };
    utter.onend = () => {
      if (reqId !== state.ttsReqId) return;
      state.speakingNow = false;
      if (state.avatar3d) state.avatar3d.setMouthOpen(0);
      if (onVoiceState && !state.recording && !state.sending) setVoiceStatus('idle');
    };
    utter.onerror = () => {
      if (reqId !== state.ttsReqId) return;
      state.speakingNow = false;
      if (state.avatar3d) state.avatar3d.setMouthOpen(0);
      if (onVoiceState && !state.recording && !state.sending) setVoiceStatus('idle');
    };
    window.speechSynthesis.speak(utter);
  }

  async function speakGerman(text, onVoiceState) {
    if (!text) return;
    stopSpeaking();
    const reqId = state.ttsReqId;

    // Strip markdown and [Tip: ...] from spoken German
    const spoken = String(text)
      .replace(/\[Tip:[\s\S]*?\]/gi, '')
      .replace(/[#*_`>~]+/g, '')
      .trim();
    if (!spoken) return;

    if (onVoiceState) setVoiceStatus('speaking');

    try {
      const cacheKey = `${state.teacher}:${state.slowSpeech ? '1' : '0'}:${spoken}`;
      let blob = ttsCache.get(cacheKey);
      if (!blob) {
        const resp = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: spoken,
            gender: state.teacher,
            slow: state.slowSpeech
          })
        });

        if (reqId !== state.ttsReqId) return;
        if (!resp.ok) throw new Error('TTS HTTP ' + resp.status);

        blob = await resp.blob();
        if (reqId !== state.ttsReqId) return;
        if (!blob || blob.size < 200) throw new Error('Empty TTS audio');
        if (ttsCache.size >= 40) {
          const firstKey = ttsCache.keys().next().value;
          ttsCache.delete(firstKey);
        }
        ttsCache.set(cacheKey, blob);
      }

      const blobUrl = URL.createObjectURL(blob);
      if (!state.player) {
        state.player = new Audio();
        state.player.preload = 'auto';
      }
      const audio = state.player;
      if (audio._blobUrl) {
        try { URL.revokeObjectURL(audio._blobUrl); } catch (e) {}
      }
      audio._blobUrl = blobUrl;
      audio.volume = 1;
      audio.src = blobUrl;
      state.activeAudio = audio;

      // Connect Web Audio AnalyserNode once per reusable Audio element
      let dataArray = null;
      try {
        const ctx = ensureAudioCtx();
        if (ctx) {
          if (!state.analyserSrcConnected) {
            const src = ctx.createMediaElementSource(audio);
            state.analyser = ctx.createAnalyser();
            state.analyser.fftSize = 256;
            src.connect(state.analyser);
            state.analyser.connect(ctx.destination);
            state.analyserSrcConnected = true;
          }
          if (state.analyser) {
            dataArray = new Uint8Array(state.analyser.frequencyBinCount);
          }
        }
      } catch (e) {
        state.analyser = null;
      }

      const cleanup = () => {
        if (reqId !== state.ttsReqId) return;
        state.speakingNow = false;
        if (state.lipSyncRaf) {
          cancelAnimationFrame(state.lipSyncRaf);
          state.lipSyncRaf = null;
        }
        if (state.avatar3d) state.avatar3d.setMouthOpen(0);
        try { URL.revokeObjectURL(blobUrl); } catch (e) {}
        audio._blobUrl = '';
        if (state.activeAudio === audio) state.activeAudio = null;
        if (onVoiceState && !state.recording && !state.sending) setVoiceStatus('idle');
      };

      audio.onplay = () => {
        if (reqId !== state.ttsReqId) return;
        state.speakingNow = true;
        if (onVoiceState) setVoiceStatus('speaking');

        if (state.analyser && dataArray) {
          const tick = () => {
            if (!state.speakingNow || reqId !== state.ttsReqId) return;
            state.analyser.getByteTimeDomainData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArray.length);
            const mouth = Math.min(1, Math.max(0, (rms - 0.012) * 5.8));
            if (state.avatar3d) state.avatar3d.setMouthOpen(mouth);
            state.lipSyncRaf = requestAnimationFrame(tick);
          };
          state.lipSyncRaf = requestAnimationFrame(tick);
        } else {
          startFallbackLipSync();
        }
      };

      audio.onended = cleanup;
      audio.onerror = () => {
        cleanup();
        speakWithBrowserTTS(spoken, onVoiceState, reqId);
      };

      await audio.play();
    } catch (err) {
      if (reqId !== state.ttsReqId) return;
      speakWithBrowserTTS(spoken, onVoiceState, reqId);
    }
  }

  function getWelcomeText(mode) {
    if (mode === 'dmat') {
      return 'Hi! Ask any dMAT doubt (Figure Sequences, Mathematic Equations, or 5×5 Latin Squares) or attach a question screenshot for step-by-step help.';
    }
    if (mode === 'german') {
      return 'Hallo! Ask any German grammar, vocabulary, or pronunciation doubt (e.g., der/die/das, Akkusativ vs Dativ, or how to pronounce "ch" / "ü").';
    }
    return 'Hallo! Ich bin dein Deutsch-Sprachcoach. Tap the Mic button and speak in German — I will reply in German and give gentle tips!';
  }

  function buildWidget() {
    if (document.getElementById('lp-ai-panel')) return;

    const pageRoot = document.getElementById('lp-ai-page-root');
    const isFullPage = Boolean(pageRoot);
    if (isFullPage) {
      const qp = new URLSearchParams(window.location.search).get('mode');
      state.mode = (qp === 'dmat' || qp === 'german' || qp === 'speaking') ? qp : 'speaking';
      state.open = true;
    }

    const fab = isFullPage ? null : document.createElement('button');
    if (fab) {
      fab.id = 'lp-ai-fab';
      fab.type = 'button';
      fab.className = 'lp-ai-fab';
      fab.setAttribute('aria-label', 'Open AI Tutor');
      fab.innerHTML = `
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        <span>AI Tutor</span>
      `;
    }

    const panel = document.createElement('div');
    panel.id = 'lp-ai-panel';
    panel.className = isFullPage ? 'lp-ai-panel lp-ai-page-mode open' : 'lp-ai-panel';
    panel.innerHTML = `
      <div class="lp-ai-header">
        <div class="lp-ai-brand">
          <div class="lp-ai-brand-icon">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
          </div>
          <div>
            <div class="lp-ai-title">Learning Portal AI</div>
            <div class="lp-ai-sub">dMAT Doubts · German &amp; AI Speaking</div>
          </div>
        </div>
        <div class="lp-ai-header-actions">
          ${isFullPage ? '' : '<a class="lp-ai-fullpage-link" href="/ai">Full Page</a>'}
          <button type="button" class="lp-ai-icon-btn" id="lp-ai-clear" title="Clear chat" aria-label="Clear chat">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
          </button>
          ${isFullPage ? '' : `<button type="button" class="lp-ai-icon-btn" id="lp-ai-close" title="Close" aria-label="Close">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>`}
        </div>
      </div>

      <div class="lp-ai-tabs">
        <button type="button" class="lp-ai-tab" data-mode="dmat">dMAT Doubts</button>
        <button type="button" class="lp-ai-tab" data-mode="german">German</button>
        <button type="button" class="lp-ai-tab" data-mode="speaking">AI Speaking</button>
      </div>

      <div class="lp-ai-speaking-bar" id="lp-ai-speaking-bar">
        <div class="lp-ai-speak-top">
          <div style="display:flex; gap:6px;">
            <button type="button" class="lp-ai-pill-btn active" id="lp-ai-mode-chat">Conversation</button>
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-mode-drill">Pronunciation</button>
          </div>
          <button type="button" class="lp-ai-pill-btn" id="lp-ai-speed-btn">Speed: 1.0x</button>
        </div>
        <div class="lp-ai-drill-box" id="lp-ai-drill-box" style="display:none;">
          <div class="lp-ai-drill-target" id="lp-ai-drill-target"></div>
          <div style="display:flex; gap:6px; margin-bottom:6px;">
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-drill-listen">Listen</button>
            <button type="button" class="lp-ai-pill-btn" id="lp-ai-drill-next">Next Phrase →</button>
          </div>
          <div class="lp-ai-drill-result" id="lp-ai-drill-result">Tap Mic and read the German sentence above.</div>
        </div>
      </div>

      <div class="lp-ai-voice-stage" id="lp-ai-voice-stage">
        <div class="lp-ai-teacher-switch" role="group" aria-label="Choose 3D teacher">
          <button type="button" class="lp-ai-teacher-opt" data-teacher="female">Anna (Girl)</button>
          <button type="button" class="lp-ai-teacher-opt" data-teacher="male">Lukas (Boy)</button>
        </div>

        <div class="lp-ai-teacher-stage">
          <div class="lp-ai-teacher-aura" id="lp-ai-teacher-aura">
            <div class="lp-ai-teacher-frame" id="lp-ai-teacher-frame">
              <div class="lp-ai-teacher-canvas-wrap" id="lp-ai-teacher-canvas-wrap">
                <img class="lp-ai-teacher-img" id="lp-ai-teacher-img" src="/assets/teacher_female.jpg" alt="Anna" />
              </div>
              <div class="lp-ai-voice-bars" aria-hidden="true">
                <span></span><span></span><span></span><span></span><span></span>
              </div>
            </div>
          </div>
          <div class="lp-ai-voice-status" id="lp-ai-voice-status">Tap mic to speak with Anna</div>
        </div>

        <div class="lp-ai-voice-captions">
          <div class="lp-ai-cap-de" id="lp-ai-cap-de"></div>
          <div class="lp-ai-cap-en" id="lp-ai-cap-en"></div>
          <div class="lp-ai-cap-tip" id="lp-ai-cap-tip" style="display:none;"></div>
          <div class="lp-ai-cap-you" id="lp-ai-cap-you" style="display:none;"></div>
        </div>

        <div class="lp-ai-voice-controls">
          <button type="button" class="lp-ai-pill-btn" id="lp-ai-voice-replay">Replay</button>
          <button type="button" class="lp-ai-orb-btn" id="lp-ai-orb-btn" aria-label="Tap to speak in German">
            <svg id="lp-ai-orb-icon" width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
          </button>
          <button type="button" class="lp-ai-pill-btn" id="lp-ai-voice-stop">Stop</button>
        </div>
      </div>

      <div class="lp-ai-messages" id="lp-ai-messages"></div>

      <div class="lp-ai-img-preview" id="lp-ai-img-preview">
        <span id="lp-ai-img-name">Image attached</span>
        <button type="button" class="lp-ai-pill-btn" id="lp-ai-img-remove">Remove</button>
      </div>

      <div class="lp-ai-input-row">
        <input type="file" id="lp-ai-file" accept="image/*" style="display:none;" />
        <button type="button" class="lp-ai-icon-btn" id="lp-ai-attach" title="Attach screenshot" aria-label="Attach screenshot">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
        </button>
        <input type="text" class="lp-ai-input" id="lp-ai-input" placeholder="Ask a doubt..." />
        <button type="button" class="lp-ai-send-btn" id="lp-ai-send">Send</button>
      </div>
    `;

    if (isFullPage) {
      pageRoot.appendChild(panel);
    } else {
      document.body.appendChild(fab);
      document.body.appendChild(panel);

      fab.addEventListener('click', () => {
        state.open = !state.open;
        panel.classList.toggle('open', state.open);
        if (state.open) {
          renderAll();
          if (state.mode === 'speaking') {
            requestAnimationFrame(() => mountAvatar3D());
          }
          const inp = document.getElementById('lp-ai-input');
          if (inp) setTimeout(() => inp.focus(), 80);
        }
      });

      const closeBtn = document.getElementById('lp-ai-close');
      if (closeBtn) {
        closeBtn.addEventListener('click', () => {
          state.open = false;
          panel.classList.remove('open');
          stopSpeaking();
        });
      }
    }

    document.getElementById('lp-ai-clear').addEventListener('click', () => {
      state.histories[state.mode] = [];
      renderMessages();
    });

    panel.querySelectorAll('.lp-ai-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        state.mode = tab.getAttribute('data-mode');
        renderAll();
        if (state.mode === 'speaking') {
          requestAnimationFrame(() => mountAvatar3D());
        }
      });
    });

    panel.querySelectorAll('.lp-ai-teacher-opt').forEach(btn => {
      btn.addEventListener('click', () => {
        stopSpeaking();
        state.teacher = btn.getAttribute('data-teacher') === 'male' ? 'male' : 'female';
        try { localStorage.setItem('lp_ai_teacher', state.teacher); } catch (e) {}
        updateTeacherUI();
    setVoiceStatus('idle');
        setVoiceStatus('idle');
      });
    });
    updateTeacherUI();
    setVoiceStatus('idle');
    if ('speechSynthesis' in window && typeof window.speechSynthesis.onvoiceschanged !== 'undefined') {
      window.speechSynthesis.onvoiceschanged = () => pickGermanVoice();
    }

    const btnChat = document.getElementById('lp-ai-mode-chat');
    const btnDrill = document.getElementById('lp-ai-mode-drill');
    btnChat.addEventListener('click', () => {
      state.drillMode = false;
      renderSpeakingBar();
    });
    btnDrill.addEventListener('click', () => {
      state.drillMode = true;
      renderSpeakingBar();
    });

    document.getElementById('lp-ai-speed-btn').addEventListener('click', (e) => {
      state.slowSpeech = !state.slowSpeech;
      e.currentTarget.textContent = state.slowSpeech ? 'Speed: 0.75x' : 'Speed: 1.0x';
    });

    document.getElementById('lp-ai-drill-listen').addEventListener('click', () => {
      unlockAudioPlayback();
      speakGerman(DRILL_PHRASES[state.drillIndex]);
    });

    document.getElementById('lp-ai-drill-next').addEventListener('click', () => {
      state.drillIndex = (state.drillIndex + 1) % DRILL_PHRASES.length;
      const resEl = document.getElementById('lp-ai-drill-result');
      if (resEl) resEl.textContent = 'Tap Mic and read the German sentence above.';
      renderSpeakingBar();
    });

    const fileInput = document.getElementById('lp-ai-file');
    document.getElementById('lp-ai-attach').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        state.imageBase64 = String(reader.result || '');
        state.imageMime = f.type || 'image/png';
        state.imageName = f.name || 'image.png';
        renderImagePreview();
      };
      reader.readAsDataURL(f);
      fileInput.value = '';
    });

    document.getElementById('lp-ai-img-remove').addEventListener('click', () => {
      state.imageBase64 = '';
      state.imageMime = '';
      state.imageName = '';
      renderImagePreview();
    });

    document.getElementById('lp-ai-send').addEventListener('click', () => sendMessage());
    document.getElementById('lp-ai-input').addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    });

    document.getElementById('lp-ai-orb-btn').addEventListener('click', () => {
      unlockAudioPlayback();
      stopSpeaking();
      toggleMic();
    });
    document.getElementById('lp-ai-voice-replay').addEventListener('click', () => {
      unlockAudioPlayback();
      if (state.lastDe) speakGerman(state.lastDe, true);
    });
    document.getElementById('lp-ai-voice-stop').addEventListener('click', () => {
      stopSpeaking();
      state.cancelRecording = true;
      if (state.recording && state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
        state.mediaRecorder.stop();
      } else if (state.recording && state.recognition) {
        state.recognition.stop();
      }
      setVoiceStatus('idle');
    });
    renderAll();
    if (isFullPage && state.mode === 'speaking') {
      requestAnimationFrame(() => mountAvatar3D());
    }
  }

  function evaluatePronunciation(spoken) {
    const target = DRILL_PHRASES[state.drillIndex];
    const clean = (s) => s.toLowerCase().replace(/[.,!?¿¡"']/g, '').trim().split(/\s+/).filter(Boolean);
    const targetWords = target.split(/\s+/);
    const spokenSet = new Set(clean(spoken));
    let matched = 0;
    const htmlWords = targetWords.map(w => {
      const norm = w.toLowerCase().replace(/[.,!?]/g, '');
      if (spokenSet.has(norm)) {
        matched++;
        return `<span class="lp-ai-word-ok">${escapeHtml(w)}</span>`;
      }
      return `<span class="lp-ai-word-miss">${escapeHtml(w)}</span>`;
    });
    const pct = Math.round((matched / Math.max(1, targetWords.length)) * 100);
    const resEl = document.getElementById('lp-ai-drill-result');
    if (resEl) {
      resEl.innerHTML = `<div>Heard: "${escapeHtml(spoken)}" (${pct}% match)</div><div style="margin-top:4px;">${htmlWords.join(' ')}</div>`;
    }
    setVoiceStatus('idle');
  }

  function handleTranscriptResult(transcript) {
    if (!transcript) return;
    if (state.mode === 'speaking' && state.drillMode) {
      evaluatePronunciation(transcript);
    } else if (state.mode === 'speaking') {
      state.lastYou = transcript;
      renderVoiceCaptions();
      sendMessage(transcript);
    } else {
      const inp = document.getElementById('lp-ai-input');
      if (inp) inp.value = transcript;
      sendMessage();
    }
  }

  function startBrowserSpeechFallback(micBtn) {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert('Voice input requires Chrome, Edge, or Safari.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = state.mode === 'speaking' ? 'de-DE' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    state.recognition = rec;
    state.recording = true;
    if (micBtn) micBtn.classList.add('recording');

    rec.onresult = (ev) => {
      const transcript = (ev.results && ev.results[0] && ev.results[0][0] && ev.results[0][0].transcript) || '';
      handleTranscriptResult(transcript);
    };
    rec.onerror = () => {
      state.recording = false;
      if (micBtn) micBtn.classList.remove('recording');
    };
    rec.onend = () => {
      state.recording = false;
      if (micBtn) micBtn.classList.remove('recording');
    };
    rec.start();
  }

  async function toggleMic() {
    const micBtn = document.getElementById('lp-ai-mic');
    if (state.recording) {
      if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
        state.mediaRecorder.stop();
        return;
      }
      if (state.recognition) {
        state.recognition.stop();
        return;
      }
    }

    // Prefer Groq Whisper STT (via MediaRecorder -> /api/transcribe) for accurate German & cross-browser voice
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        state.audioStream = stream;
        state.audioChunks = [];
        const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
        const chosenMime = preferredTypes.find(t => {
          try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; }
        }) || '';
        const recorder = chosenMime ? new MediaRecorder(stream, { mimeType: chosenMime }) : new MediaRecorder(stream);
        state.mediaRecorder = recorder;
        state.cancelRecording = false;
        state.recording = true;
        if (micBtn) {
          micBtn.classList.add('recording');
          micBtn.title = 'Tap to stop recording';
        }
        if (state.mode === 'speaking') setVoiceStatus('listening');

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) state.audioChunks.push(ev.data);
        };

        recorder.onstop = async () => {
          state.recording = false;
          if (micBtn) {
            micBtn.classList.remove('recording');
            micBtn.title = 'Speak (de-DE / en)';
          }
          if (state.audioStream) {
            state.audioStream.getTracks().forEach(t => t.stop());
            state.audioStream = null;
          }
          const wasCancelled = state.cancelRecording;
          state.cancelRecording = false;
          const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
          const blob = new Blob(state.audioChunks, { type: mimeType });
          state.audioChunks = [];
          if (wasCancelled) {
            if (state.mode === 'speaking') setVoiceStatus('idle');
            return;
          }
          if (blob.size < 400) {
            if (state.mode === 'speaking') {
              const lbl = document.getElementById('lp-ai-voice-status');
              setVoiceStatus('idle');
              if (lbl) lbl.textContent = 'Too short — tap mic and speak again';
            }
            return;
          }

          if (state.mode === 'speaking') setVoiceStatus('thinking');
          const inp = document.getElementById('lp-ai-input');
          const oldPlaceholder = inp ? inp.placeholder : '';
          if (inp) inp.placeholder = 'Transcribing voice...';

          try {
            const b64 = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            });
            const lang = state.mode === 'speaking' ? 'de' : 'en';
            const r = await fetch('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: b64, audioMime: mimeType, language: lang })
            });
            const data = await r.json().catch(() => ({}));
            if (r.ok && data.text) {
              handleTranscriptResult(data.text);
            } else {
              const errText = data.error || 'Could not hear clearly — tap mic and try again.';
              if (state.mode === 'speaking') {
                setVoiceStatus('idle');
                const lbl = document.getElementById('lp-ai-voice-status');
                if (lbl) lbl.textContent = errText;
                const resEl = document.getElementById('lp-ai-drill-result');
                if (state.drillMode && resEl) resEl.textContent = errText;
              }
            }
          } catch (err) {
            if (state.mode === 'speaking') {
              setVoiceStatus('idle');
              const lbl = document.getElementById('lp-ai-voice-status');
              if (lbl) lbl.textContent = 'Network error — tap mic to retry';
            }
          } finally {
            if (inp) inp.placeholder = oldPlaceholder;
          }
        };

        recorder.start(250);
        return;
      } catch (permErr) {
        // Fall through to browser SpeechRecognition if MediaRecorder fails
        if (permErr && permErr.name === 'NotAllowedError') {
          alert('Please allow microphone access to use voice input.');
          return;
        }
      }
    }

    startBrowserSpeechFallback(micBtn);
  }

  function renderSpeakingBar() {
    const panel = document.getElementById('lp-ai-panel');
    const bar = document.getElementById('lp-ai-speaking-bar');
    const stage = document.getElementById('lp-ai-voice-stage');
    const drillBox = document.getElementById('lp-ai-drill-box');
    const btnChat = document.getElementById('lp-ai-mode-chat');
    const btnDrill = document.getElementById('lp-ai-mode-drill');
    const targetEl = document.getElementById('lp-ai-drill-target');
    if (!bar) return;

    const isSpeakingTab = state.mode === 'speaking';
    if (panel) panel.classList.toggle('speaking-mode', isSpeakingTab);
    bar.classList.toggle('show', isSpeakingTab);
    if (stage) stage.classList.toggle('show', isSpeakingTab);
    const captions = stage ? stage.querySelector('.lp-ai-voice-captions') : null;
    if (captions) captions.style.display = state.drillMode ? 'none' : 'flex';
    const replayBtn = document.getElementById('lp-ai-voice-replay');
    if (replayBtn) replayBtn.style.display = state.drillMode ? 'none' : 'inline-flex';
    if (btnChat) btnChat.classList.toggle('active', !state.drillMode);
    if (btnDrill) btnDrill.classList.toggle('active', state.drillMode);
    if (drillBox) drillBox.style.display = state.drillMode ? 'block' : 'none';
    if (targetEl) targetEl.textContent = DRILL_PHRASES[state.drillIndex];
    if (isSpeakingTab) {
      if (!state.drillMode) renderVoiceCaptions();
      setVoiceStatus(state.voiceStatus);
    }
  }

  function renderImagePreview() {
    const prev = document.getElementById('lp-ai-img-preview');
    const nameEl = document.getElementById('lp-ai-img-name');
    if (!prev) return;
    prev.classList.toggle('show', !!state.imageBase64);
    if (nameEl) nameEl.textContent = `Attached: ${state.imageName}`;
  }

  function formatInlineMd(escaped) {
    return escaped
      .replace(/`([^`]+)`/g, '<code class="lp-ai-code">$1</code>')
      .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');
  }

  function formatMarkdown(raw) {
    const lines = escapeHtml(raw).split(/\r?\n/);
    const out = [];
    let listType = null; // 'ul' | 'ol'

    const closeList = () => {
      if (listType) {
        out.push(`</${listType}>`);
        listType = null;
      }
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) {
        closeList();
        continue;
      }
      if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
        closeList();
        out.push('<hr class="lp-ai-hr" />');
        continue;
      }
      const hMatch = line.match(/^#{1,4}\s+(.+)$/);
      if (hMatch) {
        closeList();
        out.push(`<div class="lp-ai-h">${formatInlineMd(hMatch[1])}</div>`);
        continue;
      }
      const ulMatch = line.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (listType !== 'ul') {
          closeList();
          out.push('<ul class="lp-ai-list">');
          listType = 'ul';
        }
        out.push(`<li>${formatInlineMd(ulMatch[1])}</li>`);
        continue;
      }
      const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
      if (olMatch) {
        if (listType !== 'ol') {
          closeList();
          out.push('<ol class="lp-ai-list">');
          listType = 'ol';
        }
        out.push(`<li>${formatInlineMd(olMatch[1])}</li>`);
        continue;
      }
      closeList();
      out.push(`<p class="lp-ai-p">${formatInlineMd(line)}</p>`);
    }
    closeList();
    return out.join('');
  }

  function renderMessages() {
    const box = document.getElementById('lp-ai-messages');
    if (!box) return;
    const list = state.histories[state.mode];
    const items = list.length ? list : [{ role: 'model', text: getWelcomeText(state.mode), isWelcome: true }];

    box.innerHTML = '';
    items.forEach(msg => {
      const div = document.createElement('div');
      div.className = `lp-ai-msg ${msg.role === 'user' ? 'user' : 'model'}`;
      if (msg.role === 'model' && !msg.isWelcome) {
        div.innerHTML = formatMarkdown(msg.text);
      } else {
        div.textContent = msg.text;
      }

      if (msg.role === 'model' && !msg.isWelcome && (state.mode === 'german' || state.mode === 'speaking')) {
        const actions = document.createElement('div');
        actions.className = 'lp-ai-msg-actions';
        const btnSpeak = document.createElement('button');
        btnSpeak.type = 'button';
        btnSpeak.className = 'lp-ai-speak-btn';
        btnSpeak.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg><span>Listen (de-DE)</span>`;
        btnSpeak.addEventListener('click', () => speakGerman(msg.text));
        actions.appendChild(btnSpeak);
        div.appendChild(actions);
      }

      box.appendChild(div);
    });
    box.scrollTop = box.scrollHeight;
  }

  function renderAll() {
    const panel = document.getElementById('lp-ai-panel');
    if (!panel) return;
    panel.querySelectorAll('.lp-ai-tab').forEach(t => {
      t.classList.toggle('active', t.getAttribute('data-mode') === state.mode);
    });
    const inp = document.getElementById('lp-ai-input');
    if (inp) {
      inp.placeholder = state.mode === 'dmat'
        ? 'Ask a dMAT doubt or attach a question...'
        : state.mode === 'german'
          ? 'Ask German grammar, vocab, or pronunciation...'
          : 'Speak with Mic or type in German...';
    }
    renderSpeakingBar();
    renderMessages();
  }

  async function sendMessage(overrideText) {
    if (state.sending) return;
    const inp = document.getElementById('lp-ai-input');
    const sendBtn = document.getElementById('lp-ai-send');
    const text = (overrideText !== undefined ? String(overrideText) : (inp ? inp.value : '')).trim();
    if (!text && !state.imageBase64) return;

    const activeMode = state.mode;
    const userDisplay = text || '[Attached question image]';
    const prevHistory = state.histories[activeMode].slice(-8);

    state.histories[activeMode].push({ role: 'user', text: userDisplay });
    if (inp && overrideText === undefined) inp.value = '';
    const imgB64 = activeMode === 'speaking' ? '' : state.imageBase64;
    const imgMime = activeMode === 'speaking' ? '' : state.imageMime;
    if (activeMode !== 'speaking') {
      state.imageBase64 = '';
      state.imageMime = '';
      state.imageName = '';
      renderImagePreview();
    }

    state.sending = true;
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = '...'; }
    if (activeMode === 'speaking') {
      setVoiceStatus('thinking');
    } else {
      state.histories[activeMode].push({ role: 'model', text: 'Thinking...', isWelcome: true });
      renderMessages();
    }

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activeMode,
          message: text || 'Please solve and explain the question in this image step by step.',
          history: prevHistory,
          imageBase64: imgB64,
          imageMime: imgMime
        })
      });
      const data = await res.json().catch(() => ({}));
      if (activeMode !== 'speaking') state.histories[activeMode].pop();

      if (!res.ok || !data.reply) {
        const errMsg = data.error || 'Could not reach AI Tutor right now. Please try again.';
        state.histories[activeMode].push({ role: 'model', text: errMsg });
        if (activeMode === 'speaking') {
          state.lastDe = errMsg;
          state.lastEn = '';
          state.lastTip = '';
          renderVoiceCaptions();
          setVoiceStatus('idle');
        }
      } else {
        state.histories[activeMode].push({ role: 'model', text: data.reply });
        if (activeMode === 'speaking') {
          const parsed = parseSpeakingReply(data.reply);
          state.lastDe = parsed.de;
          state.lastEn = parsed.en;
          state.lastTip = parsed.tip;
          renderVoiceCaptions();
          speakGerman(parsed.de, true);
        }
      }
    } catch (err) {
      if (activeMode !== 'speaking') state.histories[activeMode].pop();
      const netMsg = 'Network error. Make sure the server is running and try again.';
      state.histories[activeMode].push({ role: 'model', text: netMsg });
      if (activeMode === 'speaking') {
        state.lastDe = netMsg;
        state.lastEn = '';
        state.lastTip = '';
        renderVoiceCaptions();
        setVoiceStatus('idle');
      }
    } finally {
      state.sending = false;
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Send'; }
      if (activeMode !== 'speaking') renderMessages();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildWidget);
  } else {
    buildWidget();
  }
})();
