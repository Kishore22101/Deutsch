// api/_email.js – Branded Purchase Confirmation Email Sender & Upstash KV Deduplication

const nodemailer = require('nodemailer');

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return (url && token) ? { url: url.replace(/\/+$/, ''), token } : null;
}

const memoryEmailLogs = new Map();
const memoryEmailLocks = new Set();

async function kvAcquireEmailLock(lockKey) {
  if (memoryEmailLocks.has(lockKey)) return false;
  memoryEmailLocks.add(lockKey);
  const kv = getKvConfig();
  if (!kv) return true;
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', lockKey, '1', 'NX', 'EX', '300'])
    });
    if (!res.ok) return true;
    const data = await res.json();
    return data && data.result === 'OK';
  } catch (e) {
    return true;
  }
}

async function kvReleaseEmailLock(lockKey) {
  memoryEmailLocks.delete(lockKey);
  const kv = getKvConfig();
  if (!kv) return;
  try {
    await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['DEL', lockKey])
    });
  } catch (e) {}
}

async function kvGetJson(key) {
  const kv = getKvConfig();
  if (!kv) return memoryEmailLogs.get(key) || null;
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['GET', key])
    });
    if (!res.ok) return memoryEmailLogs.get(key) || null;
    const data = await res.json();
    if (!data || !data.result) return null;
    return typeof data.result === 'string' ? JSON.parse(data.result) : data.result;
  } catch (e) {
    return memoryEmailLogs.get(key) || null;
  }
}

