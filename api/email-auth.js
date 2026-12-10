// api/email-auth.js – Email Signup with 6-digit OTP verification & Password Login (Upstash KV + memory fallback)

const crypto = require('crypto');
const { sendOtpEmail } = require('./_email');

const memoryStore = new Map();

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

async function kvGet(key) {
  const kv = getKvConfig();
  if (!kv) {
    const entry = memoryStore.get(key);
    if (!entry) return null;
    if (entry.exp && Date.now() > entry.exp) { memoryStore.delete(key); return null; }
    return entry.val;
  }
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['GET', key])
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.result) return null;
    return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
  } catch (e) {
    return null;
  }
}

async function kvSet(key, value, ttlSeconds) {
  memoryStore.set(key, { val: value, exp: ttlSeconds ? Date.now() + ttlSeconds * 1000 : 0 });
  const kv = getKvConfig();
  if (!kv) return false;
  try {
    const cmd = ttlSeconds
      ? ['SET', key, JSON.stringify(value), 'EX', String(ttlSeconds)]
      : ['SET', key, JSON.stringify(value)];
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmd)
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

async function kvDel(key) {
  memoryStore.delete(key);
  const kv = getKvConfig();
  if (!kv) return;
  try {
    await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['DEL', key])
    });
  } catch (e) {}
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  const actualBuf = crypto.scryptSync(String(password), salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  return actualBuf.length === expectedBuf.length && crypto.timingSafeEqual(actualBuf, expectedBuf);
}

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

  const body = parseBody(req.body);
  const action = String(body.action || '').trim();
  const rawEmail = String(body.email || '').trim();
  const email = rawEmail.toLowerCase();

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  if (action === 'send_otp') {
    if (email.endsWith('@learningsportal.com')) {
      return res.status(403).json({ error: '@learningsportal.com accounts are reserved. Please use Log in.' });
    }
    const name = String(body.name || '').trim();
    const password = String(body.password || '');
    if (!name) return res.status(400).json({ error: 'Please enter your full name.' });
    if (
      password.length < 8 ||
      !/[A-Z]/.test(password) ||
      !/[0-9]/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters with 1 uppercase letter, 1 number, and 1 special character.'
      });
    }

    const existingUser = await kvGet(`user:${email}`);
    if (existingUser) {
      return res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const passwordHash = hashPassword(password);
    await kvSet(`otp:${email}`, {
      otp,
      name,
      email,
      passwordHash,
      expiresAt: Date.now() + 3 * 60 * 1000
    }, 180);

    try {
      const mailRes = await sendOtpEmail({ toEmail: email, fullName: name, otp });
      if (!mailRes || !mailRes.sent) {
        return res.status(500).json({ error: (mailRes && mailRes.error) || 'Failed to send verification OTP email.' });
      }
      return res.status(200).json({ success: true, expiresInSeconds: 180, message: `6-digit verification code sent to ${email}` });
    } catch (err) {
      return res.status(500).json({ error: err && err.message ? err.message : 'Unable to send OTP email.' });
    }
  }

  if (action === 'verify_otp') {
    const otp = String(body.otp || '').trim();
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    }
    const pending = await kvGet(`otp:${email}`);
    if (!pending) {
      return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    }
    if (Date.now() > pending.expiresAt) {
      await kvDel(`otp:${email}`);
      return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    }
    if (pending.otp !== otp) {
      return res.status(400).json({ error: 'Invalid verification code. Please check and try again.' });
    }

    const avatar = await kvGet(`avatar:${email}`);
    const userRecord = {
      name: pending.name,
      email: pending.email,
      passwordHash: pending.passwordHash,
      picture: (avatar && avatar.picture) || '',
      verified: true,
      createdAt: new Date().toISOString()
    };
    await kvSet(`user:${email}`, userRecord);
    await kvDel(`otp:${email}`);

    return res.status(200).json({
      success: true,
      user: { name: userRecord.name, email: userRecord.email, picture: userRecord.picture || '', provider: 'email' }
    });
  }

  if (action === 'save_avatar') {
    const picture = String(body.picture || '').trim();
    if (picture) {
      await kvSet(`avatar:${email}`, { picture, updatedAt: new Date().toISOString() });
      const existingUser = await kvGet(`user:${email}`);
      if (existingUser) {
        existingUser.picture = picture;
        await kvSet(`user:${email}`, existingUser);
      }
    }
    return res.status(200).json({ ok: true });
  }

  if (action === 'login') {
    const password = String(body.password || '');
    if (!password) return res.status(400).json({ error: 'Please enter your password.' });

    const userRecord = await kvGet(`user:${email}`);
    if (!userRecord || !verifyPassword(password, userRecord.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email ID or password.' });
    }
    const avatar = await kvGet(`avatar:${email}`);
    const picture = userRecord.picture || (avatar && avatar.picture) || '';

    return res.status(200).json({
      success: true,
      user: { name: userRecord.name, email: userRecord.email, picture, provider: 'email' }
    });
  }

  if (action === 'forgot_send_otp') {
    if (email.endsWith('@learningsportal.com')) {
      return res.status(403).json({ error: 'Password reset is not available for reserved @learningsportal.com accounts.' });
    }
    const existingUser = await kvGet(`user:${email}`);
    if (!existingUser) {
      return res.status(404).json({ error: 'No account found with this email. Please sign up first.' });
    }
    const otp = String(crypto.randomInt(100000, 999999));
    await kvSet(`reset_otp:${email}`, {
      otp,
      email,
      expiresAt: Date.now() + 3 * 60 * 1000
    }, 180);

    try {
      const mailRes = await sendOtpEmail({ toEmail: email, fullName: existingUser.name || 'Learner', otp });
      if (!mailRes || !mailRes.sent) {
        return res.status(500).json({ error: (mailRes && mailRes.error) || 'Failed to send verification OTP.' });
      }
      return res.status(200).json({ success: true, expiresInSeconds: 180, message: `6-digit reset OTP sent to ${email}` });
    } catch (err) {
      return res.status(500).json({ error: err && err.message ? err.message : 'Unable to send OTP email.' });
    }
  }

  if (action === 'forgot_verify_otp') {
    const otp = String(body.otp || '').trim();
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    }
    const pending = await kvGet(`reset_otp:${email}`);
    if (!pending || Date.now() > pending.expiresAt) {
      await kvDel(`reset_otp:${email}`);
      return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    }
    if (pending.otp !== otp) {
      return res.status(400).json({ error: 'Invalid verification code. Please check and try again.' });
    }
    pending.verified = true;
    await kvSet(`reset_otp:${email}`, pending, 300);
    return res.status(200).json({ success: true, verified: true });
  }

  if (action === 'forgot_reset') {
    const otp = String(body.otp || '').trim();
    const newPassword = String(body.newPassword || '');
    if (!/^\d{6}$/.test(otp)) {
      return res.status(400).json({ error: 'Please enter the 6-digit verification code.' });
    }
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword) ||
      !/[^A-Za-z0-9]/.test(newPassword)
    ) {
      return res.status(400).json({
        error: 'Password must be at least 8 characters with 1 uppercase letter, 1 number, and 1 special character.'
      });
    }
    const pending = await kvGet(`reset_otp:${email}`);
    if (!pending || Date.now() > pending.expiresAt) {
      await kvDel(`reset_otp:${email}`);
      return res.status(400).json({ error: 'Verification code expired. Please request a new code.' });
    }
    if (pending.otp !== otp) {
      return res.status(400).json({ error: 'Invalid verification code. Please check and try again.' });
    }
    const userRecord = await kvGet(`user:${email}`);
    if (!userRecord) {
      return res.status(404).json({ error: 'Account not found.' });
    }
    userRecord.passwordHash = hashPassword(newPassword);
    userRecord.updatedAt = new Date().toISOString();
    await kvSet(`user:${email}`, userRecord);
    await kvDel(`reset_otp:${email}`);

    const avatar = await kvGet(`avatar:${email}`);
    const picture = userRecord.picture || (avatar && avatar.picture) || '';
    return res.status(200).json({
      success: true,
      user: { name: userRecord.name, email: userRecord.email, picture, provider: 'email' }
    });
  }

  return res.status(400).json({ error: 'Invalid action.' });
};
