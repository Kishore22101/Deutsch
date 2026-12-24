// api/weekly-digest.js – Automated 2–3x Weekly Study Digest (Mon/Wed/Fri Cron or Manual Trigger)

const { sendWeeklyDigestEmail } = require('./_email');

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildLeaderboardHtml(subs) {
  if (!Array.isArray(subs) || subs.length === 0) return '';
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
      return {
        name: String(s.candidateName || 'Learner').trim(),
        test: String(s.difficulty || 'dMAT Test').trim(),
        score,
        total,
        pct,
        sec,
        timeStr: String(s.timeTakenFormatted || (sec < 99999 ? `${Math.floor(sec / 60)}m ${sec % 60}s` : '—'))
      };
    })
    .sort((a, b) => (b.pct - a.pct) || (b.score - a.score) || (a.sec - b.sec))
    .slice(0, 5);

  if (!clean.length) return '';

  const rows = clean.map((r, i) => `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid #27272a;color:${i === 0 ? '#dc2b3a' : '#a1a1aa'};font-weight:800;font-size:12px;">#${i + 1}</td>
      <td style="padding:8px 6px;border-bottom:1px solid #27272a;color:#ffffff;font-weight:700;font-size:12.5px;">${escHtml(r.name)}<div style="font-size:10.5px;color:#a1a1aa;font-weight:500;">${escHtml(r.test)}</div></td>
      <td style="padding:8px 6px;border-bottom:1px solid #27272a;color:#34d399;font-weight:800;font-size:12.5px;text-align:right;white-space:nowrap;">${r.score}/${r.total} (${r.pct}%)<div style="font-size:10.5px;color:#d4d4d8;font-weight:500;">${escHtml(r.timeStr)}</div></td>
    </tr>
  `).join('');

  return `
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid #27272a;">
      <div style="font-family:'Archivo',Impact,'Arial Black',sans-serif;font-size:11.5px;font-weight:800;color:#ffffff;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:8px;">Top Performers Leaderboard</div>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
        ${rows}
      </table>
    </div>
  `;
}

const WEEKLY_TOPICS = [
  {
    subject: 'Can You Top the dMAT Leaderboard This Week? | Learning Portal',
    headline: 'Attend Now & Climb the Leaderboard',
    bodyHtml: '<p style="margin:0 0 10px 0;"><strong>Challenge:</strong> Attend 1 timed 20-question test today in Figure Sequences, Mathematical Equations, or Latin Squares and beat the fastest scores on the leaderboard!</p><p style="margin:0;"><strong>German A1:</strong> <em>der Termin</em> (appointment), <em>pünktlich</em> (on time), <em>vorbereiten</em> (to prepare).</p>',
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
  const rawSubs = await kvCommand(['GET', 'lp:dmat:submissions']);
  let subsList = [];
  if (rawSubs) {
    try { subsList = typeof rawSubs === 'string' ? JSON.parse(rawSubs) : rawSubs; } catch (e) {}
  }
  const leaderboardHtml = body.includeLeaderboard === false ? '' : buildLeaderboardHtml(subsList);
  const bodyHtml = (body.bodyHtml || topic.bodyHtml) + leaderboardHtml;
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
