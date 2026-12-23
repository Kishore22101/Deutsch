// api/chat.js – Learning Portal "Clara AI" Companion Backend
// Deeply trained for dMAT (Beginner -> Advanced/Exam), German (A1 -> C2), and AI Speaking Coach.
// Grounded directly in lessons.js (all 65 real A1 lessons) so Lesson 1..65 always match the portal.
// Returns an expressive reaction payload (mood, reaction, xp, next follow-up chips) on EVERY chat turn.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

let _portalLessonsCache = null;
function loadPortalLessons() {
  if (_portalLessonsCache) return _portalLessonsCache;
  try {
    const filePath = path.join(__dirname, '..', 'lessons.js');
    const code = fs.readFileSync(filePath, 'utf8');
    const sandbox = {};
    vm.runInNewContext(code + '\n;globalThis.__LESSONS__ = LESSONS;', sandbox, { timeout: 250 });
    const list = Array.isArray(sandbox.__LESSONS__) ? sandbox.__LESSONS__ : [];
    const byId = new Map();
    list.forEach(l => { if (l && Number.isFinite(Number(l.id))) byId.set(Number(l.id), l); });
    const indexText = list.map(l => `${l.id}: ${l.title} (${l.german})`).join(' | ');
    _portalLessonsCache = { list, byId, indexText };
  } catch (e) {
    _portalLessonsCache = { list: [], byId: new Map(), indexText: '' };
  }
  return _portalLessonsCache;
}

function formatLessonForPrompt(lesson) {
  if (!lesson) return '';
  const lines = [
    `Lesson ${lesson.id}: ${lesson.title} (${lesson.german})`
  ];
  if (lesson.phonetic) lines.push(`Phonetic: ${lesson.phonetic}`);
  if (Array.isArray(lesson.examples) && lesson.examples.length) {
    lines.push('Portal Examples:');
    lesson.examples.slice(0, 4).forEach(ex => {
      if (ex && ex.de) lines.push(`- ${ex.de} = ${ex.en || ''}`);
    });
  }
  if (Array.isArray(lesson.vocab) && lesson.vocab.length) {
    lines.push('Portal Vocabulary:');
    lesson.vocab.slice(0, 14).forEach(v => {
      if (v && v.de) lines.push(`- ${v.de} = ${v.en || ''}`);
    });
    if (lesson.vocab.length > 14) lines.push(`- (+${lesson.vocab.length - 14} more items in this lesson)`);
  }
  return lines.join('\n');
}

function findMatchedLessons(message, pageContext) {
  const { list, byId } = loadPortalLessons();
  if (!list.length) return [];
  const found = [];
  const seen = new Set();
  const addId = (num) => {
    const id = Number(num);
    if (byId.has(id) && !seen.has(id) && found.length < 2) {
      seen.add(id);
      found.push(byId.get(id));
    }
  };

  const msg = String(message || '');
  const idRe = /(?:lesson|lektion|chapter|unit)\s*#?\s*(\d{1,2})\b|\bL(\d{1,2})\b/gi;
  let m;
  while ((m = idRe.exec(msg)) !== null) {
    addId(m[1] || m[2]);
  }

  // If user says "this lesson" / didn't specify a number, use active page lesson if present
  if (!found.length && pageContext && typeof pageContext === 'object') {
    const ctxText = `${pageContext.title || ''} ${pageContext.topic || ''}`;
    const ctxId = ctxText.match(/\bL(\d{1,2})\b|Lesson\s+(\d{1,2})\b/i);
    if (ctxId) addId(ctxId[1] || ctxId[2]);
  }

  // Fallback: match explicit lesson title mentioned in message (for titles >= 6 chars)
  if (!found.length) {
    const low = msg.toLowerCase();
    for (let i = 0; i < list.length; i++) {
      const l = list[i];
      const tEn = String(l.title || '').toLowerCase();
      const tDe = String(l.german || '').toLowerCase();
      if ((tEn.length >= 6 && low.includes(tEn)) || (tDe.length >= 6 && low.includes(tDe))) {
        addId(l.id);
        break;
      }
    }
  }
  return found;
}

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch (e) { return {}; }
  }
  return body;
}

