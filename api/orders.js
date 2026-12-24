// api/orders.js – Cross-device Order History & dMAT Unlock API (Vercel KV / Upstash REST + in-memory fallback)

const { getPriceRupeesForItem } = require('./_pricing');
const memoryOrders = new Map();

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

async function kvGetOrders(emailKey) {
  const kv = getKvConfig();
  if (!kv) return memoryOrders.get(emailKey) || [];
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(['GET', emailKey])
    });
    if (!res.ok) return memoryOrders.get(emailKey) || [];
    const data = await res.json();
    if (!data || !data.result) return [];
    let parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
    if (typeof parsed === 'string') parsed = JSON.parse(parsed);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return memoryOrders.get(emailKey) || [];
  }
}

async function kvSaveOrders(emailKey, orders) {
  memoryOrders.set(emailKey, orders);
  const kv = getKvConfig();
  if (!kv) return false;
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(['SET', emailKey, JSON.stringify(orders)])
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method === 'GET') {
    const email = String((req.query && req.query.email) || '').trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ error: 'email is required', paid: false, paidItems: [], usedSamples: [], orders: [] });
    }
    const [orders, usedSamples] = await Promise.all([
      kvGetOrders(`orders:${email}`),
      kvGetOrders(`sample:${email}`)
    ]);
    const paidOrders = orders.filter(o => o && o.status === 'paid');
    const paidItems = Array.from(new Set(paidOrders.map(o => o.itemKey || o.product || 'dmat_all').filter(Boolean)));
    const paid = paidOrders.length > 0;
    return res.status(200).json({ paid, paidItems, usedSamples, orders, kvConfigured: !!getKvConfig() });
  }

  if (req.method === 'POST') {
    try {
      let body = req.body;
      if (typeof body === 'string') body = JSON.parse(body);

      const email = String((body && body.email) || '').trim().toLowerCase();
      if (!email) return res.status(400).json({ error: 'email is required' });

      if (body && body.action === 'use_sample') {
        const sampleKey = String(body.sampleKey || '').trim().toLowerCase();
        if (!sampleKey) return res.status(400).json({ error: 'sampleKey is required' });
        const sKey = `sample:${email}`;
        const existingSamples = await kvGetOrders(sKey);
        const updatedSamples = existingSamples.includes(sampleKey)
          ? existingSamples
          : [sampleKey, ...existingSamples];
        await kvSaveOrders(sKey, updatedSamples);
        return res.status(200).json({ success: true, usedSamples: updatedSamples, kvConfigured: !!getKvConfig() });
      }

      const name = String((body && body.name) || '').trim();
      const paymentRef = String((body && body.paymentRef) || '').trim();
      const itemKey = String((body && body.itemKey) || 'dmat_all').trim();
      const title = String((body && body.title) || 'dMAT Module').trim();
      const amount = Number(body && body.amount) || getPriceRupeesForItem(itemKey) || 29;

      if (paymentRef.length < 6) return res.status(400).json({ error: 'Valid paymentRef (min 6 chars) is required' });

      const emailKey = `orders:${email}`;
      const existing = await kvGetOrders(emailKey);
      const duplicate = existing.find(o => o.paymentRef === paymentRef && (o.itemKey || o.product) === itemKey);
      if (duplicate) {
        const paidItems = Array.from(new Set(existing.filter(o => o && o.status === 'paid').map(o => o.itemKey || o.product || 'dmat_all')));
        return res.status(200).json({ success: true, paid: true, paidItems, order: duplicate, orders: existing, kvConfigured: !!getKvConfig() });
      }

      const order = {
        id: String((body && body.orderId) || `ord_${Date.now()}`),
        purchaseId: String((body && body.purchaseId) || `PUR-${paymentRef.replace(/^pay_/, '').toUpperCase()}`),
        email,
        name,
        itemKey,
        product: itemKey,
        title,
        amount,
        currency: 'INR',
        paymentRef,
        paymentMethod: String((body && body.paymentMethod) || ''),
        emailSent: !!(body && body.emailSent),
        emailSentAt: String((body && body.emailSentAt) || ''),
        status: 'paid',
        createdAt: new Date().toISOString()
      };

      const updated = [order, ...existing];
      await kvSaveOrders(emailKey, updated);
      const paidItems = Array.from(new Set(updated.filter(o => o && o.status === 'paid').map(o => o.itemKey || o.product || 'dmat_all')));

      return res.status(200).json({
        success: true,
        paid: true,
        paidItems,
        order,
        orders: updated,
        kvConfigured: !!getKvConfig()
      });
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
};