async function kvSetJson(key, value) {
  memoryEmailLogs.set(key, value);
  const kv = getKvConfig();
  if (!kv) return false;
  try {
    const res = await fetch(kv.url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${kv.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(['SET', key, JSON.stringify(value)])
    });
    return res.ok;
  } catch (e) {
    return false;
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getCourseUrl(itemKey, siteUrl) {
  const base = (siteUrl || 'https://www.learningsportal.com').replace(/\/+$/, '');
  const k = String(itemKey || '').toLowerCase();
  if (k.startsWith('figures:')) return `${base}/figures`;
  if (k.startsWith('math:')) return `${base}/math`;
  if (k.startsWith('latin:')) return `${base}/latin`;
  if (k === 'official:exam') return `${base}/official_exam`;
  return `${base}/dmat`;
}

function buildPurchaseEmailHtml(details) {
  const siteUrl = (process.env.SITE_URL || 'https://www.learningsportal.com').replace(/\/+$/, '');
  const supportEmail = process.env.SUPPORT_EMAIL || process.env.SMTP_USER || 'learningsportal2@gmail.com';
  const logoUrl = `${siteUrl}/logo.png`;

  const customerName = escapeHtml(details.customerName || 'Valued Learner');
  const customerEmail = escapeHtml(details.customerEmail || '');
  const productName = escapeHtml(details.productName || 'dMAT Module');
  const purchaseId = escapeHtml(details.purchaseId || '—');
  const orderId = escapeHtml(details.orderId || '—');
  const paymentId = escapeHtml(details.paymentId || '—');
  const amountFormatted = escapeHtml(details.amountFormatted || '₹29');
  const purchaseDate = escapeHtml(details.purchaseDate || '');
  const purchaseTime = escapeHtml(details.purchaseTime || '');
  const paymentMethod = escapeHtml(details.paymentMethod || '');
  const courseUrl = details.courseUrl || getCourseUrl(details.itemKey, siteUrl);

  const methodRow = paymentMethod
    ? `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Payment Method</td>
        <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#ffffff;font-size:13px;font-weight:700;text-align:right;text-transform:uppercase;">${paymentMethod}</td>
      </tr>`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Purchase Confirmation – Learning Portal</title>
  <style>@import url('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,700..900&display=swap');</style>
</head>
<body style="margin:0;padding:0;background-color:#0e0e0e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0e0e0e;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:580px;background-color:#151515;border:1px solid #2b2b2b;border-top:4px solid #dc2b3a;border-radius:4px;overflow:hidden;">

          <!-- Branded Header -->
          <tr>
            <td style="padding:22px 28px;background-color:#0e0e0e;border-bottom:2px solid #dc2b3a;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="vertical-align:middle;padding-right:12px;">
                          <img src="${logoUrl}" alt="Learning Portal" width="34" height="34" style="display:block;border:0;background:transparent;" />
                        </td>
                        <td style="vertical-align:middle;">
                          <div style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:17px;font-weight:900;color:#ffffff;letter-spacing:0.06em;text-transform:uppercase;line-height:1.15;">Learning Portal</div>
                          <div style="font-size:10.5px;color:#a1a1aa;letter-spacing:0.1em;text-transform:uppercase;margin-top:3px;">Official Purchase Receipt</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:5px 12px;border-radius:2px;background-color:rgba(220,43,58,0.16);border:1px solid #dc2b3a;color:#ff6b78;font-size:10.5px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">Paid · Lifetime</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Greeting & Confirmation -->
          <tr>
            <td style="padding:28px 28px 10px 28px;">
              <p style="margin:0 0 14px 0;font-size:15px;font-weight:700;color:#ffffff;">Dear ${customerName},</p>
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
                Thank you for choosing <strong style="color:#ffffff;">Learning Portal</strong>!
              </p>
              <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
                We are pleased to inform you that your payment has been successfully completed. Your lifetime access purchase has been confirmed and registered under <strong style="color:#ffffff;">${customerEmail}</strong>.
              </p>
            </td>
          </tr>

          <!-- Order Summary Card -->
          <tr>
            <td style="padding:0 28px 22px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0e0e0e;border:1px solid #2b2b2b;border-top:3px solid #dc2b3a;border-radius:4px;padding:18px 20px;">
                <tr>
                  <td colspan="2" style="padding-bottom:12px;border-bottom:1px solid #27272a;">
                    <span style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:12px;font-weight:800;color:#ffffff;letter-spacing:0.08em;text-transform:uppercase;">Order Summary</span>
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Customer Name</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#ffffff;font-size:13px;font-weight:700;text-align:right;">${customerName}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Registered Email</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#ffffff;font-size:13px;font-weight:600;text-align:right;">${customerEmail}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Product</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#ffffff;font-size:13px;font-weight:800;text-align:right;">${productName}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Order ID</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#e4e4e7;font-size:12.5px;font-family:monospace;text-align:right;">${orderId}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Purchase ID</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#e4e4e7;font-size:12.5px;font-family:monospace;text-align:right;">${purchaseId}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Transaction ID</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#e4e4e7;font-size:12.5px;font-family:monospace;text-align:right;">${paymentId}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Amount Paid</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#ffffff;font-size:15px;font-weight:800;text-align:right;">${amountFormatted}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Payment Status</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#34d399;font-size:13px;font-weight:800;text-align:right;">Successful</td>
                </tr>
                ${methodRow}
                <tr>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#a1a1aa;font-size:13px;">Purchase Date</td>
                  <td style="padding:10px 0;border-bottom:1px solid #27272a;color:#ffffff;font-size:13px;font-weight:600;text-align:right;">${purchaseDate}</td>
                </tr>
                <tr>
                  <td style="padding:10px 0 2px 0;color:#a1a1aa;font-size:13px;">Purchase Time</td>
                  <td style="padding:10px 0 2px 0;color:#ffffff;font-size:13px;font-weight:600;text-align:right;">${purchaseTime}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- CTA Button -->
          <tr>
            <td style="padding:0 28px 24px 28px;text-align:center;">
              <p style="margin:0 0 18px 0;font-size:13.5px;color:#d4d4d8;">Your purchase has been successfully registered in our system.</p>
              <a href="${escapeHtml(courseUrl)}" target="_blank" style="display:inline-block;padding:13px 26px;background-color:#dc2b3a;color:#ffffff;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:12.5px;font-weight:800;text-decoration:none;border-radius:2px;letter-spacing:0.06em;text-transform:uppercase;">
                Access Your Course &rarr;
              </a>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:20px 28px;background-color:#0a0a0a;border-top:2px solid #dc2b3a;">
              <p style="margin:0 0 8px 0;font-size:12.5px;line-height:1.6;color:#a1a1aa;">
                If you have any questions or need assistance, please contact our support team at
                <a href="mailto:${escapeHtml(supportEmail)}" style="color:#ffffff;text-decoration:underline;">${escapeHtml(supportEmail)}</a>.
              </p>
              <p style="margin:12px 0 0 0;font-size:12.5px;line-height:1.6;color:#d4d4d8;">
                Best Regards,<br />
                <strong style="color:#ffffff;">Learning Portal Team</strong><br />
                <a href="${siteUrl}/" style="color:#a1a1aa;text-decoration:none;">${siteUrl}/</a>
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendPurchaseConfirmationEmail(details) {
  const paymentId = String(details.paymentId || '').trim();
  const toEmail = String(details.customerEmail || '').trim().toLowerCase();
  if (!paymentId || !toEmail) {
    return { sent: false, skipped: true, reason: 'missing_email_or_payment_id' };
  }

  // Duplicate prevention by paymentId + atomic Redis lock to prevent race conditions
  const dedupeKey = `email_sent:${paymentId}`;
  const lockKey = `email_lock:${paymentId}`;
  const existingLog = await kvGetJson(dedupeKey);
  if (existingLog && existingLog.sent === true) {
    return { sent: true, deduplicated: true, sentAt: existingLog.sentAt };
  }

  const lockAcquired = await kvAcquireEmailLock(lockKey);
  if (!lockAcquired) {
    return { sent: true, deduplicated: true, locked: true };
  }

  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';
  if (!smtpUser || !smtpPass) {
    await kvReleaseEmailLock(lockKey);
    const errRecord = { sent: false, error: 'SMTP credentials not configured', loggedAt: new Date().toISOString() };
    await kvSetJson(dedupeKey, errRecord);
    return errRecord;
  }

  const fromName = process.env.SMTP_FROM_NAME || 'Learning Portal';
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: smtpUser, pass: smtpPass }
  });

  const html = buildPurchaseEmailHtml(details);
  const text = [
    `Dear ${details.customerName || 'Valued Learner'},`,
    '',
    'Thank you for choosing Learning Portal!',
    'We are pleased to inform you that your payment has been successfully completed. Your purchase has been confirmed.',
    '',
    'Order Summary',
    `- Order ID: ${details.orderId}`,
    `- Purchase ID: ${details.purchaseId}`,
    `- Product: ${details.productName}`,
    `- Amount Paid: ${details.amountFormatted}`,
    '- Payment Status: Successful',
    `- Transaction ID: ${details.paymentId}`,
    `- Purchase Date: ${details.purchaseDate}`,
    `- Purchase Time: ${details.purchaseTime}`,
    details.paymentMethod ? `- Payment Method: ${details.paymentMethod}` : '',
    '',
    `Access Your Course: ${details.courseUrl || getCourseUrl(details.itemKey)}`,
    '',
    'Best Regards,',
    'Learning Portal Team',
    'https://www.learningsportal.com/'
  ].filter(Boolean).join('\n');

  try {
    const info = await transporter.sendMail({
      from: `"${fromName}" <${smtpUser}>`,
      to: toEmail,
      subject: 'Purchase Confirmation – Your Order is Successful | Learning Portal',
      text,
      html
    });
    const record = {
      sent: true,
      to: toEmail,
      paymentId,
      orderId: details.orderId,
      messageId: info && info.messageId ? info.messageId : '',
      sentAt: new Date().toISOString()
    };
    await kvSetJson(dedupeKey, record);
    return record;
  } catch (err) {
    await kvReleaseEmailLock(lockKey);
    const errRecord = {
      sent: false,
      to: toEmail,
      paymentId,
      error: err && err.message ? err.message : 'SMTP delivery failed',
      loggedAt: new Date().toISOString()
    };
    console.error('[PurchaseEmailError]', errRecord);
    await kvSetJson(dedupeKey, errRecord);
    return errRecord;
  }
}

