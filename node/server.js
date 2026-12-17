import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { all, get, run } from './src/db.js';
import {
  consumeEmailToken, createEmailToken, createSession, currentUser, destroySession,
  findEmailToken, hashPassword, publicUser, verifyPassword,
} from './src/auth.js';
import {
  appBaseUrl, emailProvider, inquiryVendorEmail, isDev, orderBuyerEmail, orderVendorEmail,
  resetEmail, sendEmail, verificationEmail, welcomeEmail,
} from './src/email.js';
import { seedIfEmpty } from './src/seed.js';
import { checkForbidden, forbiddenMessage, publicPolicy } from './src/policy.js';
import {
  VoiceError, checkVoiceRateLimit, mintLiveToken, resolveSttProvider, resolveTtsProvider,
  sanitizeTranscript, synthesizeWithProvider, transcribeWithProvider, validateAudioUpload,
  validateTtsText, voiceIdentity, voiceStatus,
} from './src/voice-server.js';
import {
  escapeHtml, formatMoney, isEmail, isValidWhatsApp, newOrderCode, normalizePhone,
  slugify, toCents, waLink,
} from './src/utils.js';

const root = dirname(fileURLToPath(import.meta.url));
const publicDir = join(root, 'public');
const PORT = process.env.PORT || 3000;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg) => new HttpError(400, msg);
const unauth = (msg = 'Please log in first.') => new HttpError(401, msg);
const forbidden = (msg = 'You do not have access to this.') => new HttpError(403, msg);
const notFound = (msg = 'Not found.') => new HttpError(404, msg);

function sendJson(res, status, obj, headers = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...headers });
  res.end(body);
}

async function readRawBuffer(req, maxBytes = 11 * 1024 * 1024) {
  if (req._bodyBuffer) return req._bodyBuffer;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw bad('Request is too large.');
    chunks.push(chunk);
  }
  req._bodyBuffer = Buffer.concat(chunks);
  return req._bodyBuffer;
}

async function readJson(req) {
  const buf = await readRawBuffer(req, 1024 * 1024);
  const text = buf.toString('utf8').trim();
  if (!text) return {};
  try { return JSON.parse(text); } catch { throw bad('Invalid JSON body.'); }
}

function voiceErrorResponse(res, e) {
  if (e instanceof VoiceError) {
    const body = { error: e.code };
    if (e.upstreamStatus) body.upstream = e.upstreamStatus;
    if (e.upstreamReason) body.reason = String(e.upstreamReason).slice(0, 200);
    if (e.attempts?.length) body.attempts = e.attempts;
    return sendJson(res, e.httpStatus, body);
  }
  console.error('[voice] unexpected error:', e instanceof Error ? e.message : String(e));
  return sendJson(res, 502, { error: 'provider_error' });
}

const str = (v, max = 500) => String(v ?? '').trim().slice(0, max);
const intInRange = (v, min, max, fallback) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/* ----------------------------- Serializers ------------------------------ */

function attachImages(row) {
  const images = all(`SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order, id`, row.id).map((r) => r.url);
  if (row.image_url && !images.includes(row.image_url)) images.unshift(row.image_url);
  return images;
}

function productJson(row, withReviews = false) {
  if (!row) return null;
  const out = {
    id: row.id,
    title: row.title,
    description: row.description || '',
    priceCents: row.price_cents,
    compareAtCents: row.compare_at_cents,
    currency: row.currency || 'JOD',
    price: row.price_cents / 100,
    compareAt: row.compare_at_cents ? row.compare_at_cents / 100 : null,
    category: row.category || '',
    stock: row.stock,
    imageUrl: row.image_url || '',
    images: attachImages(row),
    rating: Number(row.rating || 0),
    ratingCount: row.rating_count || 0,
    badge: row.badge || '',
    createdAt: row.created_at,
    store: row.store_id ? {
      id: row.store_id,
      name: row.store_name || '',
      slug: row.store_slug || '',
      whatsapp: row.store_whatsapp || '',
      accentColor: row.store_accent || '#ea580c',
    } : null,
  };
  if (withReviews) {
    out.reviews = all(`SELECT r.*, u.email AS user_email FROM reviews r LEFT JOIN users u ON u.id = r.user_id WHERE r.product_id = ? ORDER BY r.created_at DESC`, row.id)
      .map((r) => ({ id: r.id, authorName: r.author_name || 'Customer', rating: r.rating, comment: r.comment || '', createdAt: r.created_at }));
  }
  return out;
}

const PRODUCT_SELECT = `SELECT p.*, s.name AS store_name, s.slug AS store_slug, s.whatsapp AS store_whatsapp, s.accent_color AS store_accent
  FROM products p JOIN stores s ON s.id = p.store_id`;

function storeJson(row) {
  if (!row) return null;
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerEmail: row.owner_email || undefined,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline || '',
    description: row.description || '',
    whatsapp: row.whatsapp || '',
    phone: row.phone || '',
    email: row.email || '',
    logoUrl: row.logo_url || '',
    coverUrl: row.cover_url || '',
    accentColor: row.accent_color || '#ea580c',
    productCount: row.product_count !== undefined && row.product_count !== null ? Number(row.product_count) : undefined,
    avgRating: row.avg_rating ? Number(Number(row.avg_rating).toFixed(1)) : undefined,
    createdAt: row.created_at,
  };
}

const STORE_SELECT = `SELECT s.*, COUNT(p.id) AS product_count, AVG(p.rating) AS avg_rating
  FROM stores s LEFT JOIN products p ON p.store_id = s.id AND p.is_active = 1`;

function orderMessage(order, items, store) {
  if (order.lang === 'ar') {
    const mAr = (c) => `${(Number(c || 0) / 100).toFixed(2)} د.أ`;
    const lines = items.map((i) => `• ${i.title} × ${i.quantity} — ${mAr(i.price_cents * i.quantity)}`).join('\n');
    return `مرحباً ${store.name}، لقد وضعت طلب ${order.code} على Jeepoo:\n\n${lines}\nالمجموع الفرعي: ${mAr(order.subtotal_cents)}\nالتوصيل: ${order.delivery_cents ? mAr(order.delivery_cents) : 'مجاني'}\nالمبلغ الكلي: ${mAr(order.total_cents)}\n\nالاسم: ${order.customer_name}\nالهاتف/واتساب: ${order.customer_phone}\nالعنوان: ${order.address || '-'}\n${order.notes ? `ملاحظة: ${order.notes}` : ''}\n\nيرجى تأكيد التوفر وموعد التوصيل. شكراً!`;
  }
  const lines = items.map((i) => `• ${i.title} × ${i.quantity} — ${formatMoney(i.price_cents * i.quantity)}`).join('\n');
  return `Hi ${store.name}, I just placed order ${order.code} on Jeepoo:\n\n${lines}\nSubtotal: ${formatMoney(order.subtotal_cents)}\nDelivery: ${order.delivery_cents ? formatMoney(order.delivery_cents) : 'Free'}\nTotal: ${formatMoney(order.total_cents)}\n\nName: ${order.customer_name}\nPhone: ${order.customer_phone}\nAddress: ${order.address || '-'}\n${order.notes ? `Note: ${order.notes}` : ''}\n\nPlease confirm availability and delivery. Thank you!`;
}

