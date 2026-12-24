// api/verify-payment.js – Verify Razorpay signature, check payment status, and trigger purchase email

const crypto = require('crypto');
const { sendPurchaseConfirmationEmail, getCourseUrl } = require('./_email');
const { getPriceRupeesForItem } = require('./_pricing');

function parseBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try { return JSON.parse(body); } catch (e) { return {}; }
  }
  return body;
}

async function fetchRazorpayPaymentDetails(paymentId) {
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
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keySecret) {
    return res.status(401).json({ verified: false, error: 'Razorpay secret is not configured on the server.' });
  }

  const body = parseBody(req.body);
  const orderId = String(body.razorpay_order_id || '').trim();
  const paymentId = String(body.razorpay_payment_id || '').trim();
  const signature = String(body.razorpay_signature || '').trim();

  if (!orderId || !paymentId || !signature) {
    return res.status(400).json({
      verified: false,
      error: 'Missing required payment verification fields (razorpay_order_id, razorpay_payment_id, razorpay_signature).'
    });
  }

  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const actualBuf = Buffer.from(signature, 'utf8');
  const isValid = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);

  if (!isValid) {
    return res.status(400).json({
      verified: false,
      error: 'Invalid payment signature. Verification failed.'
    });
  }

  // Fetch Razorpay payment metadata (method & status) if available
  const rzpPayment = await fetchRazorpayPaymentDetails(paymentId);
  if (rzpPayment && (rzpPayment.status === 'failed' || rzpPayment.status === 'created')) {
    return res.status(400).json({
      verified: false,
      error: `Payment is ${rzpPayment.status}. Confirmation email not sent.`
    });
  }

  const now = new Date();
  const purchaseDate = now.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: 'short',
    day: '2-digit'
  });
  const purchaseTime = now.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  }) + ' IST';

  const itemKey = String(body.itemKey || '').trim();
  const catalogRupees = getPriceRupeesForItem(itemKey);
  const amountRupees = rzpPayment && rzpPayment.amount
    ? Math.round(Number(rzpPayment.amount) / 100)
    : (catalogRupees !== null ? catalogRupees : (Number(body.amount) || 29));
  const productName = String(body.title || 'dMAT Module').trim();
  const customerEmail = String(body.email || (rzpPayment && rzpPayment.email) || '').trim().toLowerCase();
  const customerName = String(body.name || 'Valued Learner').trim();
  const paymentMethod = rzpPayment && rzpPayment.method ? String(rzpPayment.method) : '';
  const purchaseId = `PUR-${paymentId.replace(/^pay_/, '').toUpperCase()}`;

  let emailResult = { sent: false, skipped: true };
  if (customerEmail) {
    emailResult = await sendPurchaseConfirmationEmail({
      customerName,
      customerEmail,
      productName,
      itemKey,
      purchaseId,
      orderId,
      paymentId,
      amountFormatted: `₹${amountRupees}`,
      purchaseDate,
      purchaseTime,
      paymentMethod,
      courseUrl: getCourseUrl(itemKey, process.env.SITE_URL)
    });
  }

  return res.status(200).json({
    success: true,
    verified: true,
    order_id: orderId,
    payment_id: paymentId,
    purchase_id: purchaseId,
    paymentMethod,
    emailSent: !!(emailResult && emailResult.sent),
    emailStatus: emailResult
  });
};