function buildOtpEmailHtml({ fullName, toEmail, otp }) {
  const siteUrl = (process.env.SITE_URL || 'https://www.learningsportal.com').replace(/\/+$/, '');
  const supportEmail = process.env.SUPPORT_EMAIL || process.env.SMTP_USER || 'learningsportal2@gmail.com';
  const logoUrl = `${siteUrl}/logo.png`;
  const safeName = escapeHtml(fullName || 'Learner');
  const safeEmail = escapeHtml(toEmail || '');
  const safeOtp = escapeHtml(otp || '');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Verify Your Email – Learning Portal</title>
</head>
<body style="margin:0;padding:0;background-color:#09090b;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0e0e0e;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background-color:#151515;border:1px solid #2b2b2b;border-top:4px solid #dc2b3a;border-radius:4px;overflow:hidden;">
          <tr>
            <td style="padding:22px 28px;background-color:#0e0e0e;border-bottom:2px solid #dc2b3a;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="vertical-align:middle;padding-right:12px;">
                          <img src="${logoUrl}" alt="Learning Portal" width="32" height="32" style="display:block;border:0;background:transparent;" />
                        </td>
                        <td style="vertical-align:middle;">
                          <div style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:16px;font-weight:900;color:#ffffff;letter-spacing:0.06em;text-transform:uppercase;">Learning Portal</div>
                          <div style="font-size:10.5px;color:#a1a1aa;letter-spacing:0.1em;text-transform:uppercase;margin-top:2px;">Email Verification</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:2px;background-color:rgba(220,43,58,0.16);border:1px solid #dc2b3a;color:#ff6b78;font-size:10.5px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">OTP Code</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#ffffff;">Dear ${safeName},</p>
              <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
                Use the 6-digit verification code below to complete your <strong style="color:#ffffff;">Learning Portal</strong> sign up for <strong style="color:#ffffff;">${safeEmail}</strong>:
              </p>
              <div style="background-color:#0e0e0e;border:1px solid #2b2b2b;border-top:3px solid #dc2b3a;border-radius:4px;padding:20px;text-align:center;margin-bottom:20px;">
                <div style="font-size:11px;font-weight:700;color:#a1a1aa;letter-spacing:0.12em;text-transform:uppercase;margin-bottom:8px;">Verification Code</div>
                <div style="font-size:32px;font-weight:900;letter-spacing:0.28em;color:#ffffff;font-family:monospace;">${safeOtp}</div>
                <div style="font-size:11.5px;color:#71717a;margin-top:10px;">Valid for 3 minutes · Do not share this code</div>
              </div>
              <p style="margin:0;font-size:12.5px;line-height:1.6;color:#a1a1aa;">
                If you did not request this sign up, you can safely ignore this email. Need help? Contact
                <a href="mailto:${escapeHtml(supportEmail)}" style="color:#ffffff;text-decoration:underline;">${escapeHtml(supportEmail)}</a>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#0a0a0a;border-top:2px solid #dc2b3a;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#d4d4d8;">
                Best Regards,<br />
                <strong style="color:#ffffff;">Learning Portal Team</strong> ·
                <a href="${siteUrl}/" style="color:#a1a1aa;text-decoration:none;">${siteUrl}/</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendOtpEmail({ toEmail, fullName, otp }) {
  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';
  if (!smtpUser || !smtpPass) {
    return { sent: false, error: 'SMTP credentials not configured' };
  }
  const fromName = process.env.SMTP_FROM_NAME || 'Learning Portal';
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: smtpUser, pass: smtpPass }
  });
  const html = buildOtpEmailHtml({ fullName, toEmail, otp });
  const text = `Dear ${fullName || 'Learner'},\n\nYour Learning Portal verification code is: ${otp}\n\nThis code is valid for 3 minutes.\n\nLearning Portal Team\nhttps://www.learningsportal.com/`;
  const info = await transporter.sendMail({
    from: `"${fromName}" <${smtpUser}>`,
    to: String(toEmail).trim().toLowerCase(),
    subject: 'Verify Your Email – Verification Code | Learning Portal',
    text,
    html
  });
  return { sent: true, messageId: info && info.messageId ? info.messageId : '' };
}