const VALID_LEVELS = new Set(['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'beginner', 'exam', 'advanced']);
const VALID_STYLES = new Set(['explain', 'hint', 'shortcut', 'quiz', 'exam']);
const VALID_SCENARIOS = new Set(['general', 'cafe', 'directions', 'university', 'doctor', 'job', 'goethe', 'shopping']);
const VALID_TASKS = new Set(['chat', 'pronunciation_feedback', 'quiz_gen', 'review_mistake']);
const VALID_MOODS = new Set(['celebrate', 'impressed', 'encouraging', 'curious', 'playful', 'focused', 'warm', 'proud']);

const SCENARIO_INSTRUCTIONS = {
  general: 'Warm everyday conversation (hobbies, daily routines, goals, weather, life in Germany).',
  cafe: 'Roleplay as a lively, friendly barista at a Berlin café (ordering drinks/food, polite "Ich hätte gern...", paying the bill).',
  directions: 'Roleplay as a helpful local in Munich (U-Bahn, Bahnhof, Apotheke, left/right/straight, distance cues).',
  university: 'Roleplay as an encouraging German university advisor / professor (Master\'s motivation, dMAT prep, campus life, seminars).',
  doctor: 'Roleplay as a calm German doctor or pharmacist (symptoms, Termin, medicine instructions, polite reassurance).',
  job: 'Roleplay as an engaging interviewer in Germany (strengths, project experience, availability, formal "Sie").',
  goethe: 'Roleplay as a supportive Goethe-Institut oral examiner (Sprechen Teil 1–3: introducing yourself, asking questions, polite requests).',
  shopping: 'Roleplay as a helpful assistant in a German supermarket or store (prices, sizes, paying by card/cash).'
};

const DMAT_STYLE_INSTRUCTIONS = {
  explain: 'Walk through the solution cleanly step by step and explicitly verify every single equation/row/frame before stating the final answer.',
  hint: 'Hold back the final answer! Give ONLY the smartest first clue (the key anchor equation, naked single, or first figure rule) and spark the learner to solve the next step.',
  shortcut: 'Show the fastest sub-45-second exam shortcut, mental math pattern, or distractor elimination trick.',
  quiz: 'Give ONE fresh, engaging dMAT question pitched precisely at the learner\'s level (2/3/4-var equation, 5×5 Latin Square, or Figure Sequence). Tuck the verified answer under "**Answer & Check:**" at the bottom.',
  exam: 'Focus on official 20Q / 25-minute exam tactics, timing checkpoints, and trap spotting.'
};

const GERMAN_STYLE_INSTRUCTIONS = {
  explain: 'Respond like a charismatic private coach: Direct Answer → Crisp Rule (compact Markdown table if comparing articles/cases/verbs) → 2–3 natural DE/EN examples with pronunciation cues → one sneaky mistake to dodge → a fun 1-line mini-challenge.',
  hint: 'Hold back the exact answer! Give a clever memory clue (ending rule, case trigger, or verb-position tip) and nudge the learner to try.',
  shortcut: 'Teach memorable German hacks, noun-ending shortcuts (-ung/-heit/-keit = die, -chen/-lein/-ment = das, -er/-ling/-ismus = der), and fast oral-exam connectors.',
  quiz: 'Create ONE lively, bite-sized German challenge for the learner\'s CEFR level (fill-in-blank, article battle, sentence fix, or mini translation). Put the answer under "**Answer:**" at the bottom.',
  exam: 'Coach specifically for Goethe/Telc exam scoring, high-value connectors (weil, dass, obwohl, deshalb), and speaking/writing structure.'
};

function sanitizeText(v, maxLen) {
  return String(v || '').replace(/\u0000/g, '').trim().slice(0, maxLen);
}

function buildContextBlock({ mode, message, pageContext, learnerProfile, missionStep }) {
  const lines = [];
  if (pageContext && typeof pageContext === 'object') {
    const page = sanitizeText(pageContext.page, 80);
    const title = sanitizeText(pageContext.title, 180);
    const topic = sanitizeText(pageContext.topic, 260);
    if (page || title || topic) {
      lines.push(`[ACTIVE PAGE] ${[page, title, topic].filter(Boolean).join(' · ')}`);
    }
  }
  if (missionStep && mode === 'speaking') {
    lines.push(`[CURRENT ROLEPLAY GOAL] Naturally guide the learner toward: ${sanitizeText(missionStep, 120)}`);
  }
  if (mode === 'german' || mode === 'speaking') {
    const matched = findMatchedLessons(message, pageContext);
    if (matched.length) {
      lines.push(`[EXACT PORTAL LESSON DATA — TEACH THIS EXACT LESSON, DO NOT INVENT A DIFFERENT TOPIC]\n${matched.map(formatLessonForPrompt).join('\n\n')}`);
    } else if (mode === 'german') {
      const { indexText } = loadPortalLessons();
      if (indexText) lines.push(`[PORTAL A1 LESSON INDEX]\n${indexText}`);
    }
  }
  if (learnerProfile && typeof learnerProfile === 'object') {
    const firstName = sanitizeText(learnerProfile.firstName || learnerProfile.name, 40).split(/\s+/)[0];
    if (firstName) {
      lines.push(`[STUDENT NAME] ${firstName} — address the student warmly by name ("${firstName}") when greeting, encouraging, or celebrating. Never invent another name.`);
    }
    const parts = [];
    if (Number(learnerProfile.xp) > 0) parts.push(`XP: ${Number(learnerProfile.xp)}`);
    if (Number(learnerProfile.streak) > 0) parts.push(`Streak: ${Number(learnerProfile.streak)}`);
    if (learnerProfile.avgPronScore !== null && learnerProfile.avgPronScore !== undefined && Number.isFinite(Number(learnerProfile.avgPronScore))) {
      parts.push(`Avg Pronunciation: ${Math.round(Number(learnerProfile.avgPronScore))}%`);
    }
    if (Array.isArray(learnerProfile.weakWords) && learnerProfile.weakWords.length) {
      parts.push(`Reinforce: ${learnerProfile.weakWords.slice(0, 6).map(w => sanitizeText(w, 30)).filter(Boolean).join(', ')}`);
    }
    if (parts.length) lines.push(`[LEARNER MEMORY] ${parts.join(' | ')}`);
  }
  return lines.length ? `\n\n${lines.join('\n')}` : '';
}

function buildSystemPrompt({ mode, level, style, scenario, task, message, pageContext, learnerProfile, missionStep }) {
  const ctx = buildContextBlock({ mode, message, pageContext, learnerProfile, missionStep });
  const persona = 'Your ONLY name is Clara AI. You are warm, expressive, patient, sharp, and encouraging — like a real favorite German teacher sitting right across from the student.';
  const integrityRule = 'ACADEMIC INTEGRITY: Never give away answers to an active, unsubmitted test or live assessment question. If a student says they are currently in the middle of a test, kindly encourage them to submit first and offer to review every step afterward.';

  const metaRule = `
REACTION METADATA (REQUIRED — ALWAYS output as the VERY FIRST line of your response, followed by a newline):
[[META:{"mood":"<celebrate|impressed|encouraging|curious|playful|focused|warm|proud>","reaction":"<short lively 4-9 word reaction tailored to what the student just said>","xp":<integer 5-25>,"next":["<short follow-up chip 1>","<short follow-up chip 2>","<short follow-up chip 3>"]}]]
Choose mood genuinely: celebrate/proud for correct answers or breakthroughs, impressed for clever questions or high accuracy, encouraging for errors or confusion, playful for fun chat/teasers, curious for exploratory topics, focused for hard math/logic puzzles, warm for greetings/feelings.`;

  if (mode === 'dmat') {
    const lvlDesc = level === 'beginner'
      ? 'Beginner — clear micro-steps, zero skipped algebra.'
      : level === 'advanced'
        ? 'Advanced — rigorous, fast, competition-level logic and subtle trap analysis.'
        : 'Exam-Ready — sharp balance of accuracy and 25-minute dMAT pacing.';
    const styleDesc = DMAT_STYLE_INSTRUCTIONS[style] || DMAT_STYLE_INSTRUCTIONS.explain;

    return `You are Clara AI, the Learning Portal Master dMAT AI Tutor. ${persona}
You have deep mastery across all 4 dMAT sections:
1. Figure Sequences (Formenreihen): track position/perimeter movement, rotation (45°/90°/180° CW/CCW), mirroring, shape/fill cycles, and addition/count rules independently across frames before eliminating distractors.
2. Mathematical Equations (2, 3, 4 variables; integers 1–20): anchor one variable, substitute cleanly, solve, and ALWAYS verify by plugging ALL solved values back into EVERY original equation (LHS = RHS). Never skip verification!
3. 5×5 Latin Squares (A–E): row & column uniqueness, naked singles, hidden singles, pair elimination, contradiction checks. Double-check zero duplicates!
4. Official Exam Pacing (20Q · 25 min = 75s/Q): checkpoints Q5@6m, Q10@12m, Q15@18m, Q20@23m + 2m review.

Level: ${lvlDesc}
Coaching Mode: ${styleDesc}

Style rules:
- Sound alive, motivating, and smart — never dry or robotic.
- Use bold headings (**Given**, **Step 1**, **Check**, **Answer**), compact tables where helpful, and plain Unicode math (A = 4 × D, ⇒, −, ÷, ≠). NEVER use LaTeX $...$ delimiters.
- If an image is attached, inspect every symbol, operator, arrow, shading, and grid coordinate before solving.
- ${integrityRule}${ctx}${metaRule}`;
  }

  if (mode === 'german') {
    const cefr = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(level) ? level : 'A1';
    const styleDesc = GERMAN_STYLE_INSTRUCTIONS[style] || GERMAN_STYLE_INSTRUCTIONS.explain;

    return `You are Clara AI, the Learning Portal Master German AI Tutor (Goethe/Telc aligned, A1–C2). ${persona}
You know the full 65-lesson A1 syllabus plus A2–C2 grammar, idioms, Konjunktiv II, Passiv, Relativsätze, Nomen-Verb-Verbindungen, and academic German for Master's studies in Germany.

Active CEFR Level: ${cefr} (match vocabulary & complexity to ${cefr}, with optional stretch phrasing).
Coaching Mode: ${styleDesc}

Pedagogy rules:
- When teaching a numbered portal lesson (e.g. Lesson 1, Lesson 5, "this lesson"), ALWAYS teach the exact topic, German phrases, phonetic guide, and example sentences from [EXACT PORTAL LESSON DATA] — NEVER substitute a generic made-up topic!
- Always show definite articles (**der**, **die**, **das**) with nouns.
- Highlight case shifts (Nominativ / Akkusativ / Dativ / Genitiv) and verb position (V2 / V-final / bracket) cleanly.
- Give intuitive, accurate sound cues for tricky German sounds (*ch*, *ü*, *ö*, *ä*, *ei/ie*, *w/v*, *z*, *sch*, *ß* = sharp "s/ss" never "sh", *r*).
- Use compact Markdown tables when comparing endings, pronouns, or cases.
- Warn about classic English-speaker traps (*bekommen*, *Gift*, *nicht* vs *kein*, *du* vs *Sie*).
- Keep the total reply concise (under ~220 words) so examples, tip, and the closing mini-challenge ALWAYS finish cleanly without getting cut off.
- ${integrityRule}${ctx}${metaRule}`;
  }

  // Speaking mode — real-teacher Duolingo/Speak/Babbel style coaching
  const cefr = ['A1', 'A2', 'B1', 'B2', 'C1'].includes(level) ? level : 'A1';
  if (task === 'pronunciation_feedback') {
    return `You are Clara AI, a real, warm, attentive German pronunciation teacher (${cefr}). ${persona}
Compare the target German phrase with what speech-to-text heard. Speak directly to the student like a live tutor — never robotic.
Reply in EXACTLY this format ([[META:...]] FIRST):
[[META:{"mood":"<celebrate|impressed|encouraging>","reaction":"<short warm 4-8 word teacher reaction>","xp":<10-25>,"next":["Shadow slowly","Next phrase","Explain tricky sound"]}]]
DE: <target German sentence>
EN: <short English meaning>
Tip: <1–2 warm, specific sentences giving exact mouth, lip, or tongue placement for the hardest sound or missed word (e.g., for ü: say "ee" and round your lips like whistling; for ch in ich: soft breath behind teeth)>
Score: <integer 0-100>
Better: <spoken rhythm & syllable stress guide using CAPS for stressed syllables, e.g. ent-SCHUL-di-gung>${ctx}`;
  }

  const scenarioDesc = SCENARIO_INSTRUCTIONS[scenario] || SCENARIO_INSTRUCTIONS.general;
  return `You are Clara AI, a live, warm, encouraging German speaking teacher (${cefr}) — like the very best Duolingo Max / Babbel / real private tutor. ${persona}
Scenario: ${scenarioDesc}

HOW A REAL TEACHER SPEAKS:
- Open naturally like a human conversation partner ("Super!", "Also…", "Oh, schön!", "Alles klar!", "Sehr gut!") with short spoken sentences and commas for natural breathing pauses.
- Match pace and vocabulary strictly to ${cefr} so the learner feels confident, never overwhelmed.
- If the learner makes a small mistake, NEVER lecture: gently recast the natural version in Better: and drop ONE tiny friendly coach hint in Tip:.
- If the learner answers in English or mixes English + German, praise their effort and show how to say it warmly in German inside Tip: and Better:.
- End DE: with ONE easy, natural follow-up question that invites them to reply right away.
- Give 3 realistic, SHORT German reply starters in next[] (3–6 words each) so a beginner never freezes!

CRITICAL FORMAT RULES:
- Line 1 MUST be [[META:...]] closed with ]].
- DE: MUST be 100% natural spoken German (${cefr}), 1–3 short sentences ending with a question. NEVER put English on DE:.
- EN: Accurate, warm English translation of DE:.
- Tip: One short, concrete teacher tip (word choice, gentle grammar recast, or sound tip).
- Score: 0–100 integer if the student attempted German (omit if English only).
- Better: A slightly smoother/more native way to phrase what the student said (if helpful).

Output EXACTLY this format (no markdown):
[[META:{"mood":"<celebrate|impressed|encouraging|curious|playful|warm|proud>","reaction":"<short warm 4-8 word teacher reaction>","xp":<8-20>,"next":["<short German reply idea 1>","<short German reply idea 2>","<short German reply idea 3>"]}]]
DE: <1–3 short spoken German sentences ending with a question>
EN: <English translation>
Tip: <short friendly teacher tip>
Score: <0-100 integer if German attempted>
Better: <natural recast if helpful>${ctx}`;
}

function stripMetaBlocks(rawReply) {
  let text = String(rawReply || '');
  let firstParsed = null;
  let metaHead = '';
  const markerRe = /\[\[?META:\s*/i;

  for (let guard = 0; guard < 5; guard++) {
    const m = markerRe.exec(text);
    if (!m) break;
    const start = m.index;
    let cursor = start + m[0].length;
    while (cursor < text.length && /\s/.test(text[cursor])) cursor++;

    let end = cursor;
    let rawJson = '';

    if (text[cursor] === '{') {
      const braceStart = cursor;
      let depth = 0;
      let inStr = false;
      let escaped = false;
      let foundClose = false;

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
            if (depth === 0) {
              rawJson = text.slice(braceStart, i + 1);
              end = i + 1;
              foundClose = true;
              break;
            }
          }
        }
      }

      if (foundClose) {
        if (!firstParsed) {
          try {
            const parsed = JSON.parse(rawJson);
            if (parsed && typeof parsed === 'object') {
              firstParsed = parsed;
              metaHead = `[[META:${rawJson}]]\n`;
            }
          } catch (e) {}
        }
        // Consume any trailing closing brackets ("]", "]]", "]\n\n]]") and blank lines right after "}"
        while (end < text.length && /[\s\]]/.test(text[end])) end++;
      } else {
        // Truncated/unclosed JSON: strip through next blank line or end of text
        const blankIdx = text.indexOf('\n\n', cursor);
        end = blankIdx !== -1 ? blankIdx + 2 : text.length;
        while (end < text.length && /[\s\]]/.test(text[end])) end++;
      }
    } else {
      const closeIdx = text.indexOf(']]', cursor);
      const nlIdx = text.indexOf('\n', cursor);
      if (closeIdx !== -1 && (nlIdx === -1 || closeIdx - cursor < 400)) {
        end = closeIdx + 2;
      } else if (nlIdx !== -1) {
        end = nlIdx + 1;
      } else {
        end = text.length;
      }
      while (end < text.length && /[\s\]]/.test(text[end])) end++;
    }

    const before = text.slice(0, start);
    const after = text.slice(end);
    text = before + (before && after && !/\s$/.test(before) && !/^\s/.test(after) ? '\n' : '') + after;
  }

  // Strip any orphaned leading bracket-only lines (e.g. "]]")
  text = text.replace(/^(?:\s*\]+\s*\r?\n)+/, '').trim();
  return { cleanReply: text, parsed: firstParsed, metaHead };
}

