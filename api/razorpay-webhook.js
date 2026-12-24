// api/razorpay-webhook.js – Server-to-server Razorpay webhook backup (handles UPI drop-offs & offline sends)

const crypto = require('crypto');
const { sendPurchaseConfirmationEmail, getCourseUrl } = require('./_email');
const { getPriceRupeesForItem } = require('./_pricing');
const ordersHandler = require('./orders');

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch (e) { return {}; }
  }
  return body;
}

function inferItemKeyFromTitle(title) {
  const t = String(title || '').toLowerCase();
  if (t.includes('official')) return 'official:exam';
  const mod = t.includes('figure') ? 'figures' : t.includes('math') ? 'math' : t.includes('latin') ? 'latin' : '';
  if (!mod) return 'dmat_all';
  if (t.includes('easy')) return `${mod}:easy`;
  if (t.includes('medium')) return `${mod}:medium`;
  if (t.includes('hard')) return `${mod}:hard`;
  if (t.includes('simulation')) return `${mod}:simulation`;
  return 'dmat_all';
}

async function verifyCapturedPaymentViaApi(paymentId) {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret || !paymentId) return null;
  try {
    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: `Basic ${authToken}` }
    });
    if (!res.ok) return null;
    return await res.json().catch(() => null);
  } catch (e) {
    return null;
  }
}

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const rawText = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
  const payload = parseBody(req.body);

  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  const sigHeader = String(req.headers['x-razorpay-signature'] || '').trim();
  if (webhookSecret && sigHeader) {
    const expected = crypto.createHmac('sha256', webhookSecret).update(rawText).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(sigHeader, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(400).json({ error: 'Invalid webhook signature' });
    }
  }

  const event = String(payload.event || '');
  if (event !== 'payment.captured' && event !== 'order.paid') {
    return res.status(200).json({ ok: true, ignored: event });
  }

  const entity = payload.payload && payload.payload.payment && payload.payload.payment.entity;
  if (!entity || !entity.id) {
    return res.status(200).json({ ok: true, ignored: 'no_payment_entity' });
  }

  // Always confirm live captured status directly from Razorpay API
  const verifiedPayment = await verifyCapturedPaymentViaApi(entity.id);
  if (!verifiedPayment || verifiedPayment.status !== 'captured') {
    return res.status(200).json({ ok: true, ignored: 'not_captured' });
  }

  const notes = (verifiedPayment.notes && typeof verifiedPayment.notes === 'object' && !Array.isArray(verifiedPayment.notes))
    ? verifiedPayment.notes
    : {};
  const email = String(notes.email || verifiedPayment.email || '').trim().toLowerCase();
  if (!email) {
    return res.status(200).json({ ok: true, ignored: 'no_email' });
  }

  const name = String(notes.name || email.split('@')[0]).trim();
  const title = String(notes.title || (verifiedPayment.description || 'dMAT Module').replace(/\s*\(Lifetime Access\)/i, '')).trim();
  const itemKey = String(notes.itemKey || inferItemKeyFromTitle(title)).trim();
  const fallbackRupees = getPriceRupeesForItem(itemKey) || 29;
  const amount = Math.round(Number(verifiedPayment.amount || (fallbackRupees * 100)) / 100);
  const paymentId = verifiedPayment.id;
  const orderId = verifiedPayment.order_id || '';
  const purchaseId = `PUR-${paymentId.replace(/^pay_/, '').toUpperCase()}`;
  const paymentMethod = verifiedPayment.method || '';

  const d = verifiedPayment.created_at ? new Date(verifiedPayment.created_at * 1000) : new Date();
  const purchaseDate = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', year: 'numeric', month: 'short', day: '2-digit' });
  const purchaseTime = d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true }) + ' IST';

  const emailRes = await sendPurchaseConfirmationEmail({
    customerName: name,
    customerEmail: email,
    productName: title,
    itemKey,
    purchaseId,
    orderId,
    paymentId,
    amountFormatted: `₹${amount}`,
    purchaseDate,
    purchaseTime,
    paymentMethod,
    courseUrl: getCourseUrl(itemKey, process.env.SITE_URL)
  });

  // Save order in Upstash KV if not already saved
  const noopRes = { setHeader() {}, status() { return this; }, json() { return this; }, end() { return this; } };
  await ordersHandler({
    method: 'POST',
    body: {
      email,
      name,
      paymentRef: paymentId,
      orderId,
      purchaseId,
      paymentMethod,
      emailSent: !!(emailRes && emailRes.sent),
      emailSentAt: (emailRes && emailRes.sentAt) || '',
      itemKey,
      title,
      amount
    }
  }, noopRes);

  return res.status(200).json({ ok: true, paymentId, emailSent: !!(emailRes && emailRes.sent) });
};