function orderJson(row) {
  if (!row) return null;
  const items = all(`SELECT * FROM order_items WHERE order_id = ? ORDER BY id`, row.id);
  const store = get(`SELECT * FROM stores WHERE id = ?`, row.store_id);
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerEmail: row.customer_email || '',
    address: row.address || '',
    notes: row.notes || '',
    subtotalCents: row.subtotal_cents,
    deliveryCents: row.delivery_cents,
    totalCents: row.total_cents,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    store: storeJson(store),
    items: items.map((i) => ({
      id: i.id, productId: i.product_id, title: i.title,
      priceCents: i.price_cents, quantity: i.quantity, imageUrl: i.image_url || '',
    })),
    whatsappUrl: store?.whatsapp ? waLink(store.whatsapp, orderMessage(row, items, store)) : '',
  };
}

function inquiryJson(row) {
  if (!row) return null;
  const store = get(`SELECT * FROM stores WHERE id = ?`, row.store_id);
  return {
    id: row.id,
    storeId: row.store_id,
    storeName: store?.name || '',
    productId: row.product_id,
    productTitle: row.product_title || '',
    buyerName: row.buyer_name || '',
    buyerPhone: row.buyer_phone || '',
    buyerEmail: row.buyer_email || '',
    message: row.message || '',
    status: row.status,
    createdAt: row.created_at,
    whatsappReplyUrl: row.buyer_phone && isValidWhatsApp(row.buyer_phone)
      ? waLink(row.buyer_phone, `Hi ${row.buyer_name || 'there'}, thanks for your message on Jeepoo about "${row.product_title || 'our product'}".`)
      : '',
  };
}

/* ------------------------------- Helpers -------------------------------- */

function requireUser(req) {
  const user = currentUser(req);
  if (!user) throw unauth();
  return user;
}

function userStore(user) {
  return get(`SELECT * FROM stores WHERE owner_id = ?`, user.id) || null;
}

function requireStore(req) {
  const user = requireUser(req);
  if (user.role === 'admin') {
    const store = get(`SELECT * FROM stores WHERE id = ?`, Number(req._adminStoreId || 0));
    if (store) return { user, store };
  }
  const store = userStore(user);
  if (!store) throw bad('Create your store first (Vendor Dashboard → Create store).');
  return { user, store };
}

function uniqueSlug(base) {
  let slug = slugify(base) || 'store';
  let candidate = slug;
  let n = 2;
  while (get(`SELECT id FROM stores WHERE slug = ?`, candidate)) {
    candidate = `${slug}-${n++}`;
  }
  return candidate;
}