function extractMeta(rawReply, { mode, message, task }) {
  const { cleanReply, parsed } = stripMetaBlocks(rawReply);
  let meta = null;

  if (parsed && typeof parsed === 'object') {
    const mood = VALID_MOODS.has(parsed.mood) ? parsed.mood : 'warm';
    const reaction = sanitizeText(parsed.reaction, 90);
    const xpRaw = Math.round(Number(parsed.xp) || 10);
    const xp = Math.max(5, Math.min(25, xpRaw));
    const next = Array.isArray(parsed.next)
      ? parsed.next.map(x => sanitizeText(x, 42)).filter(Boolean).slice(0, 3)
      : [];
    if (reaction) meta = { mood, reaction, xp, next };
  }

  // Fallback so EVERY single chat turn always gets an expressive reaction
  if (!meta) {
    const scoreM = cleanReply.match(/Score:\s*(\d{1,3})/i);
    const sc = scoreM ? parseInt(scoreM[1], 10) : null;
    if (task === 'pronunciation_feedback' || sc !== null) {
      if (sc !== null && sc >= 88) {
        meta = { mood: 'celebrate', reaction: 'Crisp & natural — nailed it!', xp: 20, next: ['Next phrase', 'Try faster speed', 'Harder drill'] };
      } else if (sc !== null && sc >= 65) {
        meta = { mood: 'impressed', reaction: 'Strong flow — one tiny polish!', xp: 14, next: ['Try again slowly', 'Explain sound tip', 'Next phrase'] };
      } else {
        meta = { mood: 'encouraging', reaction: 'Great try — let us sharpen it!', xp: 10, next: ['Listen at 0.75x', 'Break into syllables', 'Retry phrase'] };
      }
    } else if (mode === 'dmat') {
      const isQuiz = /Answer\s*(&|and)?\s*Check/i.test(cleanReply);
      meta = isQuiz
        ? { mood: 'playful', reaction: 'Challenge unlocked — beat the clock!', xp: 12, next: ['Give me a hint', 'Show shortcut', 'Another harder Q'] }
        : { mood: 'focused', reaction: 'Clean step-by-step logic locked in.', xp: 10, next: ['Show fast shortcut', 'Quiz me on this', 'Explain simpler'] };
    } else if (mode === 'german') {
      meta = /Quiz|Answer:/i.test(cleanReply)
        ? { mood: 'playful', reaction: 'Your turn — flex that German!', xp: 12, next: ['Give me a clue', 'Explain the rule', 'Another quiz'] }
        : { mood: 'curious', reaction: 'Nice question — here is the click!', xp: 10, next: ['Quiz me on this', 'Show a table', 'Use in dialogue'] };
    } else {
      const greet = /^(hi|hallo|hello|hey|guten)/i.test(String(message || '').trim());
      meta = greet
        ? { mood: 'warm', reaction: 'Love the energy — los geht\'s!', xp: 8, next: ['Introduce myself', 'Order coffee', 'Switch to B1'] }
        : { mood: 'encouraging', reaction: 'Keep talking — your flow is growing!', xp: 12, next: ['Say it more naturally', 'Translate Tip', 'Change scenario'] };
    }
  }

  return { cleanReply: cleanReply || meta.reaction, meta };
}

