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
    recording: false,
    recognition: null,
    mediaRecorder: null,
    audioChunks: [],
    audioStream: null,
    imageBase64: '',
    imageMime: '',
    imageName: ''
  };

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function speakGerman(text) {
    if (!('speechSynthesis' in window) || !text) return;
    window.speechSynthesis.cancel();
    // Strip [Tip: ...] and markdown syntax from spoken German
    const spoken = String(text)
      .replace(/\[Tip:[\s\S]*?\]/gi, '')
      .replace(/[#*_`>~]+/g, '')
      .trim();
    if (!spoken) return;
    const utter = new SpeechSynthesisUtterance(spoken);
    utter.lang = 'de-DE';
    utter.rate = state.slowSpeech ? 0.75 : 1.0;
    const voices = window.speechSynthesis.getVoices();
    const deVoice = voices.find(v => v.lang && v.lang.toLowerCase().startsWith('de'));
    if (deVoice) utter.voice = deVoice;
    window.speechSynthesis.speak(utter);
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
    if (document.getElementById('lp-ai-fab')) return;

    const fab = document.createElement('button');
    fab.id = 'lp-ai-fab';
    fab.type = 'button';
    fab.className = 'lp-ai-fab';
    fab.setAttribute('aria-label', 'Open AI Tutor');
    fab.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
      <span>AI Tutor</span>
    `;

    const panel = document.createElement('div');
    panel.id = 'lp-ai-panel';
    panel.className = 'lp-ai-panel';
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
          <button type="button" class="lp-ai-icon-btn" id="lp-ai-clear" title="Clear chat" aria-label="Clear chat">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
          </button>
          <button type="button" class="lp-ai-icon-btn" id="lp-ai-close" title="Close" aria-label="Close">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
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
        <button type="button" class="lp-ai-icon-btn lp-ai-mic-btn" id="lp-ai-mic" title="Speak (de-DE / en)" aria-label="Voice input">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>
        </button>
        <input type="text" class="lp-ai-input" id="lp-ai-input" placeholder="Ask a doubt..." />
        <button type="button" class="lp-ai-send-btn" id="lp-ai-send">Send</button>
      </div>
    `;

    document.body.appendChild(fab);
    document.body.appendChild(panel);

    fab.addEventListener('click', () => {
      state.open = !state.open;
      panel.classList.toggle('open', state.open);
      if (state.open) {
        renderAll();
        const inp = document.getElementById('lp-ai-input');
        if (inp) setTimeout(() => inp.focus(), 80);
      }
    });

    document.getElementById('lp-ai-close').addEventListener('click', () => {
      state.open = false;
      panel.classList.remove('open');
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    });

    document.getElementById('lp-ai-clear').addEventListener('click', () => {
      state.histories[state.mode] = [];
      renderMessages();
    });

    panel.querySelectorAll('.lp-ai-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        state.mode = tab.getAttribute('data-mode');
        renderAll();
      });
    });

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

    document.getElementById('lp-ai-mic').addEventListener('click', toggleMic);
    renderAll();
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
  }

  function handleTranscriptResult(transcript) {
    if (!transcript) return;
    if (state.mode === 'speaking' && state.drillMode) {
      evaluatePronunciation(transcript);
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
    rec.lang = (state.mode === 'speaking' || state.mode === 'german') ? 'de-DE' : 'en-IN';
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
        state.recording = true;
        if (micBtn) {
          micBtn.classList.add('recording');
          micBtn.title = 'Tap to stop recording';
        }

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
          const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
          const blob = new Blob(state.audioChunks, { type: mimeType });
          state.audioChunks = [];
          if (blob.size < 1000) return;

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
            const lang = (state.mode === 'speaking' || state.mode === 'german') ? 'de' : 'en';
            const r = await fetch('/api/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: b64, audioMime: mimeType, language: lang })
            });
            const data = await r.json().catch(() => ({}));
            if (r.ok && data.text) {
              handleTranscriptResult(data.text);
            } else {
              console.warn('Groq transcribe error:', data.error);
              const resEl = document.getElementById('lp-ai-drill-result');
              if (state.mode === 'speaking' && state.drillMode && resEl) {
                resEl.textContent = data.error || 'Could not transcribe audio. Please try again.';
              }
            }
          } catch (err) {
            console.warn('Transcribe request failed:', err);
          } finally {
            if (inp) inp.placeholder = oldPlaceholder;
          }
        };

        recorder.start();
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
    const bar = document.getElementById('lp-ai-speaking-bar');
    const drillBox = document.getElementById('lp-ai-drill-box');
    const btnChat = document.getElementById('lp-ai-mode-chat');
    const btnDrill = document.getElementById('lp-ai-mode-drill');
    const targetEl = document.getElementById('lp-ai-drill-target');
    if (!bar) return;

    bar.classList.toggle('show', state.mode === 'speaking');
    if (btnChat) btnChat.classList.toggle('active', !state.drillMode);
    if (btnDrill) btnDrill.classList.toggle('active', state.drillMode);
    if (drillBox) drillBox.style.display = state.drillMode ? 'block' : 'none';
    if (targetEl) targetEl.textContent = DRILL_PHRASES[state.drillIndex];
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

  async function sendMessage() {
    if (state.sending) return;
    const inp = document.getElementById('lp-ai-input');
    const sendBtn = document.getElementById('lp-ai-send');
    const text = (inp ? inp.value : '').trim();
    if (!text && !state.imageBase64) return;

    const activeMode = state.mode;
    const userDisplay = text || '[Attached question image]';
    const prevHistory = state.histories[activeMode].slice(-8);

    state.histories[activeMode].push({ role: 'user', text: userDisplay });
    if (inp) inp.value = '';
    const imgB64 = state.imageBase64;
    const imgMime = state.imageMime;
    state.imageBase64 = '';
    state.imageMime = '';
    state.imageName = '';
    renderImagePreview();

    state.sending = true;
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = '...'; }
    state.histories[activeMode].push({ role: 'model', text: 'Thinking...', isWelcome: true });
    renderMessages();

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
      state.histories[activeMode].pop();

      if (!res.ok || !data.reply) {
        state.histories[activeMode].push({
          role: 'model',
          text: data.error || 'Could not reach AI Tutor right now. Please try again.'
        });
      } else {
        state.histories[activeMode].push({ role: 'model', text: data.reply });
        if (activeMode === 'speaking') speakGerman(data.reply);
      }
    } catch (err) {
      state.histories[activeMode].pop();
      state.histories[activeMode].push({
        role: 'model',
        text: 'Network error. Make sure the server is running and try again.'
      });
    } finally {
      state.sending = false;
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Send'; }
      renderMessages();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildWidget);
  } else {
    buildWidget();
  }
})();
