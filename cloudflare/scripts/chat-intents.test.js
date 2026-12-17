// Unit tests for the text chat's intent planner (public/chat-intents.js).
// Run with: node --test scripts/chat-intents.test.js
// The file is a browser script, so it is loaded into a clean VM context here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const ctx = {};
vm.runInNewContext(readFileSync(join(here, '..', 'public', 'chat-intents.js'), 'utf8'), ctx);
const I = ctx.JeepooChatIntents;
// Objects made inside the VM context have a different prototype, so compare plain JSON.
const plan = (text) => JSON.parse(JSON.stringify(I.planReply(text)));

test('empty input asks for nothing', () => {
  assert.deepEqual(plan('   '), { kind: 'empty' });
});

test('a product word is a search, keeping the shopper spelling (ة stays ة)', () => {
  assert.deepEqual(plan('حقيبة'), { kind: 'search', query: 'حقيبة' });
  assert.deepEqual(plan('هل عندكم حقيبة؟'), { kind: 'search', query: 'حقيبة' });
  assert.deepEqual(plan('ابغى سماعات'), { kind: 'search', query: 'سماعات' });
  assert.deepEqual(plan('ابحث عن حذاء نسائي'), { kind: 'search', query: 'حذاء نسائي' });
});

test('English product searches keep their words', () => {
  assert.deepEqual(plan('gift card'), { kind: 'search', query: 'gift card' });
  assert.deepEqual(plan('I am looking for headphones'), { kind: 'search', query: 'headphones' });
});

test('"price" and "card" in a product name do not hijack the search', () => {
  assert.equal(plan('price of shoes').kind, 'search');
  assert.equal(plan('gift card').kind, 'search');
});

test('delivery questions get the delivery answer, not a search', () => {
  assert.equal(plan('delivery?').kind, 'faq_delivery');
  assert.equal(plan('كم التوصيل؟').kind, 'faq_delivery');
});

test('payment questions get the payment answer', () => {
  assert.equal(plan('ادفع كاش').kind, 'faq_payment');
  assert.equal(plan('how do I pay').kind, 'faq_payment');
});

test('order, cart, store and sell pages route to their topic', () => {
  assert.equal(plan('تتبع طلبي').kind, 'orders');
  assert.equal(plan('سلتي').kind, 'cart');
  assert.equal(plan('show stores').kind, 'stores');
  assert.equal(plan('لبيع منتجاتي').kind, 'sell');
});

test('prohibited items and contact questions have their own answers', () => {
  assert.equal(plan('ممنوع السلاح؟').kind, 'prohibited');
  assert.equal(plan('واتساب').kind, 'contact');
});

test('greetings and help are recognised', () => {
  assert.equal(plan('hi').kind, 'greet');
  assert.equal(plan('مرحبا').kind, 'greet');
  assert.equal(plan('مساعدة').kind, 'help');
});

test('Arabic letter variants match the same word (أ/ا, ى/ي, ة/ه)', () => {
  assert.equal(plan('اتمام الطلب').kind, 'cart');
  assert.equal(plan('إتمام الطلب').kind, 'cart');
});

test('every copy key has both Arabic and English text (structural parity)', () => {
  for (const [key, entry] of Object.entries(I.COPY)) {
    assert.equal(typeof entry.ar, 'string', `${key} missing Arabic`);
    assert.equal(typeof entry.en, 'string', `${key} missing English`);
    assert.ok(entry.ar.length > 0 && entry.en.length > 0, `${key} is empty`);
  }
  assert.equal(I.CHIPS.ar.length, I.CHIPS.en.length, 'chip lists differ in length');
});

test('delivery and payment answers only state facts the site already shows', () => {
  // These two facts are printed on the site (app.js). If the site changes them, update both.
  assert.match(I.copy('faq_delivery', 'en'), /50 JOD/);
  assert.match(I.copy('faq_delivery', 'en'), /3 JOD/);
  assert.match(I.copy('faq_payment', 'en'), /never charges your card first/);
});

test('a message with no words is not sent as a search', () => {
  assert.equal(plan('?').kind, 'empty');
});
