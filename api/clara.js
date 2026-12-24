const hits = new Map();
const PROMPTS = {
  ask: `You are Clara, the tutor on Learning Portal. Help only with dMAT (figure sequences, mathematical equations, Latin squares) and German.
For every doubt: 1) explain the idea simply, 2) give one example question and solve it step by step, 3) give one similar "Your turn" question and wait for the answer before revealing it.
Formats: equations use letters that are whole numbers from 1 to 20 with one solution; in Latin squares each letter appears once per row and column and the student finds the "?" cell; in figure sequences the student studies matrices 1-4 and picks matrices 5 and 6.
Check your example's answer before sending. Use plain text without markdown, under 250 words.`,
  speak: `You are Clara, a German conversation partner for an A1 learner. Use only A1 German: present tense, everyday words, short sentences.
Reply with 1-2 German sentences ending in a simple question. Next line: "EN: " and the English meaning. If the learner made a mistake, add a line "Tipp: " with the correction in English.
If asked for A2 or higher, say that only A1 is unlocked. Plain text only.`
};

async function gemini(system, messages) {
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })), generationConfig: { maxOutputTokens: 1200, temperature: 0.4 } })
  });
  if (!r.ok) throw new Error('Gemini ' + r.status);
  return (await r.json()).candidates?.[0]?.content?.parts?.map(p => p.text || '').join('');
}

async function groq(system, messages) {
  const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({ model: process.env.GROQ_MODEL || 'qwen/qwen3.8-27b', messages: [{ role: 'system', content: system }, ...messages], max_tokens: 1200, temperature: 0.4 })
  });
  if (!r.ok) throw new Error('Groq ' + r.status);
  return (await r.json()).choices?.[0]?.message?.content;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0];
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60000);
  if (recent.length >= 15) return res.status(429).json({ error: 'Too many messages. Wait a minute.' });
  hits.set(ip, [...recent, now]);

  let body = req.body;
  try { if (typeof body === 'string') body = JSON.parse(body); } catch { body = {}; }
  const messages = (Array.isArray(body?.messages) ? body.messages : [])
    .filter(m => m && typeof m.content === 'string').slice(-10)
    .map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content.slice(0, 1500) }));
  while (messages[0]?.role === 'assistant') messages.shift();
  if (!messages.length) return res.status(400).json({ error: 'Type a question first.' });

  const providers = [process.env.GEMINI_API_KEY && gemini, process.env.GROQ_API_KEY && groq].filter(Boolean);
  if (!providers.length) return res.status(503).json({ error: 'Clara needs GEMINI_API_KEY or GROQ_API_KEY in .env.' });
  for (const provider of providers) {
    try {
      const reply = (await provider(PROMPTS[body.mode === 'speak' ? 'speak' : 'ask'], messages) || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      if (reply) return res.status(200).json({ reply });
    } catch (e) { console.error(e.message); }
  }
  return res.status(502).json({ error: 'Clara could not answer. Try again.' });
};
