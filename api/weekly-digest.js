// api/weekly-digest.js – Automated 2–3x Weekly Study Digest (Mon/Wed/Fri Cron or Manual Trigger)

const { sendWeeklyDigestEmail } = require('./_email');

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

const WEEKLY_TOPICS = [
  {
    subject: 'dMAT Figure Sequences Trick + 3 German Words | Learning Portal',
    headline: 'Master Figure Sequences + 3 German Essentials',
    bodyHtml: '<p style="margin:0 0 10px 0;"><strong>dMAT Tip:</strong> In Figure Sequences, track <em>one</em> element at a time (e.g. only the corner dot rotation) before checking the outer shape — it cuts solving time in half.</p><p style="margin:0;"><strong>German A1:</strong> <em>der Termin</em> (appointment), <em>pünktlich</em> (on time), <em>vorbereiten</em> (to prepare).</p>',
    ctaLabel: 'Practise Figure Sequences',
    ctaPath: '/figures'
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

async function kvCommand(cmdArray) {
  const kv = getKvConfig();
  if (!kv) return null;
  const res = await fetch(kv.url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmdArray)
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data ? data.result : null;
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const isVercelCron = Boolean(req.headers['x-vercel-cron']);
  const adminSecret = process.env.ADMIN_SECRET || process.env.CRON_SECRET || '';
  const authHeader = String(req.headers.authorization || '');
  if (!isVercelCron && adminSecret && authHeader !== `Bearer ${adminSecret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const emails = (await kvCommand(['SMEMBERS', 'lp:subscribers:index'])) || [];
  if (!Array.isArray(emails) || emails.length === 0) {
    return res.status(200).json({ ok: true, sentCount: 0, message: 'No active subscribers yet.' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const siteUrl = (process.env.SITE_URL || 'https://www.learningsportal.com').replace(/\/+$/, '');
  const topicIndex = Math.floor(Date.now() / (1000 * 60 * 60 * 24)) % WEEKLY_TOPICS.length;
  const topic = WEEKLY_TOPICS[topicIndex];

  const subject = body.subject || topic.subject;
  const headline = body.headline || topic.headline;
  const bodyHtml = body.bodyHtml || topic.bodyHtml;
  const ctaLabel = body.ctaLabel || topic.ctaLabel;
  const ctaUrl = body.ctaUrl || `${siteUrl}${topic.ctaPath}`;

  let sentCount = 0;
  for (const email of emails) {
    try {
      const raw = await kvCommand(['GET', `lp:sub:${email}`]);
      const rec = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : { email };
      if (rec.status === 'unsubscribed') continue;
      const r = await sendWeeklyDigestEmail({
        toEmail: email,
        fullName: rec.name || 'Learner',
        subject,
        headline,
        bodyHtml,
        ctaLabel,
        ctaUrl
      });
      if (r && r.sent) sentCount++;
    } catch (e) {
      console.error('[/api/weekly-digest] Failed for', email, e.message);
    }
  }

  return res.status(200).json({ ok: true, sentCount, totalSubscribers: emails.length });
};