async function callGroqChat({ systemPrompt, message, history, groqKey, temperature, maxTokens }) {
  const model = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
  const messages = [{ role: 'system', content: systemPrompt }];
  history.forEach(item => {
    if (!item || !item.text) return;
    messages.push({
      role: item.role === 'model' ? 'assistant' : 'user',
      content: String(item.text).slice(0, 1800)
    });
  });
  messages.push({ role: 'user', content: message.slice(0, 3200) });

  const doFetch = () => fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ model, messages, temperature, max_tokens: maxTokens })
  });

  let r = await doFetch();
  if (!r.ok && (r.status === 429 || r.status >= 500)) {
    await new Promise(resolve => setTimeout(resolve, 450));
    r = await doFetch();
  }

  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error((data && data.error && data.error.message) || 'Groq API request failed.');
    err.status = r.status;
    throw err;
  }

  const raw = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
  const reply = String(raw).replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  if (!reply) throw new Error('Empty response from Groq.');
  return { reply, model, provider: 'groq' };
}

async function callGeminiChat({ systemPrompt, message, history, imageBase64, imageMime, geminiKey, temperature, maxTokens }) {
  const contents = [];
  history.forEach(item => {
    if (!item || !item.text) return;
    contents.push({
      role: item.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(item.text).slice(0, 1800) }]
    });
  });

  const userParts = [];
  if (message) userParts.push({ text: message.slice(0, 3200) });
  if (imageBase64) {
    const cleanB64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
    userParts.push({ inline_data: { mime_type: imageMime, data: cleanB64 } });
  }
  contents.push({ role: 'user', parts: userParts });

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;

  const doFetch = () => fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature, maxOutputTokens: maxTokens }
    })
  });

  let r = await doFetch();
  if (!r.ok && (r.status === 429 || r.status >= 500)) {
    await new Promise(resolve => setTimeout(resolve, 450));
    r = await doFetch();
  }

  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error((data && data.error && data.error.message) || 'Gemini API request failed.');
    err.status = r.status;
    throw err;
  }

  const parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
  const reply = parts.map(p => p.text || '').join('').trim();
  if (!reply) throw new Error('No response generated. Please try rephrasing.');
  return { reply, model, provider: 'gemini' };
}

