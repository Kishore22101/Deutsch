// api/verify-payment.js – Verify Razorpay Standard Checkout HMAC-SHA256 signature

const crypto = require('crypto');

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

  return res.status(200).json({
    success: true,
    verified: true,
    order_id: orderId,
    payment_id: paymentId
  });
};