function listProducts(url) {
  const q = str(url.searchParams.get('q'), 100);
  const category = str(url.searchParams.get('category'), 80);
  const storeSlug = str(url.searchParams.get('store'), 80);
  const sort = str(url.searchParams.get('sort'), 30) || 'featured';
  const limit = intInRange(url.searchParams.get('limit'), 1, 100, 48);
  const offset = intInRange(url.searchParams.get('offset'), 0, 100000, 0);

  if (q) {
    // Fuzzy, bilingual search: exact + synonym + misspelling-tolerant matching,
    // scored in memory (catalogues here are small; the SQL path below is used when no query).
    const normText = (s) => String(s || '')
      .toLowerCase()
      .replace(/[ً-ٟـ]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
    const tokensOf = (s) => normText(s).split(' ').filter(Boolean);
    const levenshtein = (a, b) => {
      if (a === b) return 0;
      let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        const cur = [i];
        for (let j = 1; j <= b.length; j++) {
          cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        prev = cur;
      }
      return prev[b.length];
    };
    const thresholdFor = (w) => (w.length <= 3 ? 0 : w.length <= 5 ? 1 : 2);
    const SYNONYMS = [
      ['سماعات', 'headphone', 'earbud', 'earphone'],
      ['ساعه', 'ساعات', 'watch', 'smartwatch'],
      ['هاتف', 'جوال', 'موبايل', 'phone', 'smartphone'],
      ['حذاء', 'احذيه', 'جزمه', 'sneaker', 'shoe'],
      ['نظاره', 'نظارات', 'sunglass', 'shades'],
      ['حقيبه', 'شنطه', 'backpack', 'bag'],
      ['جاكيت', 'ستره', 'jacket'],
      ['كاميرا', 'camera'],
      ['لابتوب', 'laptop', 'notebook'],
      ['عطر', 'عطور', 'perfume', 'fragrance'],
      ['قهوه', 'coffee', 'espresso'],
      ['مصباح', 'lamp', 'light'],
      ['سيروم', 'بشره', 'serum', 'skincare', 'كريم', 'cream'],
      ['كرسي', 'اثاث', 'chair', 'furniture'],
      ['فستان', 'ملابس', 'ازياء', 'dress', 'fashion', 'clothing'],
      ['قميص', 'تيشيرت', 'shirt', 'tshirt'],
      ['لعبه', 'العاب', 'toy', 'game'],
      ['كتاب', 'book'],
    ].map((g) => g.flatMap((w) => tokensOf(w)));

    const normQ = normText(q);
    const qTokens = tokensOf(q);
    const expanded = new Set(qTokens);
    for (const group of SYNONYMS) {
      // Whole-token trigger only: substring triggers misfire on misspellings
      // (e.g. "hedphones" contains "phone" but must not expand to smartphones).
      if (group.some((w) => expanded.has(w))) group.forEach((w) => expanded.add(w));
    }

    let rows = all(`${PRODUCT_SELECT} WHERE p.is_active = 1 AND s.is_active = 1`);
    if (category && category.toLowerCase() !== 'all') {
      rows = rows.filter((r) => (r.category || '').toLowerCase() === category.toLowerCase());
    }
    if (storeSlug) rows = rows.filter((r) => r.store_slug === storeSlug);

    // "Did you mean" — closest catalog word for each mistyped token.
    const vocab = new Map();
    for (const r of all(`${PRODUCT_SELECT} WHERE p.is_active = 1 AND s.is_active = 1`)) {
      for (const tok of tokensOf(`${r.title} ${r.category} ${r.store_name}`)) {
        if (tok.length >= 3) vocab.set(tok, (vocab.get(tok) || 0) + 1);
      }
    }
    let correctedAny = false;
    const correctedTokens = qTokens.map((tok) => {
      if (vocab.has(tok) || tok.length < 4) return tok;
      let best = null;
      for (const [word, freq] of vocab) {
        const d = levenshtein(tok, word);
        if (d >= 1 && d <= thresholdFor(tok) && (!best || d < best.d || (d === best.d && freq > best.freq))) {
          best = { word, d, freq };
        }
      }
      if (best) { correctedAny = true; return best.word; }
      return tok;
    });
    const didYouMean = correctedAny ? correctedTokens.join(' ') : null;

    const scored = [];
    for (const r of rows) {
      const fields = [
        { tokens: tokensOf(r.title), w: 3, text: normText(r.title) },
        { tokens: [...tokensOf(r.category), ...tokensOf(r.store_name)], w: 2, text: normText(`${r.category} ${r.store_name}`) },
        { tokens: tokensOf(r.description), w: 1, text: normText(r.description) },
      ];
      let score = 0;
      for (const qt of expanded) {
        let best = 0;
        for (const f of fields) {
          for (const ft of f.tokens) {
            let s = 0;
            if (ft === qt) s = f.w * 10;
            else if ((ft.includes(qt) && qt.length >= 4) || (qt.includes(ft) && ft.length >= 5)) s = f.w * 6;
            else {
              const d = levenshtein(qt, ft);
              const thr = thresholdFor(qt);
              if (d >= 1 && d <= thr) s = f.w * (7 - d * 2);
            }
            if (s > best) best = s;
          }
        }
        score += best;
      }
      if (normQ && normText(r.title).includes(normQ)) score += 25;
      else if (normQ && normText(`${r.category} ${r.store_name}`).includes(normQ)) score += 12;
      if (score > 0) scored.push({ r, score });
    }

    const bySort = {
      price_asc: (a, b) => a.r.price_cents - b.r.price_cents,
      price_desc: (a, b) => b.r.price_cents - a.r.price_cents,
      newest: (a, b) => String(b.r.created_at).localeCompare(String(a.r.created_at)),
      rating: (a, b) => (b.r.rating - a.r.rating) || (b.r.rating_count - a.r.rating_count),
      featured: (a, b) => (b.r.rating_count - a.r.rating_count),
    };
    const sortFn = bySort[sort] || bySort.featured;
    const relevanceFirst = !['price_asc', 'price_desc', 'newest', 'rating'].includes(sort);
    scored.sort((a, b) => (relevanceFirst ? (b.score - a.score) : 0) || sortFn(a, b) || (b.score - a.score));

    const page = scored.slice(offset, offset + limit);
    return { products: page.map((x) => productJson(x.r)), total: scored.length, limit, offset, didYouMean };
  }

  const where = ['p.is_active = 1', 's.is_active = 1'];
  const params = [];
  if (category && category.toLowerCase() !== 'all') { where.push(`LOWER(p.category) = LOWER(?)`); params.push(category); }
  if (storeSlug) { where.push(`s.slug = ?`); params.push(storeSlug); }
  const whereSql = where.join(' AND ');

  const orderBy = {
    price_asc: 'p.price_cents ASC',
    price_desc: 'p.price_cents DESC',
    newest: 'p.created_at DESC, p.id DESC',
    rating: 'p.rating DESC, p.rating_count DESC',
    featured: 'p.rating_count DESC, p.id DESC',
  }[sort] || 'p.rating_count DESC, p.id DESC';

  const total = get(`SELECT COUNT(*) AS n FROM products p JOIN stores s ON s.id = p.store_id WHERE ${whereSql}`, ...params).n;
  const rows = all(`${PRODUCT_SELECT} WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`, ...params, limit, offset);
  return { products: rows.map((r) => productJson(r)), total, limit, offset, didYouMean: null };
}

/* --------------------------------- API ---------------------------------- */

async function handleApi(req, res, url) {
  const path = url.pathname;
  const method = req.method;

  if (path === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, service: 'jeepoo', time: new Date().toISOString(), emailProvider, devMode: isDev });
  }

  /* ---- Auth ---- */
  if (path === '/api/me' && method === 'GET') {
    const user = currentUser(req);
    return sendJson(res, 200, { user: publicUser(user), store: user ? storeJson(userStore(user)) : null });
  }

  if (path === '/api/me' && method === 'PATCH') {
    const user = requireUser(req);
    const body = await readJson(req);
    const name = str(body.name, 120) || user.name;
    const phone = str(body.phone, 40);
    const whatsapp = str(body.whatsapp, 40);
    if (whatsapp && !isValidWhatsApp(whatsapp)) throw bad('Enter a valid WhatsApp number (include country code, e.g. +96279xxxxxxx).');
    run(`UPDATE users SET name = ?, phone = ?, whatsapp = ? WHERE id = ?`, name, phone || user.phone || '', whatsapp || user.whatsapp || '', user.id);
    return sendJson(res, 200, { user: publicUser(get(`SELECT * FROM users WHERE id = ?`, user.id)) });
  }

  if (path === '/api/me/become-vendor' && method === 'POST') {
    const user = requireUser(req);
    if (user.role === 'buyer') run(`UPDATE users SET role = 'vendor' WHERE id = ?`, user.id);
    return sendJson(res, 200, { user: publicUser(get(`SELECT * FROM users WHERE id = ?`, user.id)) });
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const body = await readJson(req);
    const name = str(body.name, 120);
    const email = str(body.email, 200).toLowerCase();
    const password = String(body.password || '');
    const role = str(body.role, 20) === 'vendor' ? 'vendor' : 'buyer';
    const phone = str(body.phone, 40);
    const whatsapp = str(body.whatsapp, 40) || phone;
    if (!name) throw bad('Please enter your name.');
    if (!isEmail(email)) throw bad('Please enter a valid email address.');
    if (password.length < 8) throw bad('Password must be at least 8 characters.');
    if (whatsapp && !isValidWhatsApp(whatsapp)) throw bad('Enter a valid WhatsApp number, e.g. +96279xxxxxxx.');
    if (get(`SELECT id FROM users WHERE email = ?`, email)) throw new HttpError(409, 'An account with this email already exists. Please log in.');

    const { salt, hash } = hashPassword(password);
    const id = Number(run(
      `INSERT INTO users (name, email, password_hash, password_salt, role, phone, whatsapp) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      name, email, hash, salt, role, phone, normalizePhone(whatsapp),
    ).lastInsertRowid);
    const user = get(`SELECT * FROM users WHERE id = ?`, id);
    const token = createEmailToken(id, 'verify');
    await sendEmail(verificationEmail(user, token, appBaseUrl(req)));
    const session = createSession(id);
    return sendJson(res, 201, { user: publicUser(user) }, { 'Set-Cookie': session.cookie });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const body = await readJson(req);
    const email = str(body.email, 200).toLowerCase();
    const password = String(body.password || '');
    const user = get(`SELECT * FROM users WHERE email = ?`, email);
    if (!user || !verifyPassword(password, user.password_salt, user.password_hash)) {
      throw new HttpError(401, 'Email or password is incorrect.');
    }
    const session = createSession(user.id);
    return sendJson(res, 200, { user: publicUser(user), store: storeJson(userStore(user)) }, { 'Set-Cookie': session.cookie });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': destroySession(req) });
  }

  if (path === '/api/auth/verify' && method === 'POST') {
    const body = await readJson(req);
    const row = findEmailToken(str(body.token, 200), 'verify');
    if (!row) throw bad('This verification link is invalid or has expired. Request a new one from your account page.');
    consumeEmailToken(row.id);
    run(`UPDATE users SET email_verified_at = datetime('now') WHERE id = ?`, row.user_id);
    const user = get(`SELECT * FROM users WHERE id = ?`, row.user_id);
    await sendEmail(welcomeEmail(user));
    return sendJson(res, 200, { user: publicUser(user) });
  }

  if (path === '/api/auth/resend-verification' && method === 'POST') {
    const user = requireUser(req);
    if (user.email_verified_at) return sendJson(res, 200, { ok: true, message: 'Your email is already verified.' });
    const token = createEmailToken(user.id, 'verify');
    await sendEmail(verificationEmail(user, token, appBaseUrl(req)));
    return sendJson(res, 200, { ok: true, message: 'Verification email sent.' });
  }

  if (path === '/api/auth/forgot' && method === 'POST') {
    const body = await readJson(req);
    const email = str(body.email, 200).toLowerCase();
    const user = get(`SELECT * FROM users WHERE email = ?`, email);
    if (user) {
      const token = createEmailToken(user.id, 'reset');
      await sendEmail(resetEmail(user, token, appBaseUrl(req)));
    }
    // Same response either way — do not reveal whether the account exists.
    return sendJson(res, 200, { ok: true, message: 'If an account exists for that email, a password reset link has been sent.' });
  }

  if (path === '/api/auth/reset' && method === 'POST') {
    const body = await readJson(req);
    const password = String(body.password || '');
    if (password.length < 8) throw bad('Password must be at least 8 characters.');
    const row = findEmailToken(str(body.token, 200), 'reset');
    if (!row) throw bad('This reset link is invalid or has expired. Request a new one.');
    consumeEmailToken(row.id);
    const { salt, hash } = hashPassword(password);
    run(`UPDATE users SET password_hash = ?, password_salt = ?, email_verified_at = COALESCE(email_verified_at, datetime('now')) WHERE id = ?`, hash, salt, row.user_id);
    run(`DELETE FROM sessions WHERE user_id = ?`, row.user_id);
    return sendJson(res, 200, { ok: true, message: 'Password updated. Please log in with your new password.' });
  }

  /* ---- Catalogue & policy ---- */
  if (path === '/api/policy/prohibited' && method === 'GET') {
    return sendJson(res, 200, publicPolicy());
  }

  if (path === '/api/categories' && method === 'GET') {
    const rows = all(`SELECT c.*, COUNT(p.id) AS product_count FROM categories c
      LEFT JOIN products p ON LOWER(p.category) = LOWER(c.name) AND p.is_active = 1 GROUP BY c.id ORDER BY c.name`);
    return sendJson(res, 200, { categories: rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, icon: r.icon || '', productCount: Number(r.product_count) })) });
  }

  if (path === '/api/products' && method === 'GET') {
    return sendJson(res, 200, listProducts(url));
  }

  let m;
  if ((m = path.match(/^\/api\/products\/(\d+)\/reviews$/))) {
    const productId = Number(m[1]);
    const product = get(`${PRODUCT_SELECT} WHERE p.id = ? AND p.is_active = 1`, productId);
    if (!product) throw notFound('Product not found.');
    if (method === 'GET') {
      const reviews = all(`SELECT * FROM reviews WHERE product_id = ? ORDER BY created_at DESC`, productId);
      return sendJson(res, 200, { reviews: reviews.map((r) => ({ id: r.id, authorName: r.author_name || 'Customer', rating: r.rating, comment: r.comment || '', createdAt: r.created_at })) });
    }
    if (method === 'POST') {
      const user = requireUser(req);
      const body = await readJson(req);
      const rating = intInRange(body.rating, 1, 5, 0);
      if (!rating) throw bad('Please choose a rating from 1 to 5.');
      const comment = str(body.comment, 500);
      const existing = get(`SELECT id FROM reviews WHERE product_id = ? AND user_id = ?`, productId, user.id);
      if (existing) {
        run(`UPDATE reviews SET rating = ?, comment = ? WHERE id = ?`, rating, comment, existing.id);
      } else {
        run(`INSERT INTO reviews (product_id, user_id, author_name, rating, comment) VALUES (?, ?, ?, ?, ?)`, productId, user.id, user.name, rating, comment);
      }
      const agg = get(`SELECT AVG(rating) AS a, COUNT(*) AS n FROM reviews WHERE product_id = ?`, productId);
      run(`UPDATE products SET rating = ?, rating_count = ? WHERE id = ?`, Math.round((agg.a || 0) * 10) / 10, agg.n, productId);
      return sendJson(res, 201, { ok: true });
    }
  }

  if ((m = path.match(/^\/api\/products\/(\d+)$/))) {
    const productId = Number(m[1]);
    if (method === 'GET') {
      const row = get(`${PRODUCT_SELECT} WHERE p.id = ? AND p.is_active = 1`, productId);
      if (!row) throw notFound('Product not found.');
      const product = productJson(row, true);
      product.related = all(`${PRODUCT_SELECT} WHERE p.is_active = 1 AND p.id != ? AND (p.store_id = ? OR LOWER(p.category) = LOWER(?)) ORDER BY p.rating_count DESC LIMIT 4`,
        productId, row.store_id, row.category || '').map((r) => productJson(r));
      return sendJson(res, 200, { product });
    }
    if (method === 'PATCH' || method === 'PUT') {
      const user = requireUser(req);
      const row = get(`SELECT * FROM products WHERE id = ?`, productId);
      if (!row) throw notFound('Product not found.');
      if (user.role !== 'admin' && get(`SELECT id FROM stores WHERE id = ? AND owner_id = ?`, row.store_id, user.id) === undefined) throw forbidden('This product belongs to another store.');
      const body = await readJson(req);
      const title = body.title !== undefined ? str(body.title, 200) : row.title;
      if (!title) throw bad('Title is required.');
      const priceCents = (body.price !== undefined || body.priceCents !== undefined)
        ? toCents(body.price, body.priceCents !== undefined ? body.priceCents : undefined) : row.price_cents;
      const compare = body.compareAt !== undefined || body.compareAtCents !== undefined
        ? (body.compareAt === null || body.compareAt === '' || body.compareAtCents === null ? null : toCents(body.compareAt, body.compareAtCents))
        : row.compare_at_cents;
      const stock = body.stock !== undefined ? intInRange(body.stock, 0, 1000000, row.stock) : row.stock;
      const imageUrl = body.imageUrl !== undefined ? str(body.imageUrl, 600) : row.image_url;
      const hit = checkForbidden(
        title,
        body.description !== undefined ? str(body.description, 2000) : row.description,
        body.category !== undefined ? str(body.category, 80) : row.category,
        body.badge !== undefined ? str(body.badge, 40) : row.badge,
      );
      if (hit) throw bad(forbiddenMessage(hit));
      run(`UPDATE products SET title = ?, description = ?, price_cents = ?, compare_at_cents = ?, category = ?, stock = ?, image_url = ?, badge = ?, updated_at = datetime('now') WHERE id = ?`,
        title,
        body.description !== undefined ? str(body.description, 2000) : row.description,
        priceCents, compare,
        body.category !== undefined ? str(body.category, 80) : row.category,
        stock, imageUrl,
        body.badge !== undefined ? str(body.badge, 40) : row.badge,
        productId);
      if (Array.isArray(body.images)) {
        run(`DELETE FROM product_images WHERE product_id = ?`, productId);
        body.images.filter((u) => /^https?:\/\//i.test(String(u))).slice(0, 6)
          .forEach((u, i) => run(`INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)`, productId, String(u), i));
      }
      return sendJson(res, 200, { product: productJson(get(`${PRODUCT_SELECT} WHERE p.id = ?`, productId)) });
    }
    if (method === 'DELETE') {
      const user = requireUser(req);
      const row = get(`SELECT * FROM products WHERE id = ?`, productId);
      if (!row) throw notFound('Product not found.');
      if (user.role !== 'admin' && get(`SELECT id FROM stores WHERE id = ? AND owner_id = ?`, row.store_id, user.id) === undefined) throw forbidden();
      run(`UPDATE products SET is_active = 0 WHERE id = ?`, productId);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (path === '/api/products' && method === 'POST') {
    const user = requireUser(req);
    const body = await readJson(req);
    req._adminStoreId = body.storeId || body.store_id;
    const { store } = requireStore(req);
    const title = str(body.title, 200);
    if (!title) throw bad('Product title is required.');
    const hit = checkForbidden(title, body.description, body.category, body.badge);
    if (hit) throw bad(forbiddenMessage(hit));
    const priceCents = toCents(body.price, body.priceCents);
    if (priceCents <= 0) throw bad('Price must be greater than zero.');
    const imageUrl = str(body.imageUrl, 600);
    const stock = intInRange(body.stock, 0, 1000000, 0);
    const info = run(
      `INSERT INTO products (store_id, title, description, price_cents, compare_at_cents, category, stock, image_url, badge)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      store.id, title, str(body.description, 2000), priceCents,
      (body.compareAt || body.compareAtCents) ? toCents(body.compareAt, body.compareAtCents) : null,
      str(body.category, 80), stock, imageUrl, str(body.badge, 40),
    );
    const pid = Number(info.lastInsertRowid);
    const images = Array.isArray(body.images) ? body.images.filter((u) => /^https?:\/\//i.test(String(u))).slice(0, 6) : [];
    if (imageUrl && !images.includes(imageUrl)) images.unshift(imageUrl);
    images.forEach((u, i) => run(`INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, ?)`, pid, String(u), i));
    return sendJson(res, 201, { product: productJson(get(`${PRODUCT_SELECT} WHERE p.id = ?`, pid)) });
  }

  /* ---- Stores (tenants) ---- */
  if (path === '/api/stores' && method === 'GET') {
    const q = str(url.searchParams.get('q'), 100);
    const rows = q
      ? all(`${STORE_SELECT} WHERE s.is_active = 1 AND (s.name LIKE ? OR s.tagline LIKE ? OR s.description LIKE ?) GROUP BY s.id ORDER BY s.name`, `%${q}%`, `%${q}%`, `%${q}%`)
      : all(`${STORE_SELECT} WHERE s.is_active = 1 GROUP BY s.id ORDER BY s.name`);
    return sendJson(res, 200, { stores: rows.map(storeJson) });
  }

  if (path === '/api/stores/mine' && method === 'GET') {
    const user = requireUser(req);
    const store = userStore(user);
    if (!store) throw new HttpError(404, 'You do not have a store yet.');
    return sendJson(res, 200, { store: storeJson(get(`${STORE_SELECT} WHERE s.id = ? GROUP BY s.id`, store.id)) });
  }

  if (path === '/api/stores' && method === 'POST') {
    const user = requireUser(req);
    if (user.role === 'buyer') throw bad('Switch to a seller account first (Account page → Become a seller), then create your store.');
    if (user.role !== 'vendor' && user.role !== 'admin') throw forbidden();
    if (userStore(user)) throw new HttpError(409, 'You already have a store. Edit it from your vendor dashboard.');
    const body = await readJson(req);
    const name = str(body.name, 120);
    const whatsapp = str(body.whatsapp, 40);
    if (!name) throw bad('Store name is required.');
    if (!isValidWhatsApp(whatsapp)) throw bad('Enter a valid WhatsApp number for your store (e.g. +96279xxxxxxx). Buyers will message this number.');
    if (body.agreePolicy !== true && body.agree_policy !== true) {
      throw bad('Please confirm you agree not to list prohibited items under Jordanian law and the Jeepoo policy. | يرجى التأكيد على الموافقة على عدم إدراج أصناف محظورة بموجب القانون الأردني وسياسة Jeepoo.');
    }
    const slug = uniqueSlug(str(body.slug, 60) || name);
    const info = run(
      `INSERT INTO stores (owner_id, slug, name, tagline, description, whatsapp, phone, email, logo_url, cover_url, accent_color)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      user.id, slug, name, str(body.tagline, 200), str(body.description, 1000),
      normalizePhone(whatsapp), str(body.phone, 40) || normalizePhone(whatsapp),
      str(body.email, 200).toLowerCase() || user.email,
      str(body.logoUrl, 600), str(body.coverUrl, 600),
      /^#[0-9a-f]{6}$/i.test(str(body.accentColor, 20)) ? str(body.accentColor, 20) : '#ea580c',
    );
    const store = get(`SELECT * FROM stores WHERE id = ?`, Number(info.lastInsertRowid));
    return sendJson(res, 201, { store: storeJson(store) });
  }

  if (path === '/api/stores/mine' && (method === 'PUT' || method === 'PATCH')) {
    const { store } = requireStore(req);
    const body = await readJson(req);
    const whatsapp = body.whatsapp !== undefined ? str(body.whatsapp, 40) : store.whatsapp;
    if (!isValidWhatsApp(whatsapp)) throw bad('Enter a valid WhatsApp number for your store.');
    const name = body.name !== undefined ? str(body.name, 120) : store.name;
    if (!name) throw bad('Store name is required.');
    let slug = store.slug;
    if (body.slug !== undefined && str(body.slug, 60)) {
      const wanted = slugify(body.slug);
      const clash = get(`SELECT id FROM stores WHERE slug = ? AND id != ?`, wanted, store.id);
      slug = clash ? wanted : wanted;
      if (clash) throw new HttpError(409, 'That store URL is already taken. Choose another.');
    }
    run(`UPDATE stores SET slug = ?, name = ?, tagline = ?, description = ?, whatsapp = ?, phone = ?, email = ?, logo_url = ?, cover_url = ?, accent_color = ?
         WHERE id = ?`,
      slug, name,
      body.tagline !== undefined ? str(body.tagline, 200) : store.tagline,
      body.description !== undefined ? str(body.description, 1000) : store.description,
      normalizePhone(whatsapp),
      body.phone !== undefined ? str(body.phone, 40) : store.phone,
      body.email !== undefined ? str(body.email, 200).toLowerCase() : store.email,
      body.logoUrl !== undefined ? str(body.logoUrl, 600) : store.logo_url,
      body.coverUrl !== undefined ? str(body.coverUrl, 600) : store.cover_url,
      body.accentColor !== undefined && /^#[0-9a-f]{6}$/i.test(str(body.accentColor, 20)) ? str(body.accentColor, 20) : store.accent_color,
      store.id);
    return sendJson(res, 200, { store: storeJson(get(`SELECT * FROM stores WHERE id = ?`, store.id)) });
  }

  if ((m = path.match(/^\/api\/stores\/([a-z0-9\u0627-\u064a-]+)$/i)) && method === 'GET') {
    const row = get(`${STORE_SELECT} WHERE s.slug = ? AND s.is_active = 1 GROUP BY s.id`, m[1]);
    if (!row) throw notFound('Store not found.');
    const store = storeJson(row);
    store.products = all(`${PRODUCT_SELECT} WHERE p.store_id = ? AND p.is_active = 1 ORDER BY p.rating_count DESC`, row.id).map((r) => productJson(r));
    return sendJson(res, 200, { store });
  }

  /* ---- WhatsApp inquiries ---- */
  if (path === '/api/inquiries' && method === 'POST') {
    const body = await readJson(req);
    const user = currentUser(req);
    let product = null;
    let store = null;
    if (body.productId || body.product_id) {
      product = get(`SELECT * FROM products WHERE id = ? AND is_active = 1`, Number(body.productId || body.product_id));
      if (!product) throw notFound('Product not found.');
      store = get(`SELECT * FROM stores WHERE id = ?`, product.store_id);
    } else if (body.storeId || body.store_id || body.storeSlug) {
      store = (body.storeSlug)
        ? get(`SELECT * FROM stores WHERE slug = ?`, str(body.storeSlug, 80))
        : get(`SELECT * FROM stores WHERE id = ?`, Number(body.storeId || body.store_id));
      if (!store) throw notFound('Store not found.');
    } else {
      throw bad('Tell us which product or store this message is about.');
    }

    const buyerName = str(body.name || body.buyerName, 120) || user?.name || '';
    const buyerPhoneRaw = str(body.phone || body.buyerPhone, 40) || user?.phone || user?.whatsapp || '';
    const buyerEmail = (str(body.email || body.buyerEmail, 200).toLowerCase() || user?.email || '');
    const message = str(body.message, 1000);
    if (!buyerPhoneRaw || !isValidWhatsApp(buyerPhoneRaw)) {
      throw bad('Please add your WhatsApp number so the seller can reply to you.');
    }
    if (buyerEmail && !isEmail(buyerEmail)) throw bad('Please enter a valid email address.');
    if (!message && !product) throw bad('Please write a message for the seller.');

    const buyerPhone = normalizePhone(buyerPhoneRaw);
    const finalMessage = message || `Hi ${store.name}, I'm interested in "${product.title}" (${formatMoney(product.price_cents)}). Is it available?`;
    const info = run(
      `INSERT INTO inquiries (store_id, product_id, user_id, buyer_name, buyer_phone, buyer_email, message)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      store.id, product?.id || null, user?.id || null, buyerName, buyerPhone, buyerEmail, finalMessage,
    );
    const inquiry = get(`SELECT i.*, p.title AS product_title FROM inquiries i LEFT JOIN products p ON p.id = i.product_id WHERE i.id = ?`, Number(info.lastInsertRowid));

    const owner = get(`SELECT * FROM users WHERE id = ?`, store.owner_id);
    const mail = inquiryVendorEmail(inquiry, store, product);
    if (mail.to && isEmail(mail.to)) await sendEmail(mail);

    return sendJson(res, 201, {
      inquiry: inquiryJson(inquiry),
      whatsappUrl: waLink(store.whatsapp, `Hi ${store.name} — message from Jeepoo:\n\n${finalMessage}\n\nName: ${buyerName || '-'}\nMy WhatsApp: ${buyerPhone}${product ? `\nProduct: ${product.title} (${formatMoney(product.price_cents)})\n${appBaseUrl(req)}/#/product/${product.id}` : ''}`),
    });
  }

  if (path === '/api/vendor/inquiries' && method === 'GET') {
    const { store } = requireStore(req);
    const rows = all(`SELECT i.*, p.title AS product_title FROM inquiries i LEFT JOIN products p ON p.id = i.product_id WHERE i.store_id = ? ORDER BY i.created_at DESC LIMIT 100`, store.id);
    return sendJson(res, 200, { inquiries: rows.map(inquiryJson) });
  }

  if ((m = path.match(/^\/api\/vendor\/inquiries\/(\d+)$/)) && method === 'PATCH') {
    const { store } = requireStore(req);
    const body = await readJson(req);
    const status = str(body.status, 20);
    if (!['new', 'read', 'replied', 'archived'].includes(status)) throw bad('Invalid inquiry status.');
    const row = get(`SELECT * FROM inquiries WHERE id = ? AND store_id = ?`, Number(m[1]), store.id);
    if (!row) throw notFound('Inquiry not found.');
    run(`UPDATE inquiries SET status = ? WHERE id = ?`, status, row.id);
    return sendJson(res, 200, { ok: true });
  }

  /* ---- Orders ---- */
  if (path === '/api/orders' && method === 'POST') {
    const body = await readJson(req);
    const user = currentUser(req);
    const customer = body.customer || {};
    const customerName = str(customer.name || body.name, 120) || user?.name || '';
    const customerPhoneRaw = str(customer.phone || body.phone, 40) || user?.phone || user?.whatsapp || '';
    const customerEmail = str(customer.email || body.email, 200).toLowerCase() || user?.email || '';
    const address = str(customer.address || body.address, 300);
    const notes = str(customer.notes || body.notes, 500);
    const lang = (str(body.lang || customer.lang, 10) === 'ar') ? 'ar' : 'en';
    if (!customerName) throw bad('Please enter your full name.');
    if (!isValidWhatsApp(customerPhoneRaw)) throw bad('Please enter a valid WhatsApp number so sellers can reach you.');
    if (customerEmail && !isEmail(customerEmail)) throw bad('Please enter a valid email address.');
    const itemsIn = Array.isArray(body.items) ? body.items : [];
    if (!itemsIn.length) throw bad('Your cart is empty.');

    // Resolve + price server-side (never trust client prices)
    const resolved = [];
    for (const item of itemsIn) {
      const pid = Number(item.productId || item.product_id || item.id);
      const qty = intInRange(item.quantity ?? item.qty, 1, 99, 0);
      if (!pid || !qty) throw bad('Invalid cart item.');
      const product = get(`SELECT * FROM products WHERE id = ? AND is_active = 1`, pid);
      if (!product) throw notFound('A product in your cart is no longer available.');
      if (product.stock <= 0) throw bad(`"${product.title}" is out of stock.`);
      if (qty > product.stock) throw bad(`Only ${product.stock} × "${product.title}" available.`);
      resolved.push({ product, quantity: qty });
    }

    // Split by store (tenant): one order per seller, like Amazon marketplace
    const byStore = new Map();
    for (const r of resolved) {
      if (!byStore.has(r.product.store_id)) byStore.set(r.product.store_id, []);
      byStore.get(r.product.store_id).push(r);
    }

    const created = [];
    const emailJobs = [];
    run('BEGIN');
    try {
      for (const [storeId, lines] of byStore.entries()) {
        const store = get(`SELECT * FROM stores WHERE id = ?`, storeId);
        const subtotal = lines.reduce((sum, l) => sum + l.product.price_cents * l.quantity, 0);
        const delivery = subtotal >= 5000 ? 0 : 300; // Free delivery per store over 50 JOD
        const total = subtotal + delivery;
        let code = newOrderCode();
        let guard = 0;
        while (get(`SELECT id FROM orders WHERE code = ?`, code) && guard++ < 10) code = newOrderCode();
        const info = run(
          `INSERT INTO orders (code, buyer_user_id, store_id, customer_name, customer_phone, customer_email, address, notes, subtotal_cents, delivery_cents, total_cents, lang)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          code, user?.id || null, storeId, customerName, normalizePhone(customerPhoneRaw), customerEmail, address, notes, subtotal, delivery, total, lang,
        );
        const orderId = Number(info.lastInsertRowid);
        for (const l of lines) {
          run(`INSERT INTO order_items (order_id, product_id, store_id, title, price_cents, quantity, image_url) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            orderId, l.product.id, storeId, l.product.title, l.product.price_cents, l.quantity, l.product.image_url || '');
          run(`UPDATE products SET stock = MAX(stock - ?, 0) WHERE id = ?`, l.quantity, l.product.id);
        }
        const orderRow = get(`SELECT * FROM orders WHERE id = ?`, orderId);
        created.push(orderRow);
        const owner = get(`SELECT * FROM users WHERE id = ?`, store.owner_id);
        const orderItems = all(`SELECT * FROM order_items WHERE order_id = ?`, orderId);
        emailJobs.push({ orderRow, orderItems, store, owner });
      }
      run('COMMIT');
    } catch (err) {
      try { run('ROLLBACK'); } catch {}
      throw err;
    }

    for (const job of emailJobs) {
      if (customerEmail) await sendEmail(orderBuyerEmail(job.orderRow, job.orderItems));
      const vendorMail = orderVendorEmail(job.orderRow, job.orderItems, job.store, job.owner);
      if (vendorMail.to && isEmail(vendorMail.to)) await sendEmail(vendorMail);
    }

    return sendJson(res, 201, { orders: created.map(orderJson) });
  }

  if (path === '/api/my/orders' && method === 'GET') {
    const user = requireUser(req);
    const rows = all(`SELECT * FROM orders WHERE buyer_user_id = ? ORDER BY created_at DESC LIMIT 100`, user.id);
    return sendJson(res, 200, { orders: rows.map(orderJson) });
  }

  if (path === '/api/orders/track' && method === 'GET') {
    const code = str(url.searchParams.get('code'), 40).toUpperCase();
    const phone = normalizePhone(url.searchParams.get('phone') || '');
    if (!code || !phone) throw bad('Enter your order code and the WhatsApp number used at checkout.');
    const row = get(`SELECT * FROM orders WHERE UPPER(code) = ?`, code);
    // Phone check is a light guard for guests (last 9 digits) — orders are not payment data.
    const samePhone = row && (normalizePhone(row.customer_phone) === phone || normalizePhone(row.customer_phone).endsWith(phone.slice(-9)));
    if (!row || !samePhone) throw notFound('Order not found. Check the code and phone number.');
    return sendJson(res, 200, { order: orderJson(row) });
  }

  if (path === '/api/vendor/orders' && method === 'GET') {
    const { store } = requireStore(req);
    const rows = all(`SELECT * FROM orders WHERE store_id = ? ORDER BY created_at DESC LIMIT 100`, store.id);
    return sendJson(res, 200, { orders: rows.map(orderJson) });
  }

  if ((m = path.match(/^\/api\/vendor\/orders\/(\d+)\/status$/)) && method === 'PATCH') {
    const { store } = requireStore(req);
    const body = await readJson(req);
    const status = str(body.status, 20);
    if (!['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'].includes(status)) throw bad('Invalid order status.');
    const row = get(`SELECT * FROM orders WHERE id = ? AND store_id = ?`, Number(m[1]), store.id);
    if (!row) throw notFound('Order not found.');
    run(`UPDATE orders SET status = ?, updated_at = datetime('now') WHERE id = ?`, status, row.id);
    return sendJson(res, 200, { order: orderJson(get(`SELECT * FROM orders WHERE id = ?`, row.id)) });
  }

  /* ---- Voice: server STT/TTS + Gemini Live token ---- */
  if (path === '/api/voice/status' && method === 'GET') {
    return sendJson(res, 200, voiceStatus(process.env));
  }

  if (path === '/api/voice/stt' && method === 'POST') {
    const user = currentUser(req);
    if (!checkVoiceRateLimit('voice-stt', voiceIdentity(req, user?.id), user ? 10 : 5, user ? 80 : 30)) {
      return sendJson(res, 429, { error: 'rate_limited' });
    }
    const provider = resolveSttProvider(process.env);
    if (!provider) return sendJson(res, 503, { error: 'voice_not_configured' });
    let form = null;
    try {
      const ct = req.headers['content-type'] || '';
      if (ct.includes('multipart/form-data')) {
        const buf = await readRawBuffer(req);
        const parsed = new Request('http://jeepoo.local/api/voice/stt', { method: 'POST', headers: { 'content-type': ct }, body: buf });
        form = await parsed.formData();
      }
    } catch { form = null; }
    const upload = form?.get('audio');
    if (!upload || typeof upload !== 'object' || typeof upload.arrayBuffer !== 'function') {
      return sendJson(res, 400, { error: 'invalid_request' });
    }
    const localeRaw = String(form.get('locale') ?? 'ar');
    const locale = (localeRaw === 'en' ? 'en' : 'ar');
    try {
      const head = new Uint8Array(await upload.slice(0, 16).arrayBuffer());
      validateAudioUpload({ size: upload.size, type: upload.type || '' }, head);
      const text = await transcribeWithProvider({
        provider, audio: upload,
        fileName: upload.name || (upload.type?.includes('mp4') ? 'speech.mp4' : 'speech.webm'),
        locale, env: process.env,
      });
      return sendJson(res, 200, { text: sanitizeTranscript(text), provider });
    } catch (e) {
      return voiceErrorResponse(res, e);
    }
  }

  if (path === '/api/voice/tts' && method === 'POST') {
    const user = currentUser(req);
    if (!checkVoiceRateLimit('voice-tts', voiceIdentity(req, user?.id), user ? 30 : 12, user ? 200 : 80)) {
      return sendJson(res, 429, { error: 'rate_limited' });
    }
    let body;
    try { body = await readJson(req); } catch { return sendJson(res, 400, { error: 'invalid_request' }); }
    if (typeof body.text !== 'string') return sendJson(res, 400, { error: 'invalid_request' });
    const locale = body.locale === 'en' ? 'en' : 'ar';
    try {
      const text = validateTtsText(body.text);
      const provider = resolveTtsProvider(process.env);
      if (!provider) return sendJson(res, 503, { error: 'voice_not_configured' });
      const { audio, contentType } = await synthesizeWithProvider({ provider, text, locale, env: process.env });
      res.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
      res.end(Buffer.from(audio));
      return;
    } catch (e) {
      return voiceErrorResponse(res, e);
    }
  }

  if (path === '/api/voice/live-token' && method === 'POST') {
    const user = currentUser(req);
    if (!checkVoiceRateLimit('voice-live-token', voiceIdentity(req, user?.id), user ? 4 : 3, user ? 30 : 12)) {
      return sendJson(res, 429, { error: 'rate_limited' });
    }
    if (!process.env.GEMINI_API_KEY) return sendJson(res, 503, { error: 'voice_not_configured' });
    let locale = 'ar';
    try {
      const body = await readJson(req);
      if (body.locale === 'en') locale = 'en';
    } catch { /* default ar */ }
    try {
      const out = await mintLiveToken(locale, process.env);
      return sendJson(res, 200, out, { 'Cache-Control': 'no-store' });
    } catch (e) {
      return voiceErrorResponse(res, e);
    }
  }

  /* ---- Reports (prohibited / unsafe listings) ---- */
  if (path === '/api/reports' && method === 'POST') {
    const body = await readJson(req);
    const user = currentUser(req);
    const productId = Number(body.productId || body.product_id || 0) || null;
    const storeId = Number(body.storeId || body.store_id || 0) || null;
    const reason = str(body.reason, 30) || 'other';
    if (!['prohibited', 'counterfeit', 'unsafe', 'scam', 'other'].includes(reason)) throw bad('Invalid report reason.');
    if (!productId && !storeId) throw bad('Tell us which product or store you are reporting.');
    const product = productId ? get(`SELECT * FROM products WHERE id = ?`, productId) : null;
    const store = storeId ? get(`SELECT * FROM stores WHERE id = ?`, storeId) : (product ? get(`SELECT * FROM stores WHERE id = ?`, product.store_id) : null);
    if (!product && !store) throw notFound('Product or store not found.');
    const info = run(
      `INSERT INTO reports (product_id, store_id, reporter_user_id, reporter_name, reporter_contact, reason, details)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      product?.id || null, store?.id || null, user?.id || null,
      str(body.name, 120) || user?.name || '', str(body.contact, 200) || user?.email || '',
      reason, str(body.details, 500),
    );
    const hit = product ? checkForbidden(product.title, product.description, product.category) : null;
    return sendJson(res, 201, {
      ok: true,
      reportId: Number(info.lastInsertRowid),
      flaggedCategory: hit ? { titleAr: hit.titleAr, titleEn: hit.titleEn } : null,
    });
  }

  if (path === '/api/admin/reports' && method === 'GET') {
    const user = requireUser(req);
    if (user.role !== 'admin') throw forbidden('Admin access required.');
    const reports = all(`SELECT r.*, p.title AS product_title, s.name AS store_name
      FROM reports r LEFT JOIN products p ON p.id = r.product_id LEFT JOIN stores s ON s.id = r.store_id
      ORDER BY r.created_at DESC LIMIT 100`);
    return sendJson(res, 200, { reports });
  }

  if ((m = path.match(/^\/api\/admin\/reports\/(\d+)\/action$/)) && method === 'POST') {
    const user = requireUser(req);
    if (user.role !== 'admin') throw forbidden('Admin access required.');
    const body = await readJson(req);
    const action = str(body.action, 20);
    const report = get(`SELECT * FROM reports WHERE id = ?`, Number(m[1]));
    if (!report) throw notFound('Report not found.');
    if (action === 'hide') {
      if (report.product_id) run(`UPDATE products SET is_active = 0, updated_at = datetime('now') WHERE id = ?`, report.product_id);
      run(`UPDATE reports SET status = 'hidden' WHERE id = ?`, report.id);
    } else if (action === 'dismiss') {
      run(`UPDATE reports SET status = 'dismissed' WHERE id = ?`, report.id);
    } else {
      throw bad('Action must be hide or dismiss.');
    }
    return sendJson(res, 200, { ok: true });
  }

  /* ---- Vendor dashboard + Admin ---- */
  if (path === '/api/vendor/dashboard' && method === 'GET') {
    const user = requireUser(req);
    const store = userStore(user);
    if (!store) {
      return sendJson(res, 200, { user: publicUser(user), store: null, stats: null, products: [], orders: [], inquiries: [] });
    }
    const products = all(`${PRODUCT_SELECT} WHERE p.store_id = ? ORDER BY p.updated_at DESC, p.id DESC`, store.id).map((r) => productJson(r));
    const orders = all(`SELECT * FROM orders WHERE store_id = ? ORDER BY created_at DESC LIMIT 50`, store.id).map(orderJson);
    const inquiries = all(`SELECT i.*, p.title AS product_title FROM inquiries i LEFT JOIN products p ON p.id = i.product_id WHERE i.store_id = ? ORDER BY i.created_at DESC LIMIT 50`, store.id).map(inquiryJson);
    const revenue = get(`SELECT COALESCE(SUM(total_cents),0) AS s FROM orders WHERE store_id = ? AND status != 'cancelled'`, store.id).s;
    return sendJson(res, 200, {
      user: publicUser(user),
      store: storeJson(get(`${STORE_SELECT} WHERE s.id = ? GROUP BY s.id`, store.id)),
      stats: {
        products: get(`SELECT COUNT(*) AS n FROM products WHERE store_id = ? AND is_active = 1`, store.id).n,
        pendingOrders: get(`SELECT COUNT(*) AS n FROM orders WHERE store_id = ? AND status = 'pending'`, store.id).n,
        newInquiries: get(`SELECT COUNT(*) AS n FROM inquiries WHERE store_id = ? AND status = 'new'`, store.id).n,
        revenueCents: revenue,
      },
      products, orders, inquiries,
    });
  }

  if (path === '/api/admin/overview' && method === 'GET') {
    const user = requireUser(req);
    if (user.role !== 'admin') throw forbidden('Admin access required.');
    const users = all(`SELECT * FROM users ORDER BY created_at DESC LIMIT 100`).map(publicUser);
    const stores = all(`${STORE_SELECT} LEFT JOIN users u ON u.id = s.owner_id GROUP BY s.id ORDER BY s.created_at DESC`).map((r) => storeJson({ ...r, owner_email: r.email }));
    const orders = all(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 30`).map(orderJson);
    const emails = all(`SELECT id, recipient, subject, provider, status, created_at FROM emails ORDER BY id DESC LIMIT 30`);
    const reports = all(`SELECT r.*, p.title AS product_title, s.name AS store_name FROM reports r LEFT JOIN products p ON p.id = r.product_id LEFT JOIN stores s ON s.id = r.store_id ORDER BY r.created_at DESC LIMIT 50`);
    return sendJson(res, 200, {
      counts: {
        users: get(`SELECT COUNT(*) AS n FROM users`).n,
        stores: get(`SELECT COUNT(*) AS n FROM stores`).n,
        products: get(`SELECT COUNT(*) AS n FROM products WHERE is_active = 1`).n,
        orders: get(`SELECT COUNT(*) AS n FROM orders`).n,
        inquiries: get(`SELECT COUNT(*) AS n FROM inquiries`).n,
        emails: get(`SELECT COUNT(*) AS n FROM emails`).n,
      },
      users, stores, orders, emails, reports,
    });
  }

  if (path === '/api/dev/emails' && method === 'GET') {
    if (!isDev) throw notFound('Not available in production.');
    const emails = all(`SELECT * FROM emails ORDER BY id DESC LIMIT 30`);
    return sendJson(res, 200, { emails, provider: emailProvider });
  }

  throw notFound('API route not found.');
}

/* ------------------------------- Static --------------------------------- */

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  let filePath = pathname === '/' ? join(publicDir, 'index.html') : join(publicDir, normalize(pathname).replace(/^(\.\.[\/\\])+/, ''));
  if (!filePath.startsWith(publicDir) || !existsSync(filePath) || !statSync(filePath).isFile()) {
    // SPA fallback for client routes
    if (!extname(pathname)) filePath = join(publicDir, 'index.html');
    else return sendJson(res, 404, { error: 'File not found.' });
  }
  const ext = extname(filePath).toLowerCase();
  const body = readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': body.length,
    'Cache-Control': (ext === '.html' || ext === '.js' || ext === '.css') ? 'no-cache' : 'public, max-age=3600',
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

/* -------------------------------- Server -------------------------------- */

seedIfEmpty();

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      serveStatic(req, res, decodeURIComponent(url.pathname));
    } else {
      throw notFound('Method not allowed.');
    }
  } catch (err) {
    if (err instanceof HttpError) {
      sendJson(res, err.status, { error: err.message });
    } else {
      console.error(err);
      sendJson(res, 500, { error: 'Something went wrong. Please try again.' });
    }
  }
});

server.listen(PORT, () => {
  console.log(`\nJeepoo running at http://localhost:${PORT}`);
  console.log(`Email provider: ${emailProvider}${isDev ? ' (dev outbox — see Dev Emails page)' : ''}`);
  if (isDev) {
    console.log('Demo accounts: buyer@jeepoo.local / Buyer12345! · tech@jeepoo.local / Vendor12345! · admin@jeepoo.local / Admin12345!');
  }
});
