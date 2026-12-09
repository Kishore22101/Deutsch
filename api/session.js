// api/session.js – Single active device session per email (Upstash Redis / Vercel KV + in-memory fallback)

const memorySessions = new Map();

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

async function kvGetSession(key) {
  const kv = getKvConfig();
  if (!kv) return memorySessions.get(key) || '';
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['GET', key])
    });
    if (!res.ok) return memorySessions.get(key) || '';
    const data = await res.json();
    return (data && typeof data.result === 'string') ? data.result : '';
  } catch (e) {
    return memorySessions.get(key) || '';
  }
}

async function kvSetSession(key, sessionId) {
  memorySessions.set(key, sessionId);
  const kv = getKvConfig();
  if (!kv) return false;
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', key, sessionId])
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    const email = String((req.query && req.query.email) || '').trim().toLowerCase();
    const sessionId = String((req.query && req.query.sessionId) || '').trim();
    if (!email || !sessionId) return res.status(200).json({ valid: true });
    const activeId = await kvGetSession(`session:${email}`);
    const valid = !activeId || activeId === sessionId;
    return res.status(200).json({ valid, reason: valid ? '' : 'logged_in_elsewhere' });
  }

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch (e) { body = {}; }
    }
    const email = String((body && body.email) || '').trim().toLowerCase();
    const sessionId = String((body && body.sessionId) || '').trim();
    const action = String((body && body.action) || 'register').trim();

    if (!email || !sessionId) return res.status(400).json({ error: 'email and sessionId are required' });

    const key = `session:${email}`;
    if (action === 'register') {
      await kvSetSession(key, sessionId);
      return res.status(200).json({ ok: true, valid: true, sessionId });
    }

    const activeId = await kvGetSession(key);
    const valid = !activeId || activeId === sessionId;
    return res.status(200).json({ valid, reason: valid ? '' : 'logged_in_elsewhere' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