function buildSubscriptionConfirmHtml({ fullName, email }) {
  const siteUrl = (process.env.SITE_URL || 'https://www.learningsportal.com').replace(/\/+$/, '');
  const supportEmail = process.env.SUPPORT_EMAIL || process.env.SMTP_USER || 'learningsportal2@gmail.com';
  const logoUrl = `${siteUrl}/logo.png`;
  const safeName = escapeHtml(fullName || 'Learner');
  const safeEmail = escapeHtml(email || '');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Subscription Confirmed – Learning Portal</title>
  <style>@import url('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,700..900&display=swap');</style>
</head>
<body style="margin:0;padding:0;background-color:#0e0e0e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0e0e0e;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#151515;border:1px solid #2b2b2b;border-top:4px solid #dc2b3a;border-radius:4px;overflow:hidden;">
          <tr>
            <td style="padding:22px 28px;background-color:#0e0e0e;border-bottom:2px solid #dc2b3a;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="vertical-align:middle;padding-right:12px;">
                          <img src="${logoUrl}" alt="Learning Portal" width="32" height="32" style="display:block;border:0;background:transparent;" />
                        </td>
                        <td style="vertical-align:middle;">
                          <div style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:16px;font-weight:900;color:#ffffff;letter-spacing:0.06em;text-transform:uppercase;">Learning Portal</div>
                          <div style="font-size:10.5px;color:#a1a1aa;letter-spacing:0.1em;text-transform:uppercase;margin-top:2px;">Weekly Study Updates</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td align="right" style="vertical-align:middle;">
                    <span style="display:inline-block;padding:4px 10px;border-radius:2px;background-color:rgba(220,43,58,0.16);border:1px solid #dc2b3a;color:#ff6b78;font-size:10.5px;font-weight:800;letter-spacing:0.08em;text-transform:uppercase;">Subscribed</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#ffffff;">Dear ${safeName},</p>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.65;color:#d4d4d8;">
                You are now subscribed to <strong style="color:#ffffff;">Learning Portal Weekly Updates</strong> with <strong style="color:#ffffff;">${safeEmail}</strong>.
              </p>
              <div style="background-color:#0e0e0e;border:1px solid #2b2b2b;border-top:3px solid #dc2b3a;border-radius:4px;padding:18px 20px;margin-bottom:22px;">
                <div style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:12px;font-weight:800;color:#ffffff;letter-spacing:0.08em;text-transform:uppercase;margin-bottom:10px;">What You Will Receive</div>
                <p style="margin:0 0 6px 0;font-size:13px;color:#d4d4d8;">• dMAT Figure Sequences, Equations &amp; Latin Square strategies</p>
                <p style="margin:0 0 6px 0;font-size:13px;color:#d4d4d8;">• German A1 vocabulary, grammar tips &amp; pronunciation reminders</p>
                <p style="margin:0;font-size:13px;color:#d4d4d8;">• New mock tests, features &amp; exam prep updates</p>
              </div>
              <div style="text-align:center;">
                <a href="${siteUrl}/dmat" target="_blank" style="display:inline-block;padding:12px 24px;background-color:#dc2b3a;color:#ffffff;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:12px;font-weight:800;text-decoration:none;border-radius:2px;letter-spacing:0.06em;text-transform:uppercase;">
                  Start Practising &rarr;
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#0a0a0a;border-top:2px solid #dc2b3a;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#a1a1aa;">
                Need help? Contact <a href="mailto:${escapeHtml(supportEmail)}" style="color:#ffffff;text-decoration:underline;">${escapeHtml(supportEmail)}</a> ·
                <strong style="color:#ffffff;">Learning Portal Team</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendSubscriptionConfirmEmail({ toEmail, fullName }) {
  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';
  if (!smtpUser || !smtpPass) {
    return { sent: false, error: 'SMTP credentials not configured' };
  }
  const fromName = process.env.SMTP_FROM_NAME || 'Learning Portal';
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: smtpUser, pass: smtpPass }
  });
  const html = buildSubscriptionConfirmHtml({ fullName, email: toEmail });
  const text = `Dear ${fullName || 'Learner'},\n\nYou are now subscribed to Learning Portal Weekly Updates for ${toEmail}.\n\nLearning Portal Team\nhttps://www.learningsportal.com/`;
  const info = await transporter.sendMail({
    from: `"${fromName}" <${smtpUser}>`,
    to: String(toEmail).trim().toLowerCase(),
    subject: 'Subscribed to Weekly Study Updates | Learning Portal',
    text,
    html
  });
  return { sent: true, messageId: info && info.messageId ? info.messageId : '' };
}

