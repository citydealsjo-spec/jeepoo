import { createHash, randomBytes } from 'node:crypto';

let RUNTIME_ENV = {};
export function setRuntimeEnv(env) { RUNTIME_ENV = env || {}; }

// Jordan default country code for WhatsApp number normalisation.
export const DEFAULT_COUNTRY = '962';

export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0627-\u064a]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'item';
}

/** Normalize a phone/WhatsApp number to international digits, e.g. 0790000000 -> 962790000000 */
export function normalizePhone(raw) {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0')) digits = DEFAULT_COUNTRY + digits.slice(1);
  return digits;
}

export function isValidWhatsApp(raw) {
  const d = normalizePhone(raw);
  return d.length >= 8 && d.length <= 15;
}

/** WhatsApp click-to-chat deep link — no Meta Business API approval needed. */
export function waLink(phone, message) {
  const digits = normalizePhone(phone);
  const text = message ? `?text=${encodeURIComponent(message)}` : '';
  return `https://wa.me/${digits}${text}`;
}

/** 8999 (cents) -> "89.99 JOD" */
export function formatMoney(cents, currency = 'JOD') {
  const v = (Number(cents || 0) / 100).toFixed(2);
  return `${v} ${currency}`;
}

/** Accept 89.99 / "89.99" / 8999 cents -> integer cents */
export function toCents(value, centsValue) {
  if (centsValue !== undefined && centsValue !== null && centsValue !== '') {
    const n = Math.round(Number(centsValue));
    if (!Number.isFinite(n) || n < 0) throw new Error('Invalid price.');
    return n;
  }
  const n = Math.round(Number(value) * 100);
  if (!Number.isFinite(n) || n < 0) throw new Error('Invalid price.');
  return n;
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString('hex');
}

export function sha256(text) {
  return createHash('sha256').update(String(text)).digest('hex');
}

export function newOrderCode() {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `JP-${stamp}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

export function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

export function sessionCookie(token, maxAgeSeconds = 60 * 60 * 24 * 30) {
  const secure = RUNTIME_ENV.NODE_ENV === 'production' ? '; Secure' : '';
  return `jeepoo_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

export function clearSessionCookie() {
  return 'jeepoo_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0';
}

export const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim());
