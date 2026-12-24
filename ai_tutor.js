// Clara: dMAT and German doubts, plus A1 speaking practice
(() => {
  const boot = () => {
    if (window.ClaraAI) return;
    const MODES = {
      ask: { tab: 'Ask a doubt', hint: 'Ask about dMAT or German', intro: 'Ask any dMAT or German doubt. I’ll explain it with an example question.', chips: ['Explain Latin squares with an example', 'How do I solve figure sequences?', 'Explain der, die, das'] },
      speak: { tab: 'Speak German A1', hint: 'Type or tap the mic', intro: 'Practise A1 German with me. Higher levels are not unlocked yet.', chips: ['Hallo! Wie geht’s?', 'Let’s practise ordering a coffee', 'Ask me about my family'] }
    };
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const log = { ask: [], speak: [] };
    let mode = 'ask', busy = false, note = '', shown = '', timer, rec;
    const h = (tag, cls, text, parent) => { const e = document.createElement(tag); e.className = cls || ''; if (text) e.textContent = text; if (tag === 'button') e.type = 'button'; parent.append(e); return e; };

    const fab = h('button', 'cl-fab', 'Clara AI', document.body);
    const panel = h('section', 'cl-panel', '', document.body);
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Clara AI tutor');
    const head = h('div', 'cl-head', 'Clara', panel);
    const x = h('button', '', '×', head);
    x.setAttribute('aria-label', 'Close');
    const tabs = h('div', 'cl-tabs', '', panel);
    Object.entries(MODES).forEach(([k, m]) => { const b = h('button', '', m.tab, tabs); b.dataset.m = k; b.onclick = () => { mode = k; note = ''; render(); }; });
    const list = h('div', 'cl-list', '', panel);
    list.setAttribute('aria-live', 'polite');
    const chips = h('div', 'cl-chips', '', panel);
    const bar = h('form', 'cl-bar', '', panel);
    const mic = h('button', '', 'Mic', bar);
    const input = h('input', '', '', bar);
    input.maxLength = 1000;
    const send = h('button', 'cl-send', 'Send', bar);
    send.type = 'submit';

    const visible = id => !!document.getElementById(id)?.getClientRects().length;
    function lockReason() {
      if (!localStorage.getItem('learning_portal_user')) return 'Sign in to use Clara.';
      const a = document.getElementById('assess-view');
      const snap = {
        viewExamVisible: visible('view-exam'), viewTransitionVisible: visible('view-transition'), assessViewVisible: visible('assess-view'),
        assessAnswersRevealed: a?.dataset.answersRevealed === 'true' || !!a?.querySelector('.answer-box.show,.assess-answer.show,.solution-box.open,[data-revealed="true"]')
      };
      const state = window.ClaraLogic?.isExamStateActive(snap);
      const locked = state ? state.locked : snap.viewExamVisible || snap.viewTransitionVisible;
      return locked ? 'Clara is paused while your test is running. Submit it, then ask me to explain.' : '';
    }

    function speak(text) {
      if (!window.speechSynthesis) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.split(/\n\s*(?:EN|Tipp):/)[0]);
      u.lang = 'de-DE';
      u.rate = .85;
      u.voice = speechSynthesis.getVoices().find(v => v.lang.startsWith('de')) || null;
      speechSynthesis.speak(u);
    }

    function render() {
      shown = lockReason();
      [...tabs.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.m === mode));
      list.replaceChildren();
      chips.replaceChildren();
      mic.hidden = mode !== 'speak' || !SR;
      input.placeholder = MODES[mode].hint;
      input.disabled = send.disabled = mic.disabled = !!shown || busy;
      if (shown) return h('p', 'cl-note', shown, list);
      if (!log[mode].length) {
        h('p', 'cl-note', MODES[mode].intro, list);
        MODES[mode].chips.forEach(c => { h('button', '', c, chips).onclick = () => ask(c); });
      }
      log[mode].forEach(m => {
        const d = h('div', 'cl-msg ' + m.role, m.content, list);
        if (m.role === 'assistant' && mode === 'speak') h('button', 'cl-play', 'Play', d).onclick = () => speak(m.content);
      });
      if (busy || note) h('p', 'cl-note', busy ? 'Clara is thinking…' : note, list);
      list.scrollTop = list.scrollHeight;
    }

    async function ask(text) {
      text = text.trim();
      if (!text || busy || lockReason()) return render();
      const m = mode;
      let reply;
      log[m].push({ role: 'user', content: text });
      busy = true; note = ''; input.value = '';
      render();
      try {
        const r = await fetch('/api/clara', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: m, messages: log[m].slice(-10) }) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        reply = d.reply;
        log[m].push({ role: 'assistant', content: reply });
      } catch (e) {
        log[m].pop();
        input.value = text;
        note = e.message || 'Clara could not answer. Try again.';
      }
      busy = false;
      render();
      if (reply && m === 'speak' && !panel.hidden && !lockReason()) speak(reply);
    }

    mic.onclick = () => {
      if (rec) return rec.stop();
      window.speechSynthesis?.cancel();
      rec = new SR();
      rec.lang = 'de-DE';
      rec.onresult = e => ask(e.results[0][0].transcript);
      rec.onerror = () => { note = 'Microphone not available. Check the browser permission.'; render(); };
      rec.onend = () => { rec = null; mic.textContent = 'Mic'; };
      mic.textContent = 'Stop';
      rec.start();
    };
    const open = () => { panel.hidden = false; fab.hidden = true; render(); clearInterval(timer); timer = setInterval(() => { if (lockReason() !== shown) render(); }, 1000); };
    const close = () => { panel.hidden = true; fab.hidden = false; clearInterval(timer); window.speechSynthesis?.cancel(); rec?.abort(); };
    fab.onclick = open;
    x.onclick = close;
    bar.onsubmit = e => { e.preventDefault(); ask(input.value); };
    addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) close(); });
    window.ClaraAI = { open, close, setMode: v => { if (MODES[v]) { mode = v; if (!panel.hidden) render(); } } };
  };
  document.body ? boot() : addEventListener('DOMContentLoaded', boot);
})();
