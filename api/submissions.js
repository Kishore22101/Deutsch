// api/submissions.js – Vercel Serverless Function for candidate submissions (Upstash KV + memory fallback)

let cachedSubmissions = [];
let deletedIds = [];

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

async function kvGetJson(key, fallback) {
  const kv = getKvConfig();
  if (!kv) return fallback;
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['GET', key])
    });
    if (!res.ok) return fallback;
    const data = await res.json();
    if (!data || !data.result) return fallback;
    return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
  } catch (e) {
    return fallback;
  }
}

async function kvSetJson(key, val) {
  const kv = getKvConfig();
  if (!kv) return;
  try {
    await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', key, JSON.stringify(val)])
    });
  } catch (e) {}
}

module.exports = async function handler(req, res) {
  // Set CORS headers so any device / origin can post and read
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  cachedSubmissions = await kvGetJson('lp:dmat:submissions', cachedSubmissions);
  deletedIds = await kvGetJson('lp:dmat:deleted_ids', deletedIds);

  if (req.method === 'DELETE') {
    const delId = (req.query && req.query.id) || (req.body && req.body.id);
    if (delId) {
      cachedSubmissions = cachedSubmissions.filter(s => s.id !== delId);
      if (!deletedIds.includes(delId)) deletedIds.push(delId);
      await kvSetJson('lp:dmat:submissions', cachedSubmissions);
      await kvSetJson('lp:dmat:deleted_ids', deletedIds);
    }
    return res.status(200).json({ success: true, deletedIds });
  }

  if (req.method === 'POST') {
    try {
      let body = req.body;
      if (typeof body === 'string') {
        body = JSON.parse(body);
      }
      if (body && body.__delete__ && body.id) {
        cachedSubmissions = cachedSubmissions.filter(s => s.id !== body.id);
        if (!deletedIds.includes(body.id)) deletedIds.push(body.id);
        await kvSetJson('lp:dmat:submissions', cachedSubmissions);
        await kvSetJson('lp:dmat:deleted_ids', deletedIds);
        return res.status(200).json({ success: true, deleted: body.id });
      }
      if (body && typeof body === 'object' && !Array.isArray(body) && typeof body.id === 'string' && body.id.trim()) {
        const cleanId = body.id.trim();
        const normalized = Object.assign({}, body, { id: cleanId });
        if (typeof normalized.candidateEmail === 'string') {
          normalized.candidateEmail = normalized.candidateEmail.trim().toLowerCase();
        }
        deletedIds = deletedIds.filter(id => id !== cleanId);
        cachedSubmissions = cachedSubmissions.filter(s => s.id !== cleanId);
        cachedSubmissions.unshift(normalized);
        if (cachedSubmissions.length > 500) cachedSubmissions = cachedSubmissions.slice(0, 500);
        await kvSetJson('lp:dmat:submissions', cachedSubmissions);
        await kvSetJson('lp:dmat:deleted_ids', deletedIds);
      }
      return res.status(200).json({ success: true, count: cachedSubmissions.length });
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
  }

  // GET — optionally scoped to a single user email when ?email= is supplied
  const emailFilter = String((req.query && req.query.email) || '').trim().toLowerCase();
  const visible = emailFilter
    ? cachedSubmissions.filter(s => {
        const subEmail = String((s && (s.candidateEmail || s.userEmail || s.email)) || '').trim().toLowerCase();
        return subEmail === emailFilter;
      })
    : cachedSubmissions;
  return res.status(200).json({ submissions: visible, deletedIds });
};
