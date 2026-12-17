/*
 * Jeepoo text chat — pure intent logic (no DOM, no network).
 *
 * Loaded as a classic script before app.js. It exposes window.JeepooChatIntents
 * (globalThis in tests). Given what the shopper typed, planReply() decides what
 * the chat should do. app.js then does the actual search / navigation and
 * shows the text. Answers here come ONLY from facts already written on the
 * site (delivery and payment wording in app.js). Anything else gets an honest
 * "I don't know, ask the seller on WhatsApp" reply. The chat never invents
 * policy, prices, stock or order status.
 */
(function (root) {
  'use strict';

  // Arabic letters that people type in different ways are folded to one form,
  // and Arabic diacritics and tatweel are removed, so matching is forgiving.
  function normalize(input) {
    return String(input || '')
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // harakat and tatweel
      .replace(/[إأآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[؟?!.,;:،؛"'()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escapeRe(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  // Build one regex from a list of phrases. ASCII phrases must match whole
  // words; Arabic phrases match as substrings (Arabic attaches prefixes such as
  // "ال" and "و" to words, so whole-word matching would miss them).
  function matcher(phrases) {
    const parts = phrases.map((p) => {
      const n = normalize(p);
      return /^[a-z ]+$/.test(n) ? `\\b${escapeRe(n)}\\b` : escapeRe(n);
    });
    return new RegExp(parts.join('|'));
  }

  const INTENTS = [
    { kind: 'orders', re: matcher(['track', 'tracking', 'my order', 'my orders', 'where is my order', 'order status',
      'تتبع', 'وين طلبي', 'فين طلبي', 'حالة طلبي', 'طلباتي']) },
    { kind: 'cart', re: matcher(['cart', 'basket', 'checkout', 'check out', 'my cart',
      'سلة', 'سلتي', 'عربة', 'اتمام الطلب', 'إتمام الطلب', 'اكمال الطلب']) },
    { kind: 'sell', re: matcher(['sell', 'selling', 'become a seller', 'open a store', 'start selling',
      'ابيع', 'أبيع', 'بيع', 'افتح متجر', 'فتح متجر', 'افتح محل']) },
    { kind: 'faq_delivery', re: matcher(['delivery', 'deliver', 'shipping', 'ship',
      'توصيل', 'التوصيل', 'شحن', 'الشحن', 'توصلوا', 'ايصال', 'إيصال']) },
    { kind: 'faq_payment', re: matcher(['pay', 'payment', 'paid', 'cash', 'visa',
      'الدفع', 'ادفع', 'ندفع', 'نقد', 'كاش', 'فيزا']) },
    { kind: 'prohibited', re: matcher(['prohibited', 'banned', 'forbidden', 'allowed items', 'what can i sell',
      'ممنوع', 'محظور', 'محظورة', 'محظورات', 'مسموح']) },
    { kind: 'contact', re: matcher(['whatsapp', 'seller', 'contact', 'support', 'complaint', 'human', 'agent',
      'واتساب', 'تواصل', 'تواصل معي', 'بائع', 'شكوى', 'موظف', 'خدمه العملاء', 'خدمة العملاء']) },
    { kind: 'stores', re: matcher(['store', 'stores', 'shop', 'shops', 'brand', 'brands',
      'متجر', 'متاجر', 'محل', 'محلات']) },
    { kind: 'help', re: matcher(['help', 'what can you do', 'menu',
      'مساعده', 'ساعدني', 'شو تقدر', 'وش تقدر', 'ايش تقدر', 'ماذا تستطيع', 'شو بتعرف', 'ماذا تقدر']) },
  ];

  const GREETING = matcher(['hi', 'hello', 'hey', 'good morning', 'good evening',
    'مرحبا', 'مرحبتين', 'اهلا', 'اهلين', 'هلا', 'السلام عليكم', 'صباح الخير', 'مساء الخير']);

  // Phrases that say "find me something". They are stripped from the raw text
  // (not the folded text) so the search keeps the shopper's own spelling.
  // Alef forms are written as [أإآا] so either spelling is removed.
  const SEARCH_PREFIX = /^(?:please |pls |can you |could you |do you have |do you sell |i want |i need |i am looking for |i'm looking for |looking for |search for |search |find |show me |show |have you got |هل عندكم |عندكم |هل عندك |عندك |بدي |بدّي |ابغى |ابغا |[أإآا]بغى |[أإآا]بي |[أإآا]بغا |ابحث عن |[أإآا]بحث عن |ابحث |دور على |دورلي |وريني |ورني |هل فيه |فيه |اشتري |[أإآا]شتري |هل عندكم )/i;

  // Returns the search term as the shopper typed it, minus the request words.
  function searchTerm(raw) {
    return String(raw || '')
      .replace(/[؟?!.,;:،؛"()]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(SEARCH_PREFIX, '')
      .trim();
  }

  // planReply(text) → { kind, query? }
  //   kind: 'empty' | 'greet' | 'help' | 'search' | 'stores' | 'sell' | 'orders' |
  //         'cart' | 'faq_delivery' | 'faq_payment' | 'prohibited' | 'contact' | 'unknown'
  function planReply(text) {
    const norm = normalize(text);
    if (!norm) return { kind: 'empty' };

    // Short messages that name a topic get the topic answer, so "delivery?" is not a product search.
    // Longer messages are treated as shopping requests.
    if (norm.split(' ').length <= 6) {
      for (const intent of INTENTS) {
        if (intent.re.test(norm)) return { kind: intent.kind };
      }
    }

    if (GREETING.test(norm) && norm.split(' ').length <= 4) return { kind: 'greet' };

    const term = searchTerm(text);
    if (term.length >= 2) return { kind: 'search', query: term };

    return { kind: 'unknown' };
  }

  // Bilingual reply copy. Each entry: { ar, en }. Facts come from the site's own text.
  const COPY = {
    greet: {
      ar: 'أهلاً بك في Jeepoo! اكتب ما تبحث عنه، مثل "حقيبة" أو "سماعات"، أو اختر من الأزرار أدناه.',
      en: 'Welcome to Jeepoo! Type what you are looking for, such as "bag" or "headphones", or pick a button below.',
    },
    help: {
      ar: 'أستطيع أن أساعدك في: البحث عن منتجات ومتاجر، فتح السلة والطلبات، معرفة التوصيل والدفع، وشرح الأصناف المحظورة. ماذا تريد؟',
      en: 'I can help you search products and stores, open your cart and orders, explain delivery and payment, and show the prohibited-items list. What would you like?',
    },
    stores: {
      ar: 'تصفح المتاجر المحلية من هنا. اضغط المتجر لترى منتجاته.',
      en: 'Browse local stores here. Tap a store to see its products.',
    },
    sell: {
      ar: 'لبيع منتجاتك على Jeepoo افتح صفحة "بع على Jeepoo". ستتعامل مع العملاء مباشرة عبر واتساب.',
      en: 'To sell on Jeepoo, open the "Sell on Jeepoo" page. You deal with customers directly on WhatsApp.',
    },
    orders: {
      ar: 'تابع طلباتك من صفحة "طلباتي". إذا لم تجد الطلب، تواصل مع البائع عبر واتساب.',
      en: 'Follow your orders on the "My orders" page. If you cannot find an order, contact the seller on WhatsApp.',
    },
    cart: {
      ar: 'هذه سلتك. عند إتمام الطلب يرسل كل بائع طلبه إلى واتساب، ولا تدفع شيئاً قبل أن يؤكد البائع.',
      en: 'This is your cart. When you check out, each seller receives their order on WhatsApp, and you pay nothing before the seller confirms.',
    },
    faq_delivery: {
      ar: 'التوصيل يحدده كل متجر. القاعدة المعتادة: توصيل مجاني للطلبات فوق 50 د.أ، وإلا 3 د.أ. يؤكد البائع موعد التوصيل على واتساب قبل أي دفع. تفاصيل كل متجر في صفحته.',
      en: 'Each store sets its own delivery. The usual rule is free delivery on orders over 50 JOD, otherwise 3 JOD. The seller confirms the delivery time on WhatsApp before you pay anything. See each store page for its terms.',
    },
    faq_payment: {
      ar: 'تدفع نقداً أو بالبطاقة عند الاستلام. Jeepoo لا تخصم من بطاقتك أبداً قبل الاستلام. الأسعار النهائية يؤكدها البائع.',
      en: 'You pay cash or by card on delivery. Jeepoo never charges your card first. Final prices are confirmed by each seller.',
    },
    prohibited: {
      ar: 'هناك أصناف لا يمكن بيعها على Jeepoo، مثل الأسلحة والمخدرات والكحول والتبغ والأدوية بوصفة. افتح القائمة الكاملة من صفحة "الأصناف المحظورة".',
      en: 'Some items cannot be sold on Jeepoo, such as weapons, narcotics, alcohol, tobacco and prescription medicines. Open the full list on the "Prohibited items" page.',
    },
    contact: {
      ar: 'للتواصل مع البائع، افتح صفحة المنتج واضغط زر واتساب. البائع هو من يجيب عن المقاس والمخزون والتوصيل.',
      en: 'To reach a seller, open the product page and tap the WhatsApp button. The seller answers questions about size, stock and delivery.',
    },
    unknown: {
      ar: 'لم أفهم سؤالك تماماً. جرّب كلمة تصف المنتج، مثل "حذاء" أو "عطر"، أو اختر من الأزرار. وإذا كان سؤالك عن منتج محدد، اسأل البائع مباشرة على واتساب.',
      en: 'I did not quite understand. Try a word that describes the product, such as "shoes" or "perfume", or pick a button. For a question about a specific product, ask the seller directly on WhatsApp.',
    },
    noResults: {
      ar: 'لم أجد منتجات مطابقة. جرّب كلمة أخرى، أو تصفح المتاجر.',
      en: 'I found no matching products. Try another word, or browse the stores.',
    },
    noStores: {
      ar: 'لم أجد متاجر مطابقة. جرّب كلمة أخرى.',
      en: 'I found no matching stores. Try another word.',
    },
  };

  function copy(key, lang) {
    const entry = COPY[key] || COPY.unknown;
    return lang === 'en' ? entry.en : entry.ar;
  }

  // Quick-reply chips shown under the chat. Each one sends its label as a message.
  const CHIPS = {
    ar: ['تصفح المتاجر', 'التوصيل', 'الدفع', 'سلتي', 'طلباتي', 'الأصناف المحظورة'],
    en: ['Browse stores', 'Delivery', 'Payment', 'My cart', 'My orders', 'Prohibited items'],
  };

  const api = {
    normalize,
    planReply,
    searchTerm,
    copy,
    CHIPS,
    COPY,
  };

  root.JeepooChatIntents = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
