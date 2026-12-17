/* End-to-end smoke test against a running Jeepoo server.
   Usage: npm start  (in one terminal)  then  npm test  (in another)
   Override the base URL with JEEPOO_BASE=http://localhost:3000 */
const BASE = process.env.JEEPOO_BASE || 'http://localhost:3000';
let passed = 0;
const failures = [];

function check(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ok  ${name}`); }
  else { failures.push(name); console.log(`FAIL  ${name} ${extra}`); }
}

async function call(path, { method = 'GET', body, cookie } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  return { status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0] || cookie };
}

const stamp = Date.now();
const uniqueEmail = `smoke-${stamp}@jeepoo.local`;

console.log(`Jeepoo smoke test against ${BASE}\n`);

let r = await call('/api/health');
check('health endpoint', r.status === 200 && r.data.ok === true, JSON.stringify(r.data));

r = await call('/api/voice/status');
check('voice status endpoint', r.status === 200 && 'stt' in r.data && 'tts' in r.data && 'live' in r.data, JSON.stringify(r.data));

r = await call('/api/voice/tts', { method: 'POST', body: { text: 'مرحبا بالعالم', locale: 'ar' } });
check('tts without key falls back cleanly (503) or voices (200)', (r.status === 503 && r.data.error === 'voice_not_configured') || r.status === 200, `status=${r.status}`);

r = await call('/api/voice/live-token', { method: 'POST', body: { locale: 'ar' } });
check('live-token without key is 503 or token', (r.status === 503 && r.data.error === 'voice_not_configured') || (r.status === 200 && Boolean(r.data.token)), `status=${r.status}`);

r = await call('/api/voice/stt', { method: 'POST', body: {} });
check('stt without audio rejected (400/503)', [400, 503].includes(r.status), `status=${r.status}`);

r = await call('/api/products?limit=5');
check('product list has items', r.status === 200 && r.data.products?.length > 0, `total=${r.data.total}`);
const firstProduct = r.data.products?.[0];
check('product has store + WhatsApp number', Boolean(firstProduct?.store?.whatsapp));

// Misspelling-tolerant search + did-you-mean
r = await call('/api/products?q=hedphones&limit=5');
check('misspelled search finds headphones', r.status === 200 && r.data.total >= 1 && r.data.products?.some((p) => /headphones/i.test(p.title)), JSON.stringify(r.data).slice(0, 200));
check('didYouMean suggests correct spelling', r.data.didYouMean === 'headphones', `didYouMean=${r.data.didYouMean}`);
r = await call('/api/products?q=snakers&limit=5');
check('misspelled sneakers search works', r.status === 200 && r.data.total >= 1 && r.data.didYouMean === 'sneakers', JSON.stringify(r.data).slice(0, 200));

r = await call('/api/categories');
check('categories endpoint', r.status === 200 && r.data.categories?.length >= 4);

r = await call('/api/policy/prohibited');
check('prohibited policy endpoint (AR+EN categories)', r.status === 200 && r.data.categories?.length >= 9 && Boolean(r.data.categories[0].titleAr && r.data.categories[0].titleEn), `n=${r.data.categories?.length}`);

r = await call('/api/stores');
check('stores list (tenants) has the 3 demo stores', r.status === 200 && r.data.stores?.length >= 3, `n=${r.data.stores?.length}`);
const techStore = r.data.stores?.find((s) => s.slug === 'tech-hub-jordan');
check('tech-hub-jordan store present', Boolean(techStore));

r = await call('/api/stores/tech-hub-jordan');
check('store detail includes products', r.status === 200 && r.data.store?.products?.length >= 3);

// Register a fresh buyer -> verification email lands in the outbox (dev)
r = await call('/api/auth/register', {
  method: 'POST',
  body: { name: 'Smoke Tester', email: uniqueEmail, password: 'SmokeTest123!', role: 'buyer', phone: '+962797111222' },
});
check('register buyer', r.status === 201 && r.data.user?.email === uniqueEmail, JSON.stringify(r.data));
const buyerCookie = r.cookie;
check('session cookie issued', Boolean(buyerCookie && buyerCookie.startsWith('jeepoo_session=')));

r = await call('/api/auth/register', {
  method: 'POST',
  body: { name: 'Smoke Tester', email: uniqueEmail, password: 'SmokeTest123!', role: 'buyer' },
});
check('duplicate register rejected (409)', r.status === 409);

// Verify the account via the emailed token (dev outbox)
r = await call('/api/dev/emails');
const verifyMail = r.data.emails?.find((e) => e.recipient === uniqueEmail && e.subject.includes('Verify'));
const token = verifyMail?.body_text?.match(/token=([a-f0-9]{64})/)?.[1];
check('verification email in outbox with token', Boolean(token));
if (token) {
  r = await call('/api/auth/verify', { method: 'POST', body: { token } });
  check('verify email activates account', r.status === 200 && r.data.user?.emailVerified === true, JSON.stringify(r.data));
}

// WhatsApp inquiry records a lead and returns a wa.me link
r = await call('/api/inquiries', {
  method: 'POST', cookie: buyerCookie,
  body: { productId: firstProduct.id, name: 'Smoke Tester', phone: '+962797111222', email: uniqueEmail, message: 'Hi, is this available? (smoke test)' },
});
check('WhatsApp inquiry created', r.status === 201 && r.data.inquiry?.id > 0, JSON.stringify(r.data).slice(0, 200));
check('inquiry returns wa.me link to the seller', String(r.data.whatsappUrl || '').startsWith('https://wa.me/'));

// Checkout: server prices the cart and splits by store
r = await call('/api/orders', {
  method: 'POST', cookie: buyerCookie,
  body: {
    customer: { name: 'Smoke Tester', phone: '+962797111222', email: uniqueEmail, address: 'Amman, Smoke Street 1', notes: 'smoke test' },
    lang: 'ar',
    items: [{ productId: firstProduct.id, quantity: 1 }],
  },
});
check('order created', r.status === 201 && r.data.orders?.length === 1, JSON.stringify(r.data).slice(0, 300));
const order = r.data.orders?.[0];
check('order has code + total + WhatsApp link', Boolean(order?.code && order?.totalCents > 0 && String(order?.whatsappUrl || '').startsWith('https://wa.me/')));
check('Arabic order WhatsApp message', decodeURIComponent(String(order?.whatsappUrl || '')).includes('مرحباً'), decodeURIComponent(String(order?.whatsappUrl || '')).slice(0, 120));

r = await call('/api/my/orders', { cookie: buyerCookie });
check('buyer sees own orders', r.status === 200 && r.data.orders?.some((o) => o.id === order?.id));

// Vendor: login, dashboard, confirm the order, reply-ready inquiries
r = await call('/api/auth/login', { method: 'POST', body: { email: 'tech@jeepoo.local', password: 'Vendor12345!' } });
check('demo vendor login', r.status === 200 && r.data.user?.role === 'vendor', JSON.stringify(r.data).slice(0, 200));
const vendorCookie = r.cookie;
const vendorStoreId = firstProduct.store?.id;
const isTechOrder = order?.store?.slug === 'tech-hub-jordan';

r = await call('/api/vendor/dashboard', { cookie: vendorCookie });
check('vendor dashboard loads with store', r.status === 200 && r.data.store?.slug === 'tech-hub-jordan', JSON.stringify(r.data).slice(0, 200));
check('dashboard stats present', r.data.stats && typeof r.data.stats.pendingOrders === 'number');

if (isTechOrder) {
  r = await call(`/api/vendor/orders/${order.id}/status`, { method: 'PATCH', cookie: vendorCookie, body: { status: 'confirmed' } });
  check('vendor can confirm own order', r.status === 200 && r.data.order?.status === 'confirmed', JSON.stringify(r.data).slice(0, 200));

  r = await call('/api/vendor/inquiries', { cookie: vendorCookie });
  const mine = r.data.inquiries?.find((i) => i.buyerEmail === uniqueEmail);
  check('vendor sees the WhatsApp inquiry lead', Boolean(mine), `n=${r.data.inquiries?.length}`);
  check('inquiry has a WhatsApp reply link to the buyer', String(mine?.whatsappReplyUrl || '').startsWith('https://wa.me/'));
}

// Forbidden items are blocked server-side (English + Arabic terms)
r = await call('/api/products', {
  method: 'POST', cookie: vendorCookie,
  body: { title: 'Handgun pistol 9mm for sale', price: 100, category: 'Electronics', stock: 1, description: 'smoke forbidden' },
});
check('weapon listing rejected (400)', r.status === 400 && /prohibited|محظور/i.test(r.data.error || ''), JSON.stringify(r.data).slice(0, 200));

r = await call('/api/products', {
  method: 'POST', cookie: vendorCookie,
  body: { title: 'مشروبات كحولية فاخرة', price: 25, category: 'Home & Kitchen', stock: 3, description: 'smoke forbidden ar' },
});
check('Arabic alcohol listing rejected (400)', r.status === 400 && /prohibited|محظور/i.test(r.data.error || ''), JSON.stringify(r.data).slice(0, 200));

// Vendor creates a product
r = await call('/api/products', {
  method: 'POST', cookie: vendorCookie,
  body: { title: `Smoke Product ${stamp}`, price: 12.5, compareAt: 20, category: 'Electronics', stock: 5, description: 'Created by smoke test' },
});
check('vendor can add a product', r.status === 201 && r.data.product?.priceCents === 1250, JSON.stringify(r.data).slice(0, 200));
const smokeProductId = r.data.product?.id;
if (smokeProductId) {
  r = await call(`/api/products/${smokeProductId}`, { cookie: vendorCookie });
  check('new product is publicly visible', r.status === 200 && r.data.product?.title?.includes('Smoke Product'));

  // Buyer reports it -> admin sees it -> hides the listing
  r = await call('/api/reports', {
    method: 'POST', cookie: buyerCookie,
    body: { productId: smokeProductId, reason: 'prohibited', details: 'smoke report' },
  });
  check('buyer can report a listing', r.status === 201 && r.data.ok === true, JSON.stringify(r.data).slice(0, 150));
  const reportId = r.data.reportId;

  const adminLogin = await call('/api/auth/login', { method: 'POST', body: { email: 'admin@jeepoo.local', password: 'Admin12345!' } });
  check('admin login', adminLogin.status === 200 && adminLogin.data.user?.role === 'admin');
  r = await call('/api/admin/reports', { cookie: adminLogin.cookie });
  check('admin sees the report', r.status === 200 && r.data.reports?.some((x) => x.id === reportId));

  r = await call(`/api/admin/reports/${reportId}/action`, { method: 'POST', cookie: adminLogin.cookie, body: { action: 'hide' } });
  check('admin can hide reported product', r.status === 200 && r.data.ok === true);
  r = await call(`/api/products/${smokeProductId}`);
  check('hidden product no longer public (404)', r.status === 404);

  r = await call(`/api/products/${smokeProductId}`, { method: 'DELETE', cookie: vendorCookie });
  check('vendor can remove product', r.status === 200 && r.data.ok === true);
}

// Seller agreement is required to open a store
r = await call('/api/auth/register', {
  method: 'POST',
  body: { name: 'Smoke Seller', email: `seller-${stamp}@jeepoo.local`, password: 'SmokeTest123!', role: 'vendor', phone: '+962797333444' },
});
check('register smoke seller', r.status === 201, JSON.stringify(r.data).slice(0, 150));
const newSellerCookie = r.cookie;
r = await call('/api/stores', {
  method: 'POST', cookie: newSellerCookie,
  body: { name: `Smoke Store ${stamp}`, whatsapp: '+962797333444' },
});
check('store without policy agreement rejected (400)', r.status === 400, JSON.stringify(r.data).slice(0, 150));
r = await call('/api/stores', {
  method: 'POST', cookie: newSellerCookie,
  body: { name: `Smoke Store ${stamp}`, whatsapp: '+962797333444', agreePolicy: true },
});
check('store with agreement created', r.status === 201 && Boolean(r.data.store?.slug), JSON.stringify(r.data).slice(0, 150));

// Auth guards
r = await call('/api/vendor/dashboard');
check('dashboard requires login (401)', r.status === 401);
r = await call('/api/auth/login', { method: 'POST', body: { email: uniqueEmail, password: 'wrong-password' } });
check('wrong password rejected (401)', r.status === 401);

// Static pages
for (const p of ['/', '/index.html', '/styles.css', '/app.js', '/voice.js', '/manifest.webmanifest']) {
  const res = await fetch(`${BASE}${p}`);
  check(`static ${p} served`, res.status === 200);
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log('Failed:', failures.join(', '));
  process.exit(1);
}
