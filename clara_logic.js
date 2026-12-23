// clara_logic.js – Pure decoupled logic for Clara AI Exam Lock & Real-Teacher Speaking Coach.
// Works both in browser (window.ClaraLogic) and Node.js (module.exports) for node:test unit tests.

(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.ClaraLogic = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ABBREV_RE = /(?:^|\s)(?:z\.B|d\.h|u\.a|bzw|ca|Dr|Prof|Nr|Str|Tel|vgl|usw|evtl|ggf|inkl|Std|Min|Sek|Mr|Mrs|Ms)\.$/i;

  const SCENARIO_MISSIONS = {
    general: {
      title: 'Daily Conversation',
      steps: ['Say hello & mood', 'Share one hobby or goal', 'Ask Clara AI a question', 'Wrap up naturally'],
      starters: [
        'Hallo! Mir geht es gut.',
        'Ich lerne Deutsch für meinen Master.',
        'Und wie geht es dir?'
      ]
    },
    cafe: {
      title: 'Berlin Café',
      steps: ['Greet the barista', 'Order a drink or snack', 'Ask price or detail', 'Pay politely'],
      starters: [
        'Hallo! Ich hätte gern einen Kaffee.',
        'Was kostet ein Croissant?',
        'Die Rechnung, bitte!'
      ]
    },
    directions: {
      title: 'Munich Directions',
      steps: ['Ask for a place', 'Repeat the direction', 'Ask walking time', 'Thank the local'],
      starters: [
        'Entschuldigung, wo ist der Bahnhof?',
        'Also geradeaus und dann links?',
        'Wie lange dauert das zu Fuß?'
      ]
    },
    university: {
      title: 'Master’s Advisor',
      steps: ['Introduce yourself', 'Explain your program goal', 'Ask about courses', 'Thank the advisor'],
      starters: [
        'Guten Tag! Ich möchte in Deutschland studieren.',
        'Ich interessiere mich für den Master.',
        'Welche Kurse empfehlen Sie?'
      ]
    },
    doctor: {
      title: 'Doctor’s Visit',
      steps: ['Describe your symptom', 'Say since when', 'Ask about medicine', 'Confirm next step'],
      starters: [
        'Ich habe Kopfschmerzen.',
        'Seit gestern habe ich Fieber.',
        'Was soll ich nehmen?'
      ]
    },
    job: {
      title: 'Job Interview',
      steps: ['Give a brief intro', 'Name a strength', 'Mention experience', 'Ask one question'],
      starters: [
        'Guten Tag! Ich arbeite gern im Team.',
        'Ich habe Erfahrung mit Projekten.',
        'Wie sieht der Arbeitsalltag aus?'
      ]
    },
    goethe: {
      title: 'Goethe Oral Exam',
      steps: ['Introduce name & origin', 'Mention work or study', 'Make a polite request', 'Respond clearly'],
      starters: [
        'Ich heiße... und komme aus...',
        'Ich lerne Deutsch seit...',
        'Könnten Sie das bitte wiederholen?'
      ]
    },
    shopping: {
      title: 'At the Store',
      steps: ['Say what you need', 'Ask size or color', 'Check the price', 'Pay by card or cash'],
      starters: [
        'Ich suche eine Jacke.',
        'Haben Sie das auch in Größe M?',
        'Kann ich mit Karte zahlen?'
      ]
    }
  };

  function isExamStateActive(snapshot) {
    const s = snapshot || {};
    if (s.viewExamVisible) {
      return {
        locked: true,
        reason: 'exam',
        title: 'Exam in Progress',
        subtitle: 'Clara AI is paused while you take your test so your practice stays honest. Submit your test to unlock full step-by-step review.'
      };
    }
    if (s.viewTransitionVisible) {
      return {
        locked: true,
        reason: 'transition',
        title: 'Exam Break in Progress',
        subtitle: 'Your Official Exam is still active between sections. Clara AI unlocks right after you submit the final module.'
      };
    }
    if (s.assessViewVisible && !s.assessAnswersRevealed) {
      return {
        locked: true,
        reason: 'assessment',
        title: 'Assessment in Progress',
        subtitle: 'Write your own answers first. Tap "Show All Answers" at the bottom when finished to unlock Clara AI explanations.'
      };
    }
    return { locked: false, reason: '', title: '', subtitle: '' };
  }

  function splitTeacherSentences(text) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];
    const out = [];
    let buf = '';
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      buf += ch;
      if (ch === '.' || ch === '!' || ch === '?') {
        // Group consecutive punctuation like "..." or "!!"
        while (i + 1 < clean.length && (clean[i + 1] === '.' || clean[i + 1] === '!' || clean[i + 1] === '?')) {
          i++;
          buf += clean[i];
        }
        const nextChar = clean[i + 1];
        const atEnd = i === clean.length - 1;
        const isSpaceAfter = !atEnd && /\s/.test(nextChar);
        const trimBuf = buf.trim();
        if (atEnd || (isSpaceAfter && !ABBREV_RE.test(trimBuf))) {
          if (trimBuf) out.push(trimBuf);
          buf = '';
        }
      }
    }
    if (buf.trim()) out.push(buf.trim());
    return out;
  }

  function tokenizeCaptionWords(text) {
    const src = String(text || '');
    const tokens = [];
    const re = /\S+/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      const raw = m[0];
      const clean = raw.replace(/^["„“‚‘'()[\]{}]+|["„“‚‘'()[\]{}.,!?;:…—–-]+$/g, '');
      tokens.push({
        index: tokens.length,
        raw,
        clean: clean || raw,
        start: m.index,
        end: m.index + raw.length
      });
    }
    return tokens;
  }

  function estimateWordTimings(tokens, rate) {
    const list = Array.isArray(tokens) ? tokens : [];
    const safeRate = Math.max(0.55, Math.min(1.5, Number(rate) || 0.94));
    const baseMsPerChar = 58 / safeRate;
    let cursor = 0;
    return list.map((tok) => {
      const raw = String(tok.raw || tok || '');
      const len = Math.max(2, raw.replace(/[^A-Za-zÄÖÜäöüß0-9]/g, '').length);
      let dur = Math.round(110 + len * baseMsPerChar);
      if (/[äöüß]/i.test(raw)) dur += Math.round(35 / safeRate);
      if (/[,;:]/.test(raw)) dur += Math.round(160 / safeRate);
      if (/[.!?]/.test(raw)) dur += Math.round(240 / safeRate);
      const startMs = cursor;
      cursor += dur;
      return { index: tok.index, startMs, endMs: cursor, durationMs: dur };
    });
  }

  function normalizeDeToken(word) {
    return String(word || '')
      .toLowerCase()
      .replace(/[.,!?¿¡:;…"'„“‚‘’()[\]{}—–-]/g, '')
      .replace(/ß/g, 'ss')
      .trim();
  }

  function foldUmlauts(word) {
    return String(word || '')
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue');
  }

  function stripDiacritics(word) {
    return String(word || '')
      .replace(/ä/g, 'a')
      .replace(/ö/g, 'o')
      .replace(/ü/g, 'u');
  }

  function scorePronunciation(target, spoken) {
    const rawTokens = String(target || '').trim().split(/\s+/).filter(Boolean);
    const spokenNorms = String(spoken || '')
      .trim()
      .split(/\s+/)
      .map(normalizeDeToken)
      .filter(Boolean);

    const spokenExact = new Set(spokenNorms);
    const spokenFolded = new Set(spokenNorms.map(foldUmlauts));
    const spokenPlain = new Set(spokenNorms.map(stripDiacritics));

    let scoreSum = 0;
    let matchedCount = 0;
    const missed = [];
    const close = [];

    const words = rawTokens.map((raw) => {
      const norm = normalizeDeToken(raw);
      if (!norm) return { raw, norm: '', status: 'ok' };
      if (spokenExact.has(norm) || spokenFolded.has(foldUmlauts(norm))) {
        matchedCount++;
        scoreSum += 1;
        return { raw, norm, status: 'ok' };
      }
      if (norm.length >= 3 && spokenPlain.has(stripDiacritics(norm))) {
        scoreSum += 0.7;
        close.push(raw.replace(/[.,!?]+$/g, ''));
        return { raw, norm, status: 'close' };
      }
      missed.push(raw.replace(/[.,!?]+$/g, ''));
      return { raw, norm, status: 'miss' };
    });

    const totalCount = Math.max(1, words.filter(w => w.norm).length);
    const pct = Math.min(100, Math.round((scoreSum / totalCount) * 100));
    return { pct, matchedCount, totalCount, words, missed, close };
  }

  function scoreGermanVoice(voice, preferredGender) {
    if (!voice || !voice.lang || !String(voice.lang).toLowerCase().startsWith('de')) return -1;
    const name = String(voice.name || '');
    const lang = String(voice.lang || '').toLowerCase();
    let score = 10;

    if (lang === 'de-de') score += 20;
    else if (lang.startsWith('de-')) score += 10;

    if (/natural|neural|online|wavenet|studio/i.test(name)) score += 60;
    else if (/premium|enhanced|siri|google/i.test(name)) score += 45;
    else if (/microsoft|apple|anna|katja|amala|conrad|stefan|vicki|petra|markus/i.test(name)) score += 25;

    if (voice.localService === false) score += 12; // Cloud neural voices sound markedly more human

    const femaleHints = /anna|katja|amala|amelie|hedda|helena|marlene|vicki|petra|claudia|julia|sarah|eva|seraphina|maja|female|frau/i;
    const maleHints = /conrad|stefan|killian|florian|markus|martin|daniel|hans|yannick|jonas|lukas|klaus|male|herr/i;

    if (preferredGender === 'male') {
      if (maleHints.test(name)) score += 35;
      else if (femaleHints.test(name)) score -= 20;
    } else {
      if (femaleHints.test(name)) score += 35;
      else if (maleHints.test(name)) score -= 20;
    }

    return score;
  }

  function pickBestGermanVoice(voices, preferredGender) {
    const list = Array.isArray(voices) ? voices : [];
    let best = null;
    let bestScore = -1;
    for (let i = 0; i < list.length; i++) {
      const s = scoreGermanVoice(list[i], preferredGender);
      if (s > bestScore) {
        bestScore = s;
        best = list[i];
      }
    }
    return best;
  }

  function getScenarioMission(scenarioId) {
    return SCENARIO_MISSIONS[scenarioId] || SCENARIO_MISSIONS.general;
  }

  function computeMissionProgress(scenarioId, userTurnCount) {
    const mission = getScenarioMission(scenarioId);
    const total = mission.steps.length;
    const turns = Math.max(0, Number(userTurnCount) || 0);
    const completedSteps = Math.min(total, turns);
    const activeIndex = Math.min(total - 1, turns);
    return {
      title: mission.title,
      steps: mission.steps,
      starters: mission.starters,
      completedSteps,
      totalSteps: total,
      activeIndex,
      activeLabel: completedSteps >= total ? 'Mission complete!' : mission.steps[activeIndex],
      pct: Math.round((completedSteps / total) * 100),
      done: completedSteps >= total
    };
  }

  function getDailySpeakingState(saved, todayIso, goalOverride) {
    const goal = Math.max(1, Number(goalOverride) || 5);
    const today = todayIso || new Date().toISOString().slice(0, 10);
    if (!saved || saved.date !== today) {
      return { date: today, turns: 0, goal, completed: false, pct: 0 };
    }
    const turns = Math.max(0, Number(saved.turns) || 0);
    return {
      date: today,
      turns,
      goal,
      completed: turns >= goal,
      pct: Math.min(100, Math.round((turns / goal) * 100))
    };
  }

  return {
    SCENARIO_MISSIONS,
    isExamStateActive,
    splitTeacherSentences,
    tokenizeCaptionWords,
    estimateWordTimings,
    normalizeDeToken,
    scorePronunciation,
    scoreGermanVoice,
    pickBestGermanVoice,
    getScenarioMission,
    computeMissionProgress,
    getDailySpeakingState
  };
});
