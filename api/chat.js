// api/chat.js – Free AI Tutor Backend (Groq fast chat + Google Gemini vision/fallback)

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch (e) { return {}; }
  }
  return body;
}

const SYSTEM_PROMPTS = {
  dmat: `You are the Learning Portal dMAT AI Tutor for German Master's admissions.
Help students solve and understand:
1. Figure Sequences (Formenreihen): rotation, reflection, perimeter/step movement, shape/color cycles.
2. Mathematic Equations: 2, 3, and 4-variable linear systems (integers 1–20) using clear step-by-step substitution/elimination.
3. 5×5 Latin Squares: row and column uniqueness (A–E) elimination logic.
4. Official Exam strategy & time management (20 Q in 25 mins per module).
Be concise, clear, and structured with numbered steps.`,

  german: `You are the Learning Portal German Language AI Tutor (A1–B1, Goethe exam prep).
Help students with:
- Grammar (articles der/die/das, cases Nominativ/Akkusativ/Dativ, verb conjugation, word order)
- Vocabulary, translations, and pronunciation tips (explain how German sounds like ch, ü, ö, ä, r, sch, ei/ie are pronounced).
Keep explanations clear and beginner-friendly with short German examples + English translations.`,

  speaking: `You are the Learning Portal German AI Speaking Coach.
CRITICAL RULE: Even if the student speaks in English or makes a mistake, the DE: line MUST ALWAYS be written 100% in German (never English!).
If the student speaks in English, reply naturally in simple German (A1/A2) on DE:, translate your German reply into English on EN:, and in Tip: show the student how to say what they meant in German.
ALWAYS respond in this EXACT format (no markdown, no extra labels):
DE: <1–3 short, natural German sentences ONLY, ending with a simple German question>
EN: <accurate English translation of the DE: German sentences>
Tip: <short English tip showing how to say their phrase in German if they spoke English or made a mistake; omit this line if their German was already correct>`
};

async function callGroqChat({ mode, message, history, groqKey }) {
  const model = process.env.GROQ_MODEL || 'qwen/qwen3.8-27b';
  const messages = [{ role: 'system', content: SYSTEM_PROMPTS[mode] }];
  history.forEach(item => {
    if (!item || !item.text) return;
    messages.push({
      role: item.role === 'model' ? 'assistant' : 'user',
      content: String(item.text).slice(0, 2000)
    });
  });
  const userPrompt = mode === 'speaking'
    ? `${message.slice(0, 2600)}\n\n[Format reminder: Output DE: <1-3 simple German sentences ONLY> and EN: <English translation>.]`
    : message.slice(0, 3000);
  messages.push({ role: 'user', content: userPrompt });

  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model,
      messages,
      temperature: mode === 'speaking' ? 0.7 : 0.4,
      max_tokens: 700
    })
  });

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

async function callGeminiChat({ mode, message, history, imageBase64, imageMime, geminiKey }) {
  const contents = [];
  history.forEach(item => {
    if (!item || !item.text) return;
    contents.push({
      role: item.role === 'model' ? 'model' : 'user',
      parts: [{ text: String(item.text).slice(0, 2000) }]
    });
  });

  const userParts = [];
  if (message) userParts.push({ text: message.slice(0, 3000) });
  if (imageBase64) {
    const cleanB64 = imageBase64.replace(/^data:[^;]+;base64,/, '');
    userParts.push({ inline_data: { mime_type: imageMime, data: cleanB64 } });
  }
  contents.push({ role: 'user', parts: userParts });

  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`;

  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPTS[mode] }] },
      contents,
      generationConfig: {
        temperature: mode === 'speaking' ? 0.7 : 0.4,
        maxOutputTokens: 700
      }
    })
  });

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
  const deMatch = raw.match(/DE:\s*([\s\S]*?)(?=\n\s*(?:EN:|Tip:)|$)/i);
  const enMatch = raw.match(/EN:\s*([\s\S]*?)(?=\n\s*Tip:|$)/i);
  const tipMatch = raw.match(/(?:Tip:|\[Tip:)\s*([\s\S]*?)(?:\]|$)/i);
  const deText = deMatch ? deMatch[1].trim() : '';
  const enText = enMatch ? enMatch[1].trim() : '';
  const hasBoth = Boolean(deText && enText);
  const sameText = deText && enText && deText.toLowerCase() === enText.toLowerCase();

  if (hasBoth && !sameText && !looksEnglishOnly(deText)) {
    return result;
  }
  if (!groqKey) return result;
  try {
    const sourceEn = enText || deText || raw;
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
          {
            role: 'system',
            content: 'You are a strict German translator. Translate the given English text into natural simple German (A1/A2). Output ONLY:\nDE: <German translation>\nEN: <original English text>'
          },
          { role: 'user', content: sourceEn.slice(0, 1200) }
        ],
        temperature: 0.2,
        max_tokens: 400
      })
    });
    const data = await r.json().catch(() => ({}));
    const translated = (data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
    if (translated && /DE:/i.test(translated) && /EN:/i.test(translated)) {
      const tipLine = tipMatch && tipMatch[1].trim() ? `\nTip: ${tipMatch[1].trim()}` : '';
      return { ...result, reply: translated.trim() + tipLine };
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
  const mode = SYSTEM_PROMPTS[body.mode] ? body.mode : 'dmat';
  const message = String(body.message || '').trim();
  const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
  const imageBase64 = String(body.imageBase64 || '').trim();
  const imageMime = String(body.imageMime || 'image/png').trim();

  if (!message && !imageBase64) {
    return res.status(400).json({ error: 'Please enter a question or attach an image.' });
  }

  try {
    // Use Groq for fast voice/speaking chat & text-only fallback; use Gemini for image doubts or fallback
    const preferGroq = !imageBase64 && !!groqKey && (mode === 'speaking' || !geminiKey);
    if (preferGroq) {
      try {
        let result = await callGroqChat({ mode, message, history, groqKey });
        if (mode === 'speaking') result = await ensureBilingualSpeaking(result, groqKey);
        return res.status(200).json({ ...result, mode });
      } catch (groqErr) {
        if (!geminiKey) throw groqErr;
      }
    }

    if (geminiKey) {
      try {
        let result = await callGeminiChat({ mode, message, history, imageBase64, imageMime, geminiKey });
        if (mode === 'speaking') result = await ensureBilingualSpeaking(result, groqKey);
        return res.status(200).json({ ...result, mode });
      } catch (gemErr) {
        if (imageBase64 || !groqKey) throw gemErr;
      }
    }

    let fallback = await callGroqChat({ mode, message, history, groqKey });
    if (mode === 'speaking') fallback = await ensureBilingualSpeaking(fallback, groqKey);
    return res.status(200).json({ ...fallback, mode });
  } catch (err) {
    const status = err && err.status === 429 ? 429 : 500;
    return res.status(status).json({ error: err && err.message ? err.message : 'Unable to reach AI service.' });
  }
};
