// api/subscribe.js – Login-gated Weekly Email Subscription API (Upstash KV + Confirmation Email)

const { sendSubscriptionConfirmEmail } = require('./_email');

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

const memorySubs = new Map();
const SUBSCRIBERS_INDEX_KEY = 'lp:subscribers:index';

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch (e) { return {}; }
  }
  return body;
}

async function kvCommand(cmdArray) {
  const kv = getKvConfig();
  if (!kv) return null;
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmdArray)
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data ? data.result : null;
  } catch (e) {
    return null;
  }
}

async function getSubscription(email) {
  const key = `lp:sub:${email}`;
  const raw = await kvCommand(['GET', key]);
  if (raw) {
    try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) {}
  }
  return memorySubs.get(email) || null;
}

async function saveSubscription(record) {
  const email = record.email;
  memorySubs.set(email, record);
  await kvCommand(['SET', `lp:sub:${email}`, JSON.stringify(record)]);
  if (record.status === 'active') {
    await kvCommand(['SADD', SUBSCRIBERS_INDEX_KEY, email]);
  } else {
    await kvCommand(['SREM', SUBSCRIBERS_INDEX_KEY, email]);
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'GET') {
    const email = String((req.query && req.query.email) || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Valid email is required.' });
    }
    const rec = await getSubscription(email);
    const subscribed = Boolean(rec && rec.status === 'active');
    return res.status(200).json({
      subscribed,
      frequency: (rec && rec.frequency) || '2-3x_weekly',
      subscribedAt: (rec && rec.subscribedAt) || null
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = parseBody(req.body);
  const email = String(body.email || '').trim().toLowerCase();
  const fullName = String(body.name || '').trim();
  const action = body.action === 'unsubscribe' ? 'unsubscribe' : 'subscribe';
  const isLoggedIn = body.loggedIn !== false;

  if (!isLoggedIn) {
    return res.status(401).json({ error: 'Please sign in to subscribe.' });
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'A valid signed-in email address is required.' });
  }

  const existing = await getSubscription(email);

  if (action === 'unsubscribe') {
    const nextRec = {
      email,
      name: fullName || (existing && existing.name) || '',
      frequency: '2-3x_weekly',
      status: 'unsubscribed',
      subscribedAt: (existing && existing.subscribedAt) || null,
      updatedAt: new Date().toISOString()
    };
    await saveSubscription(nextRec);
    return res.status(200).json({
      ok: true,
      subscribed: false,
      message: 'You have been unsubscribed from weekly updates.'
    });
  }

  const alreadyActive = Boolean(existing && existing.status === 'active');
  const nowIso = new Date().toISOString();
  const nextRec = {
    email,
    name: fullName || (existing && existing.name) || '',
    frequency: '2-3x_weekly',
    status: 'active',
    subscribedAt: (existing && existing.subscribedAt) || nowIso,
    updatedAt: nowIso
  };
  await saveSubscription(nextRec);

  let emailSent = false;
  if (!alreadyActive) {
    try {
      const mailRes = await sendSubscriptionConfirmEmail({
        toEmail: email,
        fullName: nextRec.name
      });
      emailSent = Boolean(mailRes && mailRes.sent);
    } catch (e) {
      console.error('[/api/subscribe] Confirmation email error:', e.message);
    }
  }

  return res.status(200).json({
    ok: true,
    subscribed: true,
    alreadySubscribed: alreadyActive,
    emailSent,
    subscribedAt: nextRec.subscribedAt,
    message: alreadyActive
      ? 'You are already subscribed to weekly updates (2–3×/week).'
      : 'Subscribed! Confirmation email sent to your inbox.'
  });
};
