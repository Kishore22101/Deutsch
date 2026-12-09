// api/orders.js – Cross-device Order History & dMAT Unlock API (Vercel KV / Upstash REST + in-memory fallback)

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
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(emailKey)}`, {
      headers: { Authorization: `Bearer ${kv.token}` }
    });
    if (!res.ok) return memoryOrders.get(emailKey) || [];
    const data = await res.json();
    if (!data || !data.result) return [];
    const parsed = typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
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
    const res = await fetch(`${kv.url}/set/${encodeURIComponent(emailKey)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(JSON.stringify(orders))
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
      return res.status(400).json({ error: 'email is required', paid: false, orders: [] });
    }
    const orders = await kvGetOrders(`orders:${email}`);
    const paid = orders.some(o => o && o.status === 'paid');
    return res.status(200).json({ paid, orders, kvConfigured: !!getKvConfig() });
  }

  if (req.method === 'POST') {
    try {
      let body = req.body;
      if (typeof body === 'string') body = JSON.parse(body);

      const email = String((body && body.email) || '').trim().toLowerCase();
      const name = String((body && body.name) || '').trim();
      const paymentRef = String((body && body.paymentRef) || '').trim();

      if (!email) return res.status(400).json({ error: 'email is required' });
      if (paymentRef.length < 6) return res.status(400).json({ error: 'Valid paymentRef (min 6 chars) is required' });

      const emailKey = `orders:${email}`;
      const existing = await kvGetOrders(emailKey);
      const duplicate = existing.find(o => o.paymentRef === paymentRef);
      if (duplicate) {
        return res.status(200).json({ success: true, paid: true, order: duplicate, orders: existing, kvConfigured: !!getKvConfig() });
      }

      const order = {
        id: `ord_${Date.now()}`,
        email,
        name,
        product: 'dmat_all',
        title: 'dMAT Modules (Figures, Math, Latin & Official)',
        amount: 5,
        currency: 'INR',
        paymentRef,
        status: 'paid',
        createdAt: new Date().toISOString()
      };

      const updated = [order, ...existing];
      await kvSaveOrders(emailKey, updated);

      return res.status(200).json({
        success: true,
        paid: true,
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
