// api/transcribe.js – Speech-to-Text via Groq Whisper (whisper-large-v3-turbo)

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch (e) { return {}; }
  }
  return body;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const groqKey = process.env.GROQ_API_KEY || '';
  if (!groqKey) {
    return res.status(500).json({ error: 'GROQ_API_KEY is not configured on the server.' });
  }

  const body = parseBody(req.body);
  const audioBase64 = String(body.audioBase64 || '').trim();
  const audioMime = String(body.audioMime || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const language = String(body.language || 'de').trim().slice(0, 2);

  if (!audioBase64) {
    return res.status(400).json({ error: 'No audio data received.' });
  }

  try {
    const cleanB64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanB64, 'base64');
    if (!buffer.length) {
      return res.status(400).json({ error: 'Audio data is empty.' });
    }

    const ext = audioMime.includes('mp4') ? 'm4a'
      : audioMime.includes('ogg') ? 'ogg'
      : audioMime.includes('wav') ? 'wav'
      : audioMime.includes('mpeg') ? 'mp3'
      : 'webm';

    const form = new FormData();
    form.append('file', new Blob([buffer], { type: audioMime }), `speech.${ext}`);
    form.append('model', process.env.GROQ_WHISPER_MODEL || 'whisper-large-v3-turbo');
    if (language) form.append('language', language);
    form.append('response_format', 'json');

    const r = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${groqKey}` },
      body: form
    });

    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const errMsg = (data && data.error && data.error.message) || 'Groq transcription failed.';
      return res.status(r.status === 429 ? 429 : 500).json({ error: errMsg });
    }

    return res.status(200).json({
      text: String(data.text || '').trim(),
      language,
      provider: 'groq-whisper'
    });
  } catch (err) {
    return res.status(500).json({ error: err && err.message ? err.message : 'Unable to transcribe audio.' });
  }
};
