import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './db.js';
import { formatMoney } from './utils.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
export const emailProvider = process.env.RESEND_API_KEY ? 'resend' : 'outbox';
export const isDev = process.env.NODE_ENV !== 'production';

function toHtml(text) {
  const body = String(text || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/\n/g, '<br>');
  return `<!doctype html><html><body style="font-family:system-ui,Segoe UI,Arial,sans-serif;color:#0f172a;background:#f4f6f8;margin:0;padding:24px">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;padding:24px">
    <div style="font-size:22px;font-weight:800;color:#0b2239">jeepoo</div>
    <div style="height:1px;background:#e2e8f0;margin:14px 0"></div>
    <div style="font-size:15px;line-height:1.6">${body}</div>
  </div></body></html>`;
}

/**
 * Sends email via Resend when RESEND_API_KEY is set, otherwise saves to the
 * local outbox (data/outbox/*.eml + emails table). Every attempt is recorded
 * in the `emails` table so it can be audited in the admin/dev views.
 */
export async function sendEmail({ to, subject, text }) {
  const id = Number(run(`INSERT INTO emails (recipient, subject, body_text, provider, status) VALUES (?, ?, ?, ?, 'queued')`, to, subject, text, emailProvider).lastInsertRowid);
  try {
    if (emailProvider === 'resend') {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || 'Jeepoo <onboarding@resend.dev>',
          to: [to],
          subject,
          text,
          html: toHtml(text),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Resend failed (${res.status})`);
      run(`UPDATE emails SET status='sent', provider_id=? WHERE id=?`, String(data.id || ''), id);
      return { id, provider: 'resend', status: 'sent' };
    }

    const dir = join(root, 'data', 'outbox');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `email-${id}.eml`);
    writeFileSync(file, `From: Jeepoo <no-reply@jeepoo.local>\nTo: ${to}\nSubject: ${subject}\n\n${text}\n`, 'utf8');
    run(`UPDATE emails SET status='sent', provider_id=? WHERE id=?`, file, id);
    console.log(`[email:outbox] #${id} to ${to} — "${subject}" (saved to data/outbox/)`);
    return { id, provider: 'outbox', status: 'sent', file };
  } catch (err) {
    run(`UPDATE emails SET status='failed', error=? WHERE id=?`, String(err.message || err), id);
    console.error(`[email] failed #${id} to ${to}:`, err.message);
    return { id, provider: emailProvider, status: 'failed', error: String(err.message || err) };
  }
}

export function appBaseUrl(req) {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
  const host = req?.headers?.host || `localhost:${process.env.PORT || 3000}`;
  return `http://${host}`;
}

export function verificationEmail(user, token, baseUrl) {
  const link = `${baseUrl}/#/verify?token=${token}`;
  return {
    to: user.email,
    subject: 'Verify your Jeepoo account',
    text: `Hi ${user.name},\n\nWelcome to Jeepoo. Verify your email to activate your account:\n${link}\n\nIf you did not create this account, ignore this email.`,
  };
}

export function resetEmail(user, token, baseUrl) {
  const link = `${baseUrl}/#/reset?token=${token}`;
  return {
    to: user.email,
    subject: 'Reset your Jeepoo password',
    text: `Hi ${user.name},\n\nReset your password (link valid for 1 hour):\n${link}\n\nIf you did not request this, ignore this email — your password will not change.`,
  };
}

export function welcomeEmail(user) {
  return {
    to: user.email,
    subject: 'Welcome to Jeepoo',
    text: `Hi ${user.name},\n\nYour Jeepoo account is ready${user.role === 'vendor' ? '. Create your store and start selling — buyers reach you on WhatsApp.' : '. Happy shopping — sellers reply on WhatsApp.'}\n\n— The Jeepoo team`,
  };
}

export function orderBuyerEmail(order, items) {
  const lines = items.map((i) => `• ${i.title} × ${i.quantity} — ${formatMoney(i.price_cents * i.quantity)}`).join('\n');
  return {
    to: order.customer_email,
    subject: `Jeepoo order ${order.code} received`,
    text: `Hi ${order.customer_name},\n\nYour order ${order.code} is with the seller and pending confirmation.\n\n${lines}\nDelivery: ${formatMoney(order.delivery_cents)}\nTotal: ${formatMoney(order.total_cents)}\n\nNext step: send your order to the seller on WhatsApp from the Jeepoo order page so they can confirm availability and delivery.\n\n— Jeepoo`,
  };
}

export function orderVendorEmail(order, items, store, owner) {
  const lines = items.map((i) => `• ${i.title} × ${i.quantity} — ${formatMoney(i.price_cents * i.quantity)}`).join('\n');
  const to = store.email || owner?.email;
  return {
    to,
    subject: `New Jeepoo order ${order.code} — ${store.name}`,
    text: `New order ${order.code} for ${store.name}.\n\nBuyer: ${order.customer_name}\nWhatsApp/phone: ${order.customer_phone}\nEmail: ${order.customer_email || '-'}\nAddress: ${order.address || '-'}\n\n${lines}\nDelivery: ${formatMoney(order.delivery_cents)}\nTotal: ${formatMoney(order.total_cents)}\n\nOpen your Jeepoo vendor dashboard to confirm this order, then reply to the buyer on WhatsApp.\n${order.notes ? `\nBuyer note: ${order.notes}` : ''}`,
  };
}

export function inquiryVendorEmail(inquiry, store, product) {
  const to = store.email || inquiry.buyer_email;
  return {
    to,
    subject: `New buyer message — ${store.name}`,
    text: `A buyer contacted ${store.name} on Jeepoo${product ? ` about "${product.title}"` : ''}.\n\nName: ${inquiry.buyer_name || '-'}\nPhone/WhatsApp: ${inquiry.buyer_phone || '-'}\nEmail: ${inquiry.buyer_email || '-'}\n\nMessage:\n${inquiry.message || '-'}\n\nReply on WhatsApp from your Jeepoo vendor dashboard inquiries list.`,
  };
}