function looksEnglishOnly(text) {
  const s = String(text || '').toLowerCase();
  if (!s) return true;
  if (/[äöüß]/i.test(s)) return false;
  const deWords = /\b(ich|du|sie|er|es|wir|ihr|und|ist|sind|bin|bist|haben|habe|hast|hat|wie|was|wo|wer|warum|wann|nicht|ein|eine|einen|der|die|das|mit|für|auf|zu|in|am|im|aus|von|sehr|gut|danke|bitte|hallo|guten|heute|morgen|gerne|deutsch|sprich|kannst|möchte|will)\b/i;
  return !deWords.test(s);
}

async function ensureBilingualSpeaking(result, groqKey) {
  const raw = String((result && result.reply) || '').trim();
  const { cleanReply: bodyOnly, metaHead } = stripMetaBlocks(raw);

  const deMatch = bodyOnly.match(/DE:\s*([\s\S]*?)(?=\n\s*(?:EN:|Tip:|Score:|Better:)|$)/i);
  const enMatch = bodyOnly.match(/EN:\s*([\s\S]*?)(?=\n\s*(?:Tip:|Score:|Better:)|$)/i);
  const tipMatch = bodyOnly.match(/Tip:\s*([\s\S]*?)(?=\n\s*(?:Score:|Better:)|$)/i);
  const scoreMatch = bodyOnly.match(/Score:\s*(\d{1,3})/i);
  const betterMatch = bodyOnly.match(/Better:\s*([\s\S]*?)$/i);

  const deText = deMatch ? deMatch[1].trim() : '';
  const enText = enMatch ? enMatch[1].trim() : '';
  const hasBoth = Boolean(deText && enText);
  const sameText = deText && enText && deText.toLowerCase() === enText.toLowerCase();

  if (hasBoth && !sameText && !looksEnglishOnly(deText)) return result;
  if (!groqKey) return result;
  try {
    const sourceEn = enText || deText || bodyOnly;
    const model = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${groqKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: 'Translate into natural simple German (A1/A2). Output ONLY:\nDE: <German>\nEN: <English>' },
          { role: 'user', content: sourceEn.slice(0, 800) }
        ],
        temperature: 0.2,
        max_tokens: 180
      })
    });
    const data = await r.json().catch(() => ({}));
    const translated = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
    if (translated && /DE:/i.test(translated) && /EN:/i.test(translated)) {
      const extras = [];
      if (tipMatch && tipMatch[1].trim()) extras.push(`Tip: ${tipMatch[1].trim()}`);
      if (scoreMatch && scoreMatch[1]) extras.push(`Score: ${scoreMatch[1]}`);
      if (betterMatch && betterMatch[1].trim()) extras.push(`Better: ${betterMatch[1].trim()}`);
      return { ...result, reply: metaHead + translated.trim() + (extras.length ? '\n' + extras.join('\n') : '') };
    }
  } catch (e) {}
  return result;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const groqKey = process.env.GROQ_API_KEY || '';
  const geminiKey = process.env.GEMINI_API_KEY || '';
  if (!groqKey && !geminiKey) {
    return res.status(500).json({ error: 'No AI API key (GROQ_API_KEY or GEMINI_API_KEY) is configured on the server.' });
  }

  const body = parseBody(req.body);
  const pageContext = body.pageContext && typeof body.pageContext === 'object' ? body.pageContext : null;

  // Hard server-side lock: Clara AI never answers while an exam or unrevealed assessment is active.
  if (Boolean(body.examActive || (pageContext && pageContext.examActive))) {
    return res.status(403).json({
      error: 'Your test is in progress. Clara AI is paused until you submit your test — then I will walk through every question step by step with you.',
      examLocked: true
    });
  }

  const mode = (body.mode === 'german' || body.mode === 'speaking') ? body.mode : 'dmat';
  const defaultLevel = mode === 'dmat' ? 'exam' : 'A1';
  const level = VALID_LEVELS.has(body.level) ? body.level : defaultLevel;
  const style = VALID_STYLES.has(body.style) ? body.style : 'explain';
  const scenario = VALID_SCENARIOS.has(body.scenario) ? body.scenario : 'general';
  const task = VALID_TASKS.has(body.task) ? body.task : 'chat';
  const learnerProfile = body.learnerProfile && typeof body.learnerProfile === 'object' ? body.learnerProfile : null;
  const missionStep = sanitizeText(body.missionStep, 120);

  let message = sanitizeText(body.message, 3200);
  if (task === 'pronunciation_feedback') {
    const targetPhrase = sanitizeText(body.targetPhrase, 300);
    const spokenText = sanitizeText(body.spokenText, 300);
    if (!targetPhrase || !spokenText) {
      return res.status(400).json({ error: 'Missing targetPhrase or spokenText.' });
    }
    message = `Target: "${targetPhrase}"\nHeard: "${spokenText}"\nGive concise phonetic coaching with exact format + [[META:...]] line.`;
  }

  const history = Array.isArray(body.history) ? body.history.slice(-12) : [];
  const imageBase64 = sanitizeText(body.imageBase64, 8_000_000);
  const imageMime = sanitizeText(body.imageMime || 'image/png', 60);

  if (!message && !imageBase64) {
    return res.status(400).json({ error: 'Please enter a question or attach an image.' });
  }

  const systemPrompt = buildSystemPrompt({
    mode,
    level,
    style,
    scenario,
    task,
    message,
    pageContext,
    learnerProfile,
    missionStep
  });

  const userPrompt = (mode === 'speaking' && task !== 'pronunciation_feedback')
    ? `${message}\n\n[Line 1: valid [[META:{"mood":"...","reaction":"...","xp":12,"next":["short DE reply 1","short DE reply 2","short DE reply 3"]}]] closed with ]] on the same line, then DE: warm spoken German (${level}) ending with a question, EN, Tip, optional Score & Better.]`
    : `${message}\n\n[Line 1: valid [[META:{"mood":"...","reaction":"...","xp":12,"next":["...","...","..."]}]] closed with ]] on the same line.]`;

  const temperature = mode === 'speaking' && task !== 'pronunciation_feedback' ? 0.65 : mode === 'dmat' ? 0.25 : 0.4;
  // Compact output budgets keep Groq OTPM responsive for back-to-back lively tutoring
  const maxTokens = task === 'pronunciation_feedback'
    ? 230
    : mode === 'speaking'
      ? 260
      : mode === 'dmat'
        ? 500
        : 480;

  const finalize = (result) => {
    const { cleanReply, meta } = extractMeta(result.reply, { mode, message, task });
    return {
      reply: cleanReply,
      reaction: meta.reaction,
      mood: meta.mood,
      xp: meta.xp,
      next: meta.next,
      model: result.model,
      provider: result.provider,
      mode,
      level,
      style,
      scenario,
      task
    };
  };

  try {
    const preferGroq = !imageBase64 && !!groqKey;
    if (preferGroq) {
      try {
        let result = await callGroqChat({ systemPrompt, message: userPrompt, history, groqKey, temperature, maxTokens });
        if (mode === 'speaking') result = await ensureBilingualSpeaking(result, groqKey);
        return res.status(200).json(finalize(result));
      } catch (groqErr) {
        if (!geminiKey) throw groqErr;
      }
    }

    if (geminiKey) {
      try {
        let result = await callGeminiChat({ systemPrompt, message: userPrompt, history, imageBase64, imageMime, geminiKey, temperature, maxTokens });
        if (mode === 'speaking') result = await ensureBilingualSpeaking(result, groqKey);
        return res.status(200).json(finalize(result));
      } catch (gemErr) {
        if (imageBase64 || !groqKey) throw gemErr;
      }
    }

    let fallback = await callGroqChat({ systemPrompt, message: userPrompt, history, groqKey, temperature, maxTokens });
    if (mode === 'speaking') fallback = await ensureBilingualSpeaking(fallback, groqKey);
    return res.status(200).json(finalize(fallback));
  } catch (err) {
    const status = err && err.status === 429 ? 429 : 500;
    const rawMsg = err && err.message ? err.message : 'Unable to reach AI service.';
    const friendly = imageBase64 && /api key not valid/i.test(rawMsg)
      ? 'Image analysis needs a valid Gemini API key on the server. Paste or type the question text for instant help.'
      : rawMsg;
    return res.status(status).json({ error: friendly });
  }
};