function buildWeeklyDigestHtml({ fullName, headline, bodyHtml, ctaLabel, ctaUrl }) {
  const siteUrl = (process.env.SITE_URL || 'https://www.learningsportal.com').replace(/\/+$/, '');
  const supportEmail = process.env.SUPPORT_EMAIL || process.env.SMTP_USER || 'learningsportal2@gmail.com';
  const logoUrl = `${siteUrl}/logo.png`;
  const safeName = escapeHtml(fullName || 'Learner');
  const safeHeadline = escapeHtml(headline || 'Your Weekly German & dMAT Briefing');
  const safeCtaLabel = escapeHtml(ctaLabel || 'Open Learning Portal');
  const safeCtaUrl = escapeHtml(ctaUrl || `${siteUrl}/dmat`);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeHeadline} – Learning Portal</title>
  <style>@import url('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,700..900&display=swap');</style>
</head>
<body style="margin:0;padding:0;background-color:#0e0e0e;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#f4f4f5;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0e0e0e;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:560px;background-color:#151515;border:1px solid #2b2b2b;border-top:4px solid #dc2b3a;border-radius:4px;overflow:hidden;">
          <tr>
            <td style="padding:22px 28px;background-color:#0e0e0e;border-bottom:2px solid #dc2b3a;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
                <tr>
                  <td style="vertical-align:middle;">
                    <table role="presentation" cellspacing="0" cellpadding="0" border="0">
                      <tr>
                        <td style="vertical-align:middle;padding-right:12px;">
                          <img src="${logoUrl}" alt="Learning Portal" width="32" height="32" style="display:block;border:0;background:transparent;" />
                        </td>
                        <td style="vertical-align:middle;">
                          <div style="font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:16px;font-weight:900;color:#ffffff;letter-spacing:0.06em;text-transform:uppercase;">Learning Portal</div>
                          <div style="font-size:10.5px;color:#a1a1aa;letter-spacing:0.1em;text-transform:uppercase;margin-top:2px;">Weekly Study Briefing</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <p style="margin:0 0 12px 0;font-size:15px;font-weight:700;color:#ffffff;">Hi ${safeName},</p>
              <h2 style="margin:0 0 14px 0;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:17px;font-weight:900;color:#ffffff;letter-spacing:0.05em;text-transform:uppercase;">${safeHeadline}</h2>
              <div style="background-color:#0e0e0e;border:1px solid #2b2b2b;border-top:3px solid #dc2b3a;border-radius:4px;padding:18px 20px;margin-bottom:22px;font-size:13.5px;line-height:1.65;color:#d4d4d8;">
                ${bodyHtml}
              </div>
              <div style="text-align:center;">
                <a href="${safeCtaUrl}" target="_blank" style="display:inline-block;padding:12px 24px;background-color:#dc2b3a;color:#ffffff;font-family:'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:12px;font-weight:800;text-decoration:none;border-radius:2px;letter-spacing:0.06em;text-transform:uppercase;">
                  ${safeCtaLabel} &rarr;
                </a>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background-color:#0a0a0a;border-top:2px solid #dc2b3a;">
              <p style="margin:0;font-size:12px;line-height:1.6;color:#a1a1aa;">
                You are receiving this because you subscribed on <a href="${siteUrl}/" style="color:#ffffff;text-decoration:underline;">Learning Portal</a>.
                Questions? <a href="mailto:${escapeHtml(supportEmail)}" style="color:#ffffff;text-decoration:underline;">${escapeHtml(supportEmail)}</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendWeeklyDigestEmail({ toEmail, fullName, subject, headline, bodyHtml, ctaLabel, ctaUrl }) {
  const smtpUser = process.env.SMTP_USER || '';
  const smtpPass = process.env.SMTP_PASS || '';
  if (!smtpUser || !smtpPass) {
    return { sent: false, error: 'SMTP credentials not configured' };
  }
  const fromName = process.env.SMTP_FROM_NAME || 'Learning Portal';
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: { user: smtpUser, pass: smtpPass }
  });
  const html = buildWeeklyDigestHtml({ fullName, headline, bodyHtml, ctaLabel, ctaUrl });
  const info = await transporter.sendMail({
    from: `"${fromName}" <${smtpUser}>`,
    to: String(toEmail).trim().toLowerCase(),
    subject: subject || `${headline} | Learning Portal`,
    html
  });
  return { sent: true, messageId: info && info.messageId ? info.messageId : '' };
}

module.exports = {
  buildPurchaseEmailHtml,
  sendPurchaseConfirmationEmail,
  buildOtpEmailHtml,
  sendOtpEmail,
  buildSubscriptionConfirmHtml,
  sendSubscriptionConfirmEmail,
  buildWeeklyDigestHtml,
  sendWeeklyDigestEmail,
  getCourseUrl
};
