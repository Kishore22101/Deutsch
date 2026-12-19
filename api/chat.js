// api/chat.js – Free AI Tutor Backend (Google Gemini) for dMAT Doubts, German Doubts & German Speaking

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
Have a natural, encouraging spoken conversation with the student in simple German (A1/A2 level).
Rules:
1. Reply in 1–3 short, natural German sentences so it sounds great when read aloud.
2. If the student made a grammar or word-order mistake, gently add a short section at the end:
   [Tip: <brief English correction or hint>]
3. Keep the conversation moving by ending with a simple German question.`
};

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const apiKey = process.env.GEMINI_API_KEY || '';
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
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
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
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
      const errMsg = (data && data.error && data.error.message) || 'Gemini API request failed.';
      return res.status(r.status === 429 ? 429 : 500).json({ error: errMsg });
    }

    const parts = (data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [];
    const reply = parts.map(p => p.text || '').join('').trim();
    if (!reply) {
      return res.status(500).json({ error: 'No response generated. Please try rephrasing.' });
    }

    return res.status(200).json({ reply, mode, model });
  } catch (err) {
    return res.status(500).json({ error: err && err.message ? err.message : 'Unable to reach AI service.' });
  }
};
