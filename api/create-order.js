// api/create-order.js – Create Razorpay Order via Razorpay Orders REST API

const { getPriceRupeesForItem } = require('./_pricing');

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

  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!keyId || !keySecret) {
    return res.status(401).json({ error: 'Razorpay credentials are not configured on the server.' });
  }

  const body = parseBody(req.body);
  const notes = (body.notes && typeof body.notes === 'object') ? body.notes : undefined;
  const itemKey = String(body.itemKey || (notes && notes.itemKey) || '').trim().toLowerCase();
  const catalogRupees = getPriceRupeesForItem(itemKey);
  const amount = catalogRupees !== null
    ? catalogRupees * 100
    : Math.round(Number(body.amount !== undefined ? body.amount : 2900));
  const currency = String(body.currency || 'INR').toUpperCase();
  const receipt = String(body.receipt || `rcpt_${Date.now()}`).slice(0, 40);

  if (!Number.isFinite(amount) || amount < 100) {
    return res.status(400).json({ error: 'Invalid amount. Minimum amount is 100 paise (₹1).' });
  }

  try {
    const authToken = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const payload = { amount, currency, receipt };
    if (notes) payload.notes = notes;
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${authToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    const data = await rzpRes.json().catch(() => ({}));

    if (rzpRes.status === 401 || rzpRes.status === 403) {
      return res.status(401).json({
        error: (data && data.error && data.error.description) || 'Razorpay authentication failed.'
      });
    }

    if (!rzpRes.ok || !data || !data.id) {
      return res.status(500).json({
        error: (data && data.error && data.error.description) || 'Failed to create Razorpay order.'
      });
    }

    return res.status(200).json({
      order_id: data.id,
      amount: data.amount,
      currency: data.currency,
      key_id: keyId
    });
  } catch (err) {
    return res.status(500).json({ error: 'Unable to reach Razorpay API. Please try again.' });
  }
};
