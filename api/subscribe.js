// api/subscribe.js – Login-gated Weekly Email Subscription & 3x/Week Digest Cron (merged for 12-function Vercel Hobby limit)

const { sendSubscriptionConfirmEmail, sendWeeklyDigestEmail } = require('./_email');

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

const memorySubs = new Map();
const SUBSCRIBERS_INDEX_KEY = 'lp:subscribers:index';

const VIP_PERSONAL_EMAILS = {
  'kkishore@learningsportal.com': 'kishore22oct@gmail.com',
  'akaviyan@learningsportal.com': 'kaviyan5242@gmail.com',
  'sdharun@learningsportal.com': 'dharun1922006@gmail.com',
  'skumaresh@learningsportal.com': 'skumaresh200@gmail.com',
  'ssankara@learningsportal.com': 'ssnsankara2005@gmail.com'
};

function resolveDeliveryEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  return VIP_PERSONAL_EMAILS[clean] || clean;
}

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

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildLeaderboardHtml(subs) {
  if (!Array.isArray(subs) || subs.length === 0) return '';

  const categories = [
    { key: 'figure', label: 'Figure Sequences' },
    { key: 'math', label: 'Mathematic Equations' },
    { key: 'latin', label: 'Latin Squares' }
  ];
  const diffs = ['Easy', 'Medium', 'Hard', 'Simulation'];

  const clean = subs
    .filter(s => s && s.id && !String(s.id).startsWith('sub-live-'))
    .filter(s => {
      const dk = String(s.difficultyKey || '').toLowerCase();
      const df = String(s.difficulty || '').toLowerCase();
      return !dk.startsWith('sample') && !df.includes('free sample');
    })
    .map(s => {
      const total = Number(s.total || 20);
      const score = Number(s.score || 0);
      const pct = s.percentage !== undefined ? Number(s.percentage) : Math.round((score / Math.max(1, total)) * 100);
      const sec = Number(s.timeTakenSeconds ?? s.timeTakenSec ?? 99999);
      const rawText = `${s.subtest || ''} ${s.category || ''} ${s.difficulty || ''} ${s.difficultyKey || ''}`.toLowerCase();
      const catKey = rawText.includes('figure') ? 'figure'
        : (rawText.includes('equation') || rawText.includes('math')) ? 'math'
        : rawText.includes('latin') ? 'latin'
        : '';
      const diffLabel = diffs.find(d => rawText.includes(d.toLowerCase())) || '';
      return {
        catKey,
        diffLabel,
        name: String(s.candidateName || 'Learner').trim(),
        score,
        total,
        pct,
        sec,
        timeStr: String(s.timeTakenFormatted || (sec < 99999 ? `${Math.floor(sec / 60)}m ${sec % 60}s` : '—'))
      };
    })
    .filter(s => s.catKey && s.diffLabel);

  if (!clean.length) return '';

  const sections = categories.map(cat => {
    const rows = diffs.map(diff => {
      const matches = clean
        .filter(item => item.catKey === cat.key && item.diffLabel === diff)
        .sort((a, b) => (b.pct - a.pct) || (b.score - a.score) || (a.sec - b.sec));
      const top = matches[0];
      if (!top) {
        return `
        <tr>
          <td style="padding:7px 6px;border-bottom:1px solid #222226;width:82px;">
            <span style="display:inline-block;padding:2px 7px;border-radius:2px;background:#1d1d21;border:1px solid #2f2f35;color:#d4d4d8;font-size:10px;font-weight:700;text-transform:uppercase;">${diff}</span>
          </td>
          <td style="padding:7px 6px;border-bottom:1px solid #222226;color:#71717a;font-weight:600;font-size:12px;">
            —
          </td>
          <td style="padding:7px 6px;border-bottom:1px solid #222226;color:#71717a;font-weight:600;font-size:11.5px;text-align:right;white-space:nowrap;">
            No submissions yet
          </td>
        </tr>
      `;
      }
      return `
        <tr>
          <td style="padding:7px 6px;border-bottom:1px solid #222226;width:82px;">
            <span style="display:inline-block;padding:2px 7px;border-radius:2px;background:#1d1d21;border:1px solid #2f2f35;color:#d4d4d8;font-size:10px;font-weight:700;text-transform:uppercase;">${diff}</span>
          </td>
          <td style="padding:7px 6px;border-bottom:1px solid #222226;color:#ffffff;font-weight:700;font-size:12.5px;">
            <span style="color:#dc2b3a;font-weight:800;margin-right:5px;">#1</span>${escHtml(top.name)}
          </td>
          <td style="padding:7px 6px;border-bottom:1px solid #222226;color:#34d399;font-weight:800;font-size:12px;text-align:right;white-space:nowrap;">
            ${top.score}/${top.total} (${top.pct}%) <span style="color:#a1a1aa;font-weight:600;">· ${escHtml(top.timeStr)}</span>
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div style="margin-top:12px;">
        <div style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:11px;font-weight:800;color:#dc2b3a;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:4px;">${cat.label}</div>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
          ${rows}
        </table>
      </div>
    `;
  }).join('');

  if (!sections) return '';
  return `
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid #27272a;">
      <div style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:12px;font-weight:800;color:#ffffff;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:4px;">Top Performers Leaderboard</div>
      ${sections}
    </div>
  `;
}

const WEEKLY_TOPICS = [
  {
    subject: 'Can You Top the dMAT Leaderboard This Week? | Learning Portal',
    headline: 'Attend Now & Climb the Leaderboard',
    bodyHtml: '<p style="margin:0 0 10px 0;"><strong>Challenge:</strong> Attend 1 timed 20-question test today in Figure Sequences, Mathematic Equations, or Latin Squares and beat the fastest scores on the leaderboard!</p><p style="margin:0;"><strong>German A1:</strong> <em>der Termin</em> (appointment), <em>pünktlich</em> (on time), <em>vorbereiten</em> (to prepare).</p>',
    ctaLabel: 'Start Your Test Now',
    ctaPath: '/dmat'
  },
  {
    subject: '25-Min dMAT Pacing + German Articles Tip | Learning Portal',
    headline: 'Speed Up Your 25-Minute dMAT Modules',
    bodyHtml: '<p style="margin:0 0 10px 0;"><strong>Exam Pacing:</strong> Aim for 60–70 seconds per question in Equations &amp; Latin Squares so you keep 3 full minutes at the end to review flagged items.</p><p style="margin:0;"><strong>German A1 Tip:</strong> Nouns ending in <em>-ung, -heit, -keit, -schaft</em> are almost always feminine (<strong>die</strong>).</p>',
    ctaLabel: 'Open Full Timed Simulation',
    ctaPath: '/official_exam'
  },
  {
    subject: 'Latin Square Elimination + Weekend A1 Challenge | Learning Portal',
    headline: 'Weekend Drill: 5×5 Latin Squares & A1 Practice',
    bodyHtml: '<p style="margin:0 0 10px 0;"><strong>Latin Squares:</strong> Start with the row or column that already has 3–4 letters filled, then cross-check intersecting rows to lock the target cell.</p><p style="margin:0;"><strong>German A1:</strong> Complete 2 short Practice drills this weekend to keep your study streak alive!</p>',
    ctaLabel: 'Open German A1 Practice',
    ctaPath: '/practice'
  }
];

async function handleDigest(req, res, body) {
  const isVercelCron = Boolean(req.headers && req.headers['x-vercel-cron']);
  const adminSecret = process.env.ADMIN_SECRET || process.env.CRON_SECRET || '';
  const authHeader = String((req.headers && req.headers.authorization) || '');
  if (!isVercelCron && adminSecret && authHeader !== `Bearer ${adminSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const emails = (await kvCommand(['SMEMBERS', SUBSCRIBERS_INDEX_KEY])) || [];
  if (!Array.isArray(emails) || emails.length === 0) {
    return res.status(200).json({ ok: true, sentCount: 0, message: 'No active subscribers yet.' });
  }

  const siteUrl = (process.env.SITE_URL || 'https://www.learningsportal.com').replace(/\/+$/, '');
  const topicIndex = Math.floor(Date.now() / (1000 * 60 * 60 * 24)) % WEEKLY_TOPICS.length;
  const topic = WEEKLY_TOPICS[topicIndex];

  const subject = body.subject || topic.subject;
  const headline = body.headline || topic.headline;
  const rawSubs = await kvCommand(['GET', 'lp:dmat:submissions']);
  let subsList = [];
  if (rawSubs) {
    try { subsList = typeof rawSubs === 'string' ? JSON.parse(rawSubs) : rawSubs; } catch (e) {}
  }
  try {
    const ntfyRes = await fetch('https://ntfy.sh/dmat_deutsch_master_prep_2026_v5/json?poll=1');
    if (ntfyRes.ok) {
      const txt = await ntfyRes.text();
      const byId = new Map();
      const deleted = new Set();
      (Array.isArray(subsList) ? subsList : []).forEach(s => { if (s && s.id) byId.set(s.id, s); });
      txt.trim().split('\n').filter(Boolean).forEach(line => {
        try {
          const ev = JSON.parse(line);
          if (!ev || !ev.message) return;
          const p = JSON.parse(ev.message);
          if (p && p.__delete__ && p.id) {
            deleted.add(p.id);
            byId.delete(p.id);
          } else if (p && p.id && !deleted.has(p.id)) {
            byId.set(p.id, p);
          }
        } catch (e) {}
      });
      subsList = Array.from(byId.values());
    }
  } catch (e) {}
  const leaderboardHtml = body.includeLeaderboard === false ? '' : buildLeaderboardHtml(subsList);
  const bodyHtml = (body.bodyHtml || topic.bodyHtml) + leaderboardHtml;
  const ctaLabel = body.ctaLabel || topic.ctaLabel;
  const ctaUrl = body.ctaUrl || `${siteUrl}${topic.ctaPath}`;

  let sentCount = 0;
  for (const email of emails) {
    try {
      const rec = (await getSubscription(email)) || { email };
      if (rec.status === 'unsubscribed') continue;
      const r = await sendWeeklyDigestEmail({
        toEmail: resolveDeliveryEmail(email),
        fullName: rec.name || 'Learner',
        subject,
        headline,
        bodyHtml,
        ctaLabel,
        ctaUrl
      });
      if (r && r.sent) sentCount++;
    } catch (e) {
      console.error('[/api/subscribe digest] Failed for', email, e.message);
    }
  }

  return res.status(200).json({ ok: true, sentCount, totalSubscribers: emails.length });
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const body = parseBody(req.body);
  const isDigest = Boolean(
    (req.headers && req.headers['x-vercel-cron']) ||
    (req.query && req.query.digest === '1') ||
    (body && body.action === 'send_digest')
  );
  if (isDigest) {
    return handleDigest(req, res, body);
  }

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
        toEmail: resolveDeliveryEmail(email),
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
      ? 'You are already subscribed to weekly study updates.'
      : 'Subscribed! Confirmation email sent to your inbox.'
  });
};
