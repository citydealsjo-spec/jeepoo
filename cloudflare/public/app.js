/* Jeepoo storefront — mobile-first SPA (hash routing) talking to the Node API. */
'use strict';

const app = document.getElementById('app');
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const esc = (v) => String(v ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;').replaceAll("'", '&#39;');
const money = (cents) => `${(Number(cents || 0) / 100).toFixed(2)} ${lang === 'ar' ? 'د.أ' : 'JOD'}`;
const CATEGORY_AR = { 'Electronics': 'إلكترونيات', 'Fashion': 'أزياء', 'Home & Kitchen': 'المنزل والمطبخ', 'Beauty': 'الجمال', 'Accessories': 'إكسسوارات' };
const catLabel = (name) => (lang === 'ar' ? (CATEGORY_AR[name] || name) : name);
const stars = (rating) => '★'.repeat(Math.round(Number(rating || 0))) + '☆'.repeat(Math.max(0, 5 - Math.round(Number(rating || 0))));
const fmtDate = (v) => {
  if (!v) return '';
  const d = new Date(String(v).includes('T') ? v : `${v.replace(' ', 'T')}Z`);
  return Number.isNaN(d) ? v : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

/* ------------------------------ i18n (AR default) ------------------------ */
/* Static shell strings are keyed (data-i18n); dynamic template strings are
   English source text translated to Arabic via TEXT_PAIRS + patterns, so the
   whole SPA renders Arabic-first with an English toggle. */

let lang = localStorage.getItem('jeepoo_lang') || 'ar';
if (lang !== 'ar' && lang !== 'en') lang = 'ar';
const bi = (ar, en) => (lang === 'ar' ? ar : en);
const t = (key) => STR[key]?.[lang] || STR[key]?.en || key;

const STR = {
  doc_title: { ar: 'Jeepoo — تسوق من متاجر محلية عبر واتساب', en: 'Jeepoo — Shop local stores on WhatsApp' },
  switch_lang: { ar: 'English', en: 'العربية' },
  search_label: { ar: 'بحث في المنتجات والمتاجر', en: 'Search products and stores' },
  search_ph: { ar: 'ابحث عن منتجات ومتاجر…', en: 'Search products, brands and stores…' },
  search_ph_mobile: { ar: 'ابحث على Jeepoo…', en: 'Search on Jeepoo…' },
  search_btn: { ar: 'بحث', en: 'Search' },
  voice_search_aria: { ar: 'بحث صوتي', en: 'Voice search' },
  nav_stores: { ar: 'المتاجر', en: 'Stores' },
  nav_sell: { ar: 'بع على Jeepoo', en: 'Sell on Jeepoo' },
  nav_orders: { ar: 'طلباتي', en: 'Orders' },
  nav_cart: { ar: 'السلة', en: 'Cart' },
  nav_account: { ar: 'الحساب', en: 'Account' },
  bottom_home: { ar: 'الرئيسية', en: 'Home' },
  bottom_stores: { ar: 'المتاجر', en: 'Stores' },
  bottom_cart: { ar: 'السلة', en: 'Cart' },
  bottom_orders: { ar: 'طلباتي', en: 'Orders' },
  bottom_account: { ar: 'الحساب', en: 'Account' },
  footer_tag: { ar: 'متاجر محلية وأسعار صادقة وبائعون يردون على واتساب. Jeepoo يجمع المشتري بالبائع فقط — وكل معاملة تتم مباشرة بينهما.', en: 'Local stores, honest prices, and sellers who reply on WhatsApp. Jeepoo only connects buyers with sellers — every transaction happens directly between them.' },
  footer_prohibited: { ar: 'الأصناف المحظورة', en: 'Prohibited items' },
  footer_terms: { ar: 'شروط الاستخدام', en: 'Terms of use' },
  footer_fine: { ar: 'باستخدامك Jeepoo فأنت توافق على أن جميع المعاملات تتم مباشرة وحصرياً بين البائع والعميل، وأن Jeepoo.com ليست طرفاً فيها ولا تبيع المنتجات — دورها فقط تمكين الطرفين من إيجاد بعضهما.', en: 'By using Jeepoo you agree that all transactions take place directly and exclusively between vendor and customer, and that Jeepoo.com is not a party to them and sells no products — its role is only to enable both sides to find each other.' },
  va_fab: { ar: 'تحدث', en: 'Talk' },
  va_open_aria: { ar: 'المساعد الصوتي', en: 'Voice assistant' },
  va_close_aria: { ar: 'إغلاق', en: 'Close' },
  va_title: { ar: 'مساعد Jeepoo الصوتي', en: 'Jeepoo Voice Assistant' },
  va_sub: { ar: 'تحدث دون لمس الشاشة: ابحث عن منتجات ومتاجر، افتح السلة، أو تحدث مع البائع.', en: 'Hands-free: search products and stores, open your cart, or chat with a seller.' },
  va_idle: { ar: 'اضغط «تحدث الآن» ثم قل طلبك', en: 'Tap Talk, then say your request' },
  va_talk: { ar: 'تحدث الآن', en: 'Talk now' },
  va_stop: { ar: 'إيقاف الصوت', en: 'Stop voice' },
  va_repeat: { ar: 'استمع مجدداً', en: 'Hear again' },
  va_try: { ar: 'جرّب أن تقول:', en: 'Try saying:' },
  va_note: { ar: 'التعرف على الصوت والنطق يتم عبر متصفحك (Web Speech) مجاناً. في Chrome قد يُرسل الصوت إلى خوادم Google للتعرف عليه.', en: 'Speech recognition and voice use your browser’s built-in Web Speech (free). In Chrome, audio may be sent to Google servers for recognition.' },
  va_live: { ar: 'مكالمة صوتية مباشرة', en: 'Live voice call' },
  va_live_end: { ar: 'إنهاء المكالمة', en: 'End call' },
  va_live_connecting: { ar: 'جارٍ الاتصال بالمكالمة الصوتية…', en: 'Connecting live voice call…' },
  va_live_listening: { ar: 'المكالمة مباشرة — تحدث الآن دون لمس زر الميكروفون', en: 'Live — just speak, hands-free' },
  va_live_speaking: { ar: 'المساعد يتحدث… (قاطعه بالكلام في أي وقت)', en: 'Assistant is speaking… (talk over it any time)' },
  va_live_ended: { ar: 'انتهت المكالمة (الحد الأقصى 10 دقائق). اضغط زر المكالمة للبدء مجدداً.', en: 'Call ended (10-minute limit). Tap the call button to start again.' },
  va_live_not_configured: { ar: 'المكالمة الصوتية المباشرة غير مفعّلة بعد على الموقع — المساعد النصي والصوتي العادي يعملان كالمعتاد.', en: 'Live voice calls are not enabled yet on this site — text and standard voice still work.' },
  disclaimer_title: { ar: 'تنبيه مهم واتفاقية استخدام:', en: 'Important notice & user agreement:' },
  disclaimer_body: { ar: 'باستخدامك منصة Jeepoo.com أو تصفحها أو الشراء أو البيع عبرها، فأنت — بصفتك عميلاً أو بائعاً/تاجراً — تقرّ وتوافق صراحةً على أن: جميع المعاملات تتم حصرياً ومباشرة بين العميل والبائع؛ وJeepoo.com ليست طرفاً في أي معاملة، ولا تبيع أو تشتري أو تضمن أي منتج أو خدمة أو دفعة أو توصيل أو جودة؛ وأن دورها يقتصر على تمكين الطرفين من إيجاد بعضهما والتواصل عبر واتساب. وأنت تتحمّل كامل مسؤولية تعاملك مع الطرف الآخر، وتُبرئ Jeepoo.com من أي مسؤولية ناشئة عن معاملة بين عميل وبائع، وذلك بالقدر الذي يسمح به القانون المطبق.', en: 'By using, browsing, buying or selling on Jeepoo.com, you — as a customer or as a vendor/seller — expressly acknowledge and agree that: all transactions take place exclusively and directly between the customer and the vendor; and Jeepoo.com is not a party to any transaction and does not sell, buy or guarantee any product, service, payment, delivery or quality; and its role is limited to enabling both sides to find each other and communicate on WhatsApp. You bear full responsibility for your dealings with the other party, and you release Jeepoo.com from any liability arising from a customer–vendor transaction, to the fullest extent permitted by applicable law.' },
  disclaimer_link: { ar: 'اقرأ شروط الاستخدام الكاملة', en: 'Read the full terms' },
};

/* English-source -> Arabic for all dynamic template strings */
const TEXT_PAIRS = [
  ['Shop local stores. Chat on WhatsApp. Delivered to your door.', 'تسوّق من متاجر محلية. تحدث على واتساب. ويصلك لباب البيت.'],
  ['Jeepoo brings neighbourhood sellers onto one marketplace — message the seller directly on WhatsApp before you buy.', 'Jeepoo يجمع البائعين المحليين في مكان واحد — راسل البائع مباشرة على واتساب قبل أن تشتري.'],
  ['Browse stores', 'تصفح المتاجر'], ['Sell on Jeepoo', 'بع على Jeepoo'], ['WhatsApp-first', 'واتساب أولاً'],
  ['Real sellers reply in minutes', 'بائعون حقيقيون يردون خلال دقائق'], ['Local stores', 'متاجر محلية'],
  ['Independent sellers near you', 'بائعون مستقلون بالقرب منك'], ['Free delivery 50+ JOD', 'توصيل مجاني فوق 50 د.أ'],
  ['Per store, confirmed on chat', 'لكل متجر، ويُؤكَّد عبر المحادثة'], ['Pay the seller', 'ادفع للبائع مباشرة'],
  ['Cash or card on delivery', 'نقداً أو بالبطاقة عند الاستلام'], ['Today on Jeepoo', 'اليوم على Jeepoo'],
  ['Loading categories…', 'جارٍ تحميل التصنيفات…'], ['Featured', 'المميز'],
  ['Price: low to high', 'السعر: من الأقل للأعلى'], ['Price: high to low', 'السعر: من الأعلى للأقل'],
  ['Top rated', 'الأعلى تقييماً'], ['Newest', 'الأحدث'], ['Featured stores', 'متاجر مميزة'],
  ['See all stores', 'عرض كل المتاجر'], ['Stores are joining soon.', 'المتاجر تنضم قريباً.'],
  ['How Jeepoo ordering works', 'كيف يتم الطلب على Jeepoo'], ['Find it & chat', 'اعثر عليه وتحدث'],
  ['Browse many local stores in one place. Tap WhatsApp on any product to ask the seller about size, stock or delivery.', 'تصفح متاجر محلية كثيرة في مكان واحد. اضغط واتساب على أي منتج لنسأل البائع عن المقاس أو التوفر أو التوصيل.'],
  ['Order in a few taps', 'اطلب بلمسات قليلة'],
  ['Fill the short checkout, then send your order to the seller on WhatsApp with the full summary attached automatically.', 'املأ نموذج الشراء القصير، ثم أرسل طلبك للبائع على واتساب مع الملخص الكامل مرفقاً تلقائياً.'],
  ['Pay on delivery', 'الدفع عند الاستلام'],
  ['The seller confirms on WhatsApp, you pay when it arrives (cash or card as agreed), and track the order status here.', 'يؤكد البائع على واتساب، وتدفع عند الاستلام (نقداً أو بالبطاقة كما تتفقان)، وتتابع حالة الطلب هنا.'],
  ['Add to Cart', 'أضف للسلة'], ['Out of stock', 'نفد من المخزون'], ['Chat', 'محادثة'], ['Visit store', 'زيارة المتجر'],
  ['← All stores', '← كل المتاجر'], ['← Back to marketplace', '← العودة إلى السوق'],
  ['Seller replies on WhatsApp · usually within the hour', 'يرد البائع على واتساب · عادة خلال ساعة'],
  ['Chat on WhatsApp', 'تحدث على واتساب'], ['Qty', 'الكمية'],
  ['Ask & order on WhatsApp', 'اسأل واطلب على واتساب'],
  ['Free delivery for this store on orders over 50.00 JOD (otherwise 3.00 JOD). The seller confirms stock, delivery time and payment (cash/card on delivery) on WhatsApp before you pay anything.', 'توصيل مجاني من هذا المتجر للطلبات فوق 50.00 د.أ (وإلا 3.00 د.أ). يؤكد البائع التوفر وموعد التوصيل والدفع (عند الاستلام) على واتساب قبل أن تدفع أي شيء.'],
  ['About this item', 'حول هذا المنتج'], ['Customer reviews', 'تقييمات العملاء'],
  ['No reviews yet — be the first after you buy.', 'لا تقييمات بعد — كن أول من يقيّم بعد الشراء.'],
  ['Write a review', 'اكتب تقييماً'], ['Rating', 'التقييم'], ['Comment', 'تعليقك'],
  ['What was it like to buy from this seller?', 'كيف كانت تجربة الشراء من هذا البائع؟'],
  ['Post review', 'نشر التقييم'], ['Log in', 'تسجيل الدخول'], ['to write a review.', 'لكتابة تقييم.'],
  ['You may also like', 'قد يعجبك أيضاً'],
  ['Your cart is empty', 'سلتك فارغة'],
  ['Add something from a local store — then send the order to the seller on WhatsApp in one tap.', 'أضف شيئاً من متجر محلي — ثم أرسل الطلب للبائع على واتساب بلمسة واحدة.'],
  ['Start shopping', 'ابدأ التسوق'], ['Your cart', 'سلة التسوق'],
  ['Remove', 'إزالة'], ['Order summary', 'ملخص الطلب'], ['Subtotal', 'المجموع الفرعي'],
  ['Delivery (est.)', 'التوصيل (تقديري)'], ['Estimated total', 'المبلغ التقديري'],
  ['Final prices are confirmed by each seller. You pay the seller (cash/card on delivery) — Jeepoo never charges your card first.', 'الأسعار النهائية يؤكدها كل بائع. تدفع للبائع مباشرة (عند الاستلام) — Jeepoo لا تأخذ من بطاقتك أولاً.'],
  ['Checkout', 'إتمام الطلب'], ['Continue shopping', 'متابعة التسوق'],
  ['One order is created per store. After placing it, you send each order to its seller on WhatsApp.', 'يُنشأ طلب واحد لكل متجر. بعد إرساله، ترسل كل طلب إلى بائعه على واتساب.'],
  ['Full name *', 'الاسم الكامل *'], ['WhatsApp number *', 'رقم واتساب *'],
  ['Sellers reply here to confirm your order.', 'يرد البائعون هنا لتأكيد طلبك.'],
  ['Email', 'البريد الإلكتروني'], ['For your order confirmation email.', 'لتأكيد طلبك عبر البريد.'],
  ['Delivery address', 'عنوان التوصيل'], ['City, area, street, building…', 'المدينة، المنطقة، الشارع، البناية…'],
  ['Note for sellers (optional)', 'ملاحظة للبائعين (اختياري)'],
  ['Preferred delivery time, colour/size choice…', 'وقت التوصيل المفضل، اللون/المقاس…'],
  ['Payment is arranged with each seller on WhatsApp (for example cash on delivery). Jeepoo does not take payment in this version.', 'يتم الدفع مباشرة مع كل بائع على واتساب (عند الاستلام مثلاً). Jeepoo ليست طرفاً في الدفع ولا تستلمه.'],
  ['Placing your order…', 'جارٍ إرسال طلبك…'], ['Your order', 'طلبك'], ['Delivery', 'التوصيل'],
  ['Free', 'مجاني'], ['Total', 'المبلغ الكلي'], ['Next step:', 'الخطوة التالية:'],
  ['send this order to the seller on WhatsApp so they can confirm availability and delivery.', 'أرسل هذا الطلب إلى البائع على واتساب ليؤكد التوفر والتوصيل.'],
  ['Send order on WhatsApp', 'إرسال الطلب على واتساب'],
  ['Order placed 🎉', 'تم إرسال الطلب 🎉'], ['Your order was created.', 'تم إنشاء طلبك.'],
  ['Track my orders', 'تتبع طلباتي'], ['Keep shopping', 'متابعة التسوق'],
  ['My orders', 'طلباتي'],
  ['Status updates from sellers land here. Chasing something? Message the seller on WhatsApp from the order card.', 'تحديثات حالة الطلب من البائعين تظهر هنا. تريد المتابعة؟ راسل البائع على واتساب من بطاقة الطلب.'],
  ['Track an order with its code', 'تتبع طلباً برمزه'], ['Order code', 'رمز الطلب'],
  ['WhatsApp number used at checkout', 'رقم واتساب المستخدم عند الشراء'], ['Track order', 'تتبع الطلب'],
  ['No orders yet', 'لا توجد طلبات بعد'], ['No orders yet.', 'لا توجد طلبات بعد.'],
  ['When you place an order while logged in, it will appear here with live seller updates.', 'عندما تطلب وأنت مسجل الدخول، سيظهر طلبك هنا مع تحديثات البائع.'],
  ['Orders from this device', 'طلبات من هذا الجهاز'],
  ['Place an order and it will show up here (and we will email your confirmation).', 'اطلب وسيظهر طلبك هنا (وسنرسل تأكيداً بالبريد).'],
  ['Order not found. Check the code and phone number.', 'الطلب غير موجود. تحقق من الرمز ورقم الهاتف.'],
  ['Welcome back', 'مرحباً بعودتك'],
  ['Log in to track orders, chat history and your store.', 'سجل الدخول لتتبع الطلبات وسجل المحادثات ومتجرك.'],
  ['Welcome back,', 'مرحباً بعودتك،'],
  ['Password', 'كلمة المرور'], ['Forgot password?', 'نسيت كلمة المرور؟'],
  ['New to Jeepoo?', 'جديد على Jeepoo؟'], ['Create an account', 'إنشاء حساب'],
  ['Create your Jeepoo account', 'أنشئ حساب Jeepoo الخاص بك'],
  ['One account to shop and sell. Email verification keeps sellers honest.', 'حساب واحد للتسوق والبيع. توثيق البريد يحافظ على مصداقية البائعين.'],
  ['I want to shop', 'أريد التسوق'], ['Buy from many local stores, chat on WhatsApp.', 'اشترِ من متاجر محلية كثيرة وتحدث على واتساب.'],
  ['I want to sell', 'أريد البيع'], ['Open your own store and receive orders on WhatsApp.', 'افتح متجرك الخاص واستقبل الطلبات على واتساب.'],
  ['Email *', 'البريد الإلكتروني *'], ['We send a verification link and order confirmations here.', 'نرسل رابط التوثيق وتأكيدات الطلب إلى هنا.'],
  ['Password *', 'كلمة المرور *'], ['At least 8 characters.', '8 أحرف على الأقل.'],
  ['WhatsApp number', 'رقم واتساب'], ['Sellers reply here.', 'يرد البائعون هنا.'],
  ['Create account', 'إنشاء الحساب'], ['Already have an account?', 'لديك حساب بالفعل؟'],
  ['Reset your password', 'إعادة تعيين كلمة المرور'],
  ['Enter your account email and we will send you a reset link.', 'أدخل بريد حسابك وسنرسل لك رابط إعادة التعيين.'],
  ['Send reset link', 'إرسال رابط إعادة التعيين'],
  ['If an account exists for that email, a password reset link has been sent.', 'إذا وُجد حساب بهذا البريد، أُرسل رابط إعادة تعيين كلمة المرور.'],
  ['Choose a new password', 'اختر كلمة مرور جديدة'],
  ['This link works once and expires after an hour.', 'هذا الرابط يعمل مرة واحدة وينتهي بعد ساعة.'],
  ['New password', 'كلمة المرور الجديدة'], ['Confirm password', 'تأكيد كلمة المرور'],
  ['Set new password', 'تعيين كلمة المرور الجديدة'],
  ['Password updated. Please log in with your new password.', 'تم تحديث كلمة المرور. يرجى تسجيل الدخول بالجديدة.'],
  ['Passwords do not match.', 'كلمتا المرور غير متطابقتين.'],
  ['Back to login', 'العودة لتسجيل الدخول'],
  ['Verifying your email…', 'جارٍ التحقق من بريدك الإلكتروني…'], ['One moment.', 'لحظة واحدة.'],
  ['Checking your verification link…', 'جارٍ التحقق من رابط التوثيق…'],
  ['Email verified ✓', 'تم توثيق البريد ✓'], ['Verification link problem', 'مشكلة في رابط التوثيق'],
  ['Resend verification email', 'إعادة إرسال بريد التوثيق'], ['Go to login', 'الذهاب لتسجيل الدخول'],
  ['Your Jeepoo account', 'حسابك على Jeepoo'],
  ['Log in to track orders, save favourites and — if you sell — run your store.', 'سجل الدخول لتتبع الطلبات وحفظ المفضلة — وإدارة متجرك إن كنت بائعاً.'],
  ['Profile', 'الملف الشخصي'], ['Full name', 'الاسم الكامل'], ['Phone', 'الهاتف'],
  ['Save profile', 'حفظ الملف الشخصي'], ['Shortcuts', 'اختصارات'],
  ['Become a seller', 'كن بائعاً'], ['Admin overview', 'نظرة الإدارة'], ['Log out', 'تسجيل الخروج'],
  ['email verified', 'البريد موثّق'], ['email not verified', 'البريد غير موثّق'],
  ['All stores', 'كل المتاجر'],
  ['Independent sellers on Jeepoo. Every store chats on WhatsApp.', 'بائعون مستقلون على Jeepoo. كل متجر يتواصل عبر واتساب.'],
  ['Search stores…', 'ابحث في المتاجر…'], ['Search', 'بحث'],
  ['No stores found', 'لم يتم العثور على متاجر'],
  ['Try another search, or be the first seller in your area.', 'جرّب بحثاً آخر، أو كن أول بائع في منطقتك.'],
  ['Your name', 'اسمك'], ['Your WhatsApp number *', 'رقم واتساب الخاص بك *'],
  ['The seller replies to this number.', 'سيرد البائع على هذا الرقم.'],
  ['Email (optional)', 'البريد الإلكتروني (اختياري)'], ['Message', 'الرسالة'],
  ['We save your inquiry on Jeepoo, then open WhatsApp with it ready to send.', 'نحفظ استفسارك على Jeepoo، ثم نفتح واتساب برسالتك جاهزة للإرسال.'],
  ['Send on WhatsApp', 'الإرسال على واتساب'],
  ['Opening WhatsApp — press send to message the seller', 'جارٍ فتح واتساب — اضغط إرسال لمراسلة البائع'],
  ['Saved to favourites', 'حُفظ في المفضلة'],
  ['Something went wrong', 'حدث خطأ ما'], ['Back to home', 'العودة للرئيسية'],
  ['Could not load that product', 'تعذر تحميل المنتج'], ['Could not load that store', 'تعذر تحميل المتجر'],
  ['Page not found', 'الصفحة غير موجودة'], ['That page does not exist on Jeepoo.', 'هذه الصفحة غير موجودة على Jeepoo.'],
  ['Go home', 'الذهاب للرئيسية'],
  ['Please log in first.', 'يرجى تسجيل الدخول أولاً.'],
  ['Email or password is incorrect.', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.'],
  ['Create your store once — then you get your own storefront, product list and buyer messages on WhatsApp.', 'أنشئ متجرك مرة واحدة — واحصل على واجهة متجر وقائمة منتجات ورسائل مشترين على واتساب.'],
  ['Your account is a buyer account.', 'حسابك حساب مشتري.'],
  ['Create your store', 'أنشئ متجرك'], ['Store name *', 'اسم المتجر *'], ['Store name', 'اسم المتجر'],
  ['Store URL slug (optional)', 'رابط المتجر (اختياري)'], ['Store URL slug', 'رابط المتجر'],
  ['leave blank — we generate it from the name', 'اتركه فارغاً — سنولّده من الاسم'],
  ['Tagline', 'الشعار'], ['Short promise to shoppers', 'وعد قصير للمتسوقين'],
  ['Store WhatsApp number *', 'رقم واتساب المتجر *'],
  ['Buyers message this number. Use your business WhatsApp.', 'يراسل المشترون هذا الرقم. استخدم واتساب عملك.'],
  ['Store email', 'بريد المتجر'], ['Orders also emailed here', 'تصل الطلبات أيضاً إلى هنا'],
  ['About your store', 'حول متجرك'], ['Delivery areas, warranty, working hours…', 'مناطق التوصيل، الضمان، ساعات العمل…'],
  ['Brand colour', 'لون الهوية'], ['Create store', 'إنشاء المتجر'],
  ['Store created — welcome to Jeepoo', 'تم إنشاء المتجر — مرحباً بك في Jeepoo'],
  ['View my store', 'عرض متجري'], ['Store page:', 'صفحة المتجر:'],
  ['Live products', 'منتجات مباشرة'], ['Pending orders', 'طلبات معلّقة'],
  ['New buyer messages', 'رسائل مشترين جديدة'], ['Revenue (excl. cancelled)', 'الإيرادات (باستثناء الملغاة)'],
  ['Overview', 'نظرة عامة'], ['Products', 'المنتجات'], ['Orders', 'الطلبات'], ['Inquiries', 'الاستفسارات'], ['Settings', 'الإعدادات'],
  ['Buyer messages on WhatsApp', 'رسائل المشترين على واتساب'],
  ['Every “Chat on WhatsApp” tap on your products is saved here even if the buyer does not finish sending — so no lead is lost.', 'كل ضغطة على «تحدث على واتساب» في منتجاتك تُحفظ هنا حتى لو لم يكمل المشتري الإرسال — فلا يضيع أي استفسار.'],
  ['Latest orders', 'أحدث الطلبات'],
  ['No buyer messages yet. Share your store link (#/store/', 'لا رسائل مشترين بعد. شارك رابط متجرك (#/store/'],
  [') on your socials.', ') على منصاتك الاجتماعية.'],
  ['Add a product', 'إضافة منتج'], ['Edit product', 'تعديل المنتج'], ['Title *', 'العنوان *'],
  ['e.g. Wireless Earbuds — Bluetooth 5.3', 'مثال: سماعات لاسلكية — بلوتوث 5.3'],
  ['Price (JOD) *', 'السعر (د.أ) *'], ['Compare-at price (optional)', 'السعر قبل الخصم (اختياري)'],
  ['Show a discount', 'لإظهار خصم'], ['Category', 'التصنيف'], ['Stock', 'المخزون'],
  ['Image URL', 'رابط الصورة'], ['https://… (or leave blank for a placeholder)', 'https://… (أو اتركه فارغاً لصورة بديلة)'],
  ['Badge (optional)', 'شارة (اختياري)'], ['e.g. Best Seller, -20%', 'مثال: الأكثر مبيعاً، -20%'],
  ['Description', 'الوصف'], ['Sizes, colours, warranty, delivery…', 'المقاسات، الألوان، الضمان، التوصيل…'],
  ['Save product', 'حفظ المنتج'], ['Cancel edit', 'إلغاء التعديل'],
  ['No products yet', 'لا منتجات بعد'],
  ['Add your first product above — buyers will find it in search instantly.', 'أضف منتجك الأول أعلاه — سيجده المشترون في البحث فوراً.'],
  ['View', 'عرض'], ['Edit', 'تعديل'],
  ['Product updated', 'تم تحديث المنتج'], ['Product published', 'تم نشر المنتج'], ['Product removed', 'تمت إزالة المنتج'],
  ['Buyer:', 'المشتري:'], ['Message buyer', 'مراسلة المشتري'],
  ['About:', 'حول:'], ['Reply on WhatsApp', 'الرد على واتساب'],
  ['Store settings', 'إعدادات المتجر'], ['Save settings', 'حفظ الإعدادات'], ['Store settings saved', 'تم حفظ إعدادات المتجر'],
  ['Your shop, on every phone in Jordan.', 'متجرك على كل هاتف في الأردن.'],
  ['Open a free Jeepoo storefront in minutes. Buyers find you in the marketplace — and reach you where you already work: WhatsApp.', 'افتح متجرك مجاناً على Jeepoo خلال دقائق. يجدك المشترون في السوق — ويصلون إليك حيث تعمل أصلاً: واتساب.'],
  ['Open vendor dashboard', 'فتح لوحة البائع'], ['Create seller account', 'إنشاء حساب بائع'],
  ['See live stores', 'عرض المتاجر المباشرة'], ['List products', 'أدرج منتجاتك'],
  ['Pick a name and your business WhatsApp number. Your storefront gets its own link you can share anywhere.', 'اختر اسماً ورقم واتساب لعملك. يحصل متجرك على رابط خاص تشاركه أينما تريد.'],
  ['Add photos, prices and stock from the vendor dashboard — no coding, works from your phone.', 'أضف الصور والأسعار والمخزون من لوحة البائع — دون برمجة، ومن هاتفك.'],
  ['Confirm on WhatsApp', 'أكّد على واتساب'],
  ['Every order and buyer question arrives by email and lands in your dashboard, ready to reply on WhatsApp in one tap.', 'كل طلب وسؤال يصل عبر البريد ويظهر في لوحتك، جاهزاً للرد على واتساب بلمسة واحدة.'],
  ['What sellers ask us', 'أسئلة البائعين الشائعة'], ['Does Jeepoo take payment?', 'هل تستلم Jeepoo الدفع؟'],
  ['Not yet — buyers pay you directly (cash/card on delivery) as agreed on WhatsApp. There are no card surprises for anyone.', 'ليس بعد — يدفع المشترون لك مباشرة (عند الاستلام) كما تتفقان على واتساب.'],
  ['What does it cost?', 'كم التكلفة؟'],
  ['Opening a store and listing products is free in this version. Delivery is free per store over 50 JOD, otherwise 3 JOD.', 'فتح متجر وإدراج منتجات مجاني في هذه النسخة. التوصيل مجاني لكل متجر فوق 50 د.أ، وإلا 3 د.أ.'],
  ['Do I need a website or app?', 'هل أحتاج موقعاً أو تطبيقاً؟'],
  ['No. Jeepoo is mobile-first and works in any phone browser — add it to your home screen like an app.', 'لا. Jeepoo مصممة للهاتف وتعمل في أي متصفح — أضفها للشاشة الرئيسية كتطبيق.'],
  ['Admins only', 'للإدارة فقط'], ['Log in with an admin account to see the overview.', 'سجل الدخول بحساب إداري لعرض النظرة العامة.'],
  ['Admin login', 'دخول الإدارة'], ['Jeepoo admin', 'إدارة Jeepoo'],
  ['Platform overview across all stores (tenants).', 'نظرة عامة على المنصة عبر كل المتاجر.'],
  ['Users', 'المستخدمون'], ['Stores', 'المتاجر'], ['WhatsApp inquiries', 'استفسارات واتساب'],
  ['Name', 'الاسم'], ['Role', 'الدور'], ['Verified', 'موثّق'], ['yes', 'نعم'], ['no', 'لا'],
  ['Open dev email outbox', 'فتح صندوق بريد التطوير'],
  ['Dev email outbox', 'صندوق بريد التطوير'],
  ['Local demo only — in production these go through', 'للعرض المحلي فقط — في الإنتاج تُرسل عبر'],
  ['. Verification and reset links below are clickable.', '. روابط التوثيق وإعادة التعيين أدناه قابلة للنقر.'],
  ['No emails yet', 'لا رسائل بعد'],
  ['Register an account or place an order and the outgoing email will appear here.', 'أنشئ حساباً أو اطلب وستظهر الرسالة الصادرة هنا.'],
  ['Outbox unavailable', 'الصندوق غير متاح'],
  ['(This page exists only when NODE_ENV is not production.)', '(هذه الصفحة تعمل فقط عندما ليست البيئة إنتاجية.)'],
  ['To:', 'إلى:'],
  ['Review posted — thank you', 'تم نشر التقييم — شكراً'], ['Profile saved', 'تم حفظ الملف الشخصي'], ['Logged out', 'تم تسجيل الخروج'],
];
const EN_TO_AR = new Map(TEXT_PAIRS);

function arCount(n, one, two, few, many) {
  n = Number(n);
  if (n === 1) return one;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}
const productWord = (n) => arCount(n, 'منتج واحد', 'منتجان', 'منتجات', 'منتج');
const itemWord = (n) => arCount(n, 'قطعة واحدة', 'قطعتان', 'قطع', 'قطعة');
const orderWord = (n) => arCount(n, 'طلب واحد', 'طلبان', 'طلبات', 'طلب');

const TEXT_PATTERNS = [
  [/^(\d[\d,]*)\s+products$/, (m) => productWord(m[1].replaceAll(',', ''))],
  [/^(\d[\d,]*)\s+product\(s\)$/, (m) => productWord(m[1].replaceAll(',', ''))],
  [/^(\d+)\s+item\(s\)\..*$/, (m) => `${itemWord(m[1])}. عند إتمام الطلب يُقسّم طلبك حسب المتجر — كل بائع يحصل على طلب مستقل على واتساب.`],
  [/^Only (\d+) left$/, (m) => `تبقّى ${m[1]} فقط`],
  [/^(\d+) in stock$/, (m) => `${m[1]} متوفر بالمخزون`],
  [/^by (.+)$/, (m) => `من ${m[1]}`],
  [/^Products from (.+)$/, (m) => `منتجات ${m[1]}`],
  [/^Chat with (.+) on WhatsApp$/, (m) => `محادثة ${m[1]} على واتساب`],
  [/^Results for “(.+)”$/, (m) => `نتائج البحث عن «${m[1]}»`],
  [/^Added to cart: (.+)$/, (m) => `أُضيف إلى السلة: ${m[1]}`],
  [/^Welcome back, (.+)$/, (m) => `مرحباً بعودتك، ${m[1]}`],
  [/^Order marked (.+)$/, (m) => `تم تعليم الطلب: ${m[1]}`],
  [/^Place order \((\d+) seller\(s\)\)$/, (m) => `إرسال الطلب (${arCount(m[1], 'بائع واحد', 'بائعان', 'بائعون', 'بائع')})`],
  [/^\((\d+) orders created — one per seller\.\)$/, (m) => `(${orderWord(m[1])} — طلب لكل بائع.)`],
  [/^(\d+) orders created — one per seller\.$/, (m) => `${orderWord(m[1])} — طلب لكل بائع.`],
  [/^(\d+) orders created — one per seller\. Send each one to its seller on WhatsApp now so they can confirm stock and delivery\.$/, (m) => `${orderWord(m[1])} — طلب لكل بائع. أرسل كل واحد إلى بائعه على واتساب الآن ليؤكد التوفر والتوصيل.`],
  [/^(\d+) products · ★ ([\d.]+) seller rating$/, (m) => `${productWord(m[1])} · ★ ${m[2]} تقييم البائع`],
  [/^([\d.]+) \((\d+)\)$/, (m) => `${m[1]} (${m[2]} تقييم)`],
  [/^Emails sent \((.+)\)$/, (m) => `رسائل مرسلة (${m[1]})`],
  [/★ ([\d.]+) seller rating$/, (m) => `★ ${m[1]} تقييم البائع`],
  [/^(.+) each$/, (m) => `${m[1]} للقطعة`],
];

function translateText(text) {
  if (lang !== 'ar' || text == null) return text;
  const raw = String(text);
  const trimmed = raw.trim();
  if (!trimmed) return raw;
  let out = EN_TO_AR.get(trimmed);
  if (out === undefined) {
    for (const [re, fn] of TEXT_PATTERNS) {
      const m = trimmed.match(re);
      if (m) { out = fn(m); break; }
    }
  }
  if (out === undefined) return raw;
  const lead = raw.slice(0, raw.indexOf(trimmed));
  const trail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
  return `${lead}${out}${trail}`;
}

function applyStaticI18n() {
  document.documentElement.lang = lang === 'ar' ? 'ar' : 'en';
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = t('doc_title');
  $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  $$('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  $$('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

function translateDom(root = document.body) {
  if (lang !== 'ar' || !root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const tag = parent.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') return NodeFilter.FILTER_REJECT;
      return node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) node.nodeValue = translateText(node.nodeValue);
  $$('input[placeholder], textarea[placeholder]', root).forEach((el) => {
    el.placeholder = translateText(el.placeholder);
  });
}

function applyI18n() {
  applyStaticI18n();
  translateDom(document.body);
  renderVoiceExamples();
  if (typeof updateAccountLink === 'function') updateAccountLink();
}

function setLang(newLang) {
  lang = newLang === 'en' ? 'en' : 'ar';
  localStorage.setItem('jeepoo_lang', lang);
  applyStaticI18n();
  router();
}

function disclaimerHtml() {
  return `<div class="disclaimer-banner" role="note">
    <svg class="disclaimer-icon" viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-3.6 8-10V5l-8-3-8 3v7c0 6.4 8 10 8 10z"/><path d="M12 8v4M12 16h.01"/></svg>
    <p><strong>${esc(t('disclaimer_title'))}</strong> ${esc(t('disclaimer_body'))} <a href="#/terms">${esc(t('disclaimer_link'))}</a></p>
  </div>`;
}

/* ------------------------------- State ---------------------------------- */

let currentUser = null;
let devMode = false;
let emailProvider = 'outbox';
const productCache = new Map();
const storeCache = new Map();
let vendorData = null;

const loadJson = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const saveJson = (key, val) => localStorage.setItem(key, JSON.stringify(val));
let cart = loadJson('jeepoo_cart_v1', []); // [{id,title,priceCents,imageUrl,storeName,storeSlug,qty}]
let wishlist = new Set(loadJson('jeepoo_wishlist_v1', []));
let savedBuyer = loadJson('jeepoo_buyer_v1', {});

function cartCount() { return cart.reduce((s, i) => s + i.qty, 0); }
function updateCartBadges() {
  const n = cartCount();
  for (const id of ['cart-count', 'cart-count-mobile', 'cart-count-nav']) {
    const el = document.getElementById(id);
    if (el) { el.textContent = n; el.hidden = n === 0; }
  }
}
function persistCart() { saveJson('jeepoo_cart_v1', cart); updateCartBadges(); }

function addToCart(product, qty = 1) {
  const line = cart.find((i) => i.id === product.id);
  if (line) line.qty += qty;
  else cart.push({
    id: product.id, title: product.title, priceCents: product.priceCents,
    imageUrl: product.imageUrl || (product.images && product.images[0]) || '',
    storeName: product.store?.name || '', storeSlug: product.store?.slug || '', qty,
  });
  persistCart();
  toast(`Added to cart: ${product.title}`);
}

/* ------------------------------- API ------------------------------------ */

async function api(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw new Error(translateText(data.error || `Request failed (${res.status})`));
  return data;
}
const postJson = (path, body) => api(path, { method: 'POST', body: JSON.stringify(body) });
const patchJson = (path, body) => api(path, { method: 'PATCH', body: JSON.stringify(body) });

let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = translateText(message);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ----------------------------- WhatsApp --------------------------------- */

function normalizePhone(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0')) d = `962${d.slice(1)}`;
  return d;
}
const waLink = (phone, message) => `https://wa.me/${normalizePhone(phone)}${message ? `?text=${encodeURIComponent(message)}` : ''}`;

const WA_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.4 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.4-.7-2.9-1.2-4.7-4.1-4.9-4.3-.1-.2-1.1-1.5-1.1-2.9s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .6l-.4.6-.4.5c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.4 2.4 1.5.3.1.5.1.7-.1l1-1.2c.2-.3.4-.2.7-.1l2.1 1c.3.2.5.3.6.4 0 .1 0 .7-.2 1.1z"/></svg>';

function openInquiry({ product = null, store = null } = {}) {
  const s = store || product?.store;
  if (!s) return;
  const win = window.open('', '_blank'); // open early so popup blockers allow the WhatsApp tab later
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-sheet" role="dialog" aria-modal="true" aria-label="Chat with seller on WhatsApp">
      <div class="modal-close-row">
        <div>
          <h2>Chat with ${esc(s.name)} on WhatsApp</h2>
          <p class="sub">${product ? `${esc(product.title)} — ${money(product.priceCents)}` : 'Your message goes straight to the seller.'} We save your inquiry on Jeepoo, then open WhatsApp with it ready to send.</p>
        </div>
        <button type="button" class="icon-btn" data-close aria-label="Close">✕</button>
      </div>
      <form id="inquiry-form">
        <div class="field"><label for="iq-name">Your name</label><input id="iq-name" name="name" type="text" autocomplete="name"></div>
        <div class="field"><label for="iq-phone">Your WhatsApp number *</label><input id="iq-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+96279…" required><div class="hint">The seller replies to this number.</div></div>
        <div class="field"><label for="iq-email">Email (optional)</label><input id="iq-email" name="email" type="email" autocomplete="email"></div>
        <div class="field"><div class="field-label-row"><label for="iq-message">Message</label></div><textarea id="iq-message" name="message"></textarea></div>
        <div class="field-error" id="iq-error"></div>
        <button class="btn btn-wa btn-block" type="submit">${WA_ICON} Send on WhatsApp</button>
      </form>
    </div>`;
  document.body.appendChild(backdrop);
  translateDom(backdrop);
  document.body.style.overflow = 'hidden';

  const form = $('#inquiry-form', backdrop);
  form.elements.name.value = savedBuyer.name || currentUser?.name || '';
  form.elements.phone.value = savedBuyer.phone || currentUser?.phone || currentUser?.whatsapp || '';
  form.elements.email.value = savedBuyer.email || currentUser?.email || '';
  form.elements.message.value = lang === 'ar'
    ? (product
      ? `مرحباً ${s.name}، أنا مهتم بـ "${product.title}" (${money(product.priceCents)}) على Jeepoo. هل هو متوفر؟`
      : `مرحباً ${s.name}، وجدت متجركم على Jeepoo ولديّ سؤال.`)
    : (product
      ? `Hi ${s.name}, I'm interested in "${product.title}" (${money(product.priceCents)}) on Jeepoo. Is it available?`
      : `Hi ${s.name}, I found your store on Jeepoo and I have a question.`);

  const close = () => { backdrop.remove(); document.body.style.overflow = ''; if (win && !win.closed) win.close(); };
  $('[data-close]', backdrop).addEventListener('click', close);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('#iq-error', backdrop);
    errEl.textContent = '';
    const data = { name: form.elements.name.value.trim(), phone: form.elements.phone.value.trim(), email: form.elements.email.value.trim(), message: form.elements.message.value.trim() };
    savedBuyer = { name: data.name, phone: data.phone, email: data.email };
    saveJson('jeepoo_buyer_v1', savedBuyer);
    try {
      const res = await postJson('/api/inquiries', {
        productId: product?.id || null, storeId: s.id || null, storeSlug: s.slug || null, ...data,
      });
      backdrop.remove();
      document.body.style.overflow = '';
      if (win && !win.closed) win.location.href = res.whatsappUrl;
      else window.open(res.whatsappUrl, '_blank', 'noopener');
      toast('Opening WhatsApp — press send to message the seller');
    } catch (err) {
      errEl.textContent = err.message;
      if (win && !win.closed) win.close();
    }
  });
  // Hands-free dictation for the WhatsApp message
  const micBtn = $('#iq-mic', backdrop);
  let dictating = false;
  let dictateBase = '';
  micBtn?.addEventListener('click', () => {
    if (!window.JeepooVoice?.recognitionSupported) {
      toast(bi('الإملاء الصوتي غير متاح في هذا المتصفح — جرّب Chrome أو Edge', 'Voice dictation is not available in this browser — try Chrome or Edge'));
      return;
    }
    if (dictating) { window.JeepooVoice.stopListening(); return; }
    dictateBase = form.elements.message.value ? `${form.elements.message.value.replace(/\s+$/, '')} ` : '';
    dictating = true;
    micBtn.classList.add('listening');
    micBtn.textContent = bi('🎤 أتحدث… اضغط للإيقاف', '🎤 Listening… tap to stop');
    window.JeepooVoice.listen({
      lang,
      onInterim: (text) => { form.elements.message.value = dictateBase + text; },
      onFinal: (text) => { dictateBase = `${dictateBase}${text} `; form.elements.message.value = dictateBase.trimEnd(); },
      onError: (code) => {
        if (code === 'not-allowed' || code === 'service-not-allowed') toast(bi('يرجى السماح بالميكروفون في المتصفح لاستخدام الإملاء الصوتي', 'Please allow microphone access in your browser to dictate'));
        else if (code && code !== 'aborted' && code !== 'no-speech') toast(bi('تعذر الإملاء الصوتي، يمكنك الكتابة يدوياً', 'Dictation failed — you can type instead'));
      },
      onEnd: () => {
        dictating = false;
        micBtn.classList.remove('listening');
        micBtn.textContent = `🎤 ${lang === 'ar' ? 'إملاء صوتي' : 'Dictate'}`;
      },
    });
  });

  setTimeout(() => form.elements.phone.focus(), 50);
}

/* --------------------------- Shared components -------------------------- */

function productCard(p) {
  productCache.set(p.id, p);
  if (p.store) storeCache.set(p.store.slug, p.store);
  const img = p.imageUrl || p.images?.[0] || `https://picsum.photos/seed/jeepoo${p.id}/600/600`;
  const discount = p.compareAtCents && p.compareAtCents > p.priceCents
    ? Math.round((1 - p.priceCents / p.compareAtCents) * 100) : 0;
  const wished = wishlist.has(p.id);
  return `
  <article class="product-card">
    <div class="product-card-media">
      ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
      <button type="button" class="wishlist-btn ${wished ? 'active' : ''}" data-wish="${p.id}" aria-label="Save to wishlist">${wished ? '♥' : '♡'}</button>
      <a href="#/product/${p.id}"><img src="${esc(img)}" alt="${esc(p.title)}" loading="lazy" onerror="this.onerror=null;this.src='https://picsum.photos/seed/jeepoo${p.id}/600/600'"></a>
    </div>
    <div class="product-card-body">
      <h3 class="product-title"><a href="#/product/${p.id}">${esc(p.title)}</a></h3>
      ${p.store ? `<a class="store-link" href="#/store/${esc(p.store.slug)}">by ${esc(p.store.name)}</a>` : ''}
      <div class="rating-line"><span class="stars">${stars(p.rating)}</span> ${Number(p.rating).toFixed(1)} (${p.ratingCount})</div>
      <div class="price-row">
        <span class="price">${money(p.priceCents)}</span>
        ${p.compareAtCents ? `<span class="compare-price">${money(p.compareAtCents)}</span>` : ''}
        ${discount ? `<span class="discount-label">-${discount}%</span>` : ''}
      </div>
      <div class="stock-line">${p.stock <= 0 ? '<span class="stock-out">Out of stock</span>' : p.stock <= 5 ? `<span class="stock-low">Only ${p.stock} left</span>` : ''}</div>
      <div class="card-actions">
        <button type="button" class="btn btn-primary" data-add="${p.id}" ${p.stock <= 0 ? 'disabled' : ''}>Add to Cart</button>
        <button type="button" class="btn btn-wa wa-icon-btn" data-wa-product="${p.id}" aria-label="Chat with seller on WhatsApp about ${esc(p.title)}" title="Chat on WhatsApp">${WA_ICON}</button>
      </div>
    </div>
  </article>`;
}

function storeCard(s) {
  storeCache.set(s.slug, s);
  const accent = s.accentColor || '#ea580c';
  return `
  <article class="store-card" style="--store-accent:${esc(accent)}">
    <div class="store-cover">${s.coverUrl ? `<img src="${esc(s.coverUrl)}" alt="" loading="lazy" onerror="this.remove()">` : ''}</div>
    <div class="store-avatar" aria-hidden="true">${esc((s.name || 'S').trim().charAt(0).toUpperCase())}</div>
    <div class="store-card-body">
      <h3>${esc(s.name)}</h3>
      <p>${esc(s.tagline || s.description || '')}</p>
      <div class="store-meta">${s.productCount ?? 0} products${s.avgRating ? ` · ★ ${Number(s.avgRating).toFixed(1)} seller rating` : ''}</div>
      <div class="store-actions">
        <a class="btn btn-primary btn-sm" href="#/store/${esc(s.slug)}">Visit store</a>
        <button type="button" class="btn btn-wa btn-sm" data-wa-store="${esc(s.slug)}">${WA_ICON} Chat</button>
      </div>
    </div>
  </article>`;
}

function orderCard(o, { vendor = false } = {}) {
  const items = (o.items || []).map((i) => `
    <div class="order-item-row"><span>${i.imageUrl ? `<img class="cart-thumb" style="width:38px;height:38px;vertical-align:middle;margin-right:8px" src="${esc(i.imageUrl)}" alt="" onerror="this.remove()">` : ''}${esc(i.title)} × ${i.quantity}</span><span>${money(i.priceCents * i.quantity)}</span></div>`).join('');
  const statusControl = vendor ? `
    <label class="sr-only" for="status-${o.id}">Order status</label>
    <select id="status-${o.id}" data-order-status="${o.id}" style="width:auto;min-height:40px;padding:8px">
      ${['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'].map((s) => `<option value="${s}" ${s === o.status ? 'selected' : ''}>${s}</option>`).join('')}
    </select>` : `<span class="pill pill-${esc(o.status)}">${esc(o.status)}</span>`;
  const buyerWa = vendor && o.customerPhone
    ? waLink(o.customerPhone, `Hi ${o.customerName}, this is ${o.store?.name || 'the seller'} about your Jeepoo order ${o.code} (status: ${o.status}).`)
    : '';
  return `
  <article class="order-card">
    <div class="order-head">
      <span class="code">${esc(o.code)}</span>
      ${o.store ? `<a class="store-link" href="#/store/${esc(o.store.slug)}">${esc(o.store.name)}</a>` : ''}
      <span class="date">${fmtDate(o.createdAt)}</span>
      <span style="margin-left:auto">${statusControl}</span>
    </div>
    ${vendor ? `<div style="font-size:14px;color:var(--muted);margin-bottom:6px">Buyer: <strong style="color:var(--text)">${esc(o.customerName)}</strong> · ${esc(o.customerPhone)}${o.address ? ` · ${esc(o.address)}` : ''}${o.notes ? `<br>Note: ${esc(o.notes)}` : ''}</div>` : ''}
    ${items}
    <div class="order-item-row"><span>Delivery</span><span>${o.deliveryCents ? money(o.deliveryCents) : 'Free'}</span></div>
    <div class="order-item-row order-total-row"><span>Total</span><span>${money(o.totalCents)}</span></div>
    ${!vendor && o.whatsappUrl ? `
      <div class="wa-order-box">
        <p><strong>Next step:</strong> send this order to the seller on WhatsApp so they can confirm availability and delivery.</p>
        <a class="btn btn-wa btn-block" href="${esc(o.whatsappUrl)}" target="_blank" rel="noopener">${WA_ICON} Send order on WhatsApp</a>
      </div>` : ''}
    ${vendor && buyerWa ? `<div style="margin-top:10px"><a class="btn btn-wa btn-sm" href="${esc(buyerWa)}" target="_blank" rel="noopener">${WA_ICON} Message buyer</a></div>` : ''}
  </article>`;
}

const skeletonGrid = (n = 6) => `<div class="skeleton-grid">${'<div class="skeleton"></div>'.repeat(n)}</div>`;
const errorPanel = (err) => `<div class="empty-state"><h2>Something went wrong</h2><p>${esc(err.message || err)}</p><a class="btn btn-primary" href="#/">Back to home</a></div>`;
const escapeAndLink = (text) => esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');

/* -------------------------------- Views --------------------------------- */

let homeState = { q: '', category: 'All', sort: 'featured' };

async function fetchHomeProducts() {
  const params = new URLSearchParams({ limit: '48', sort: homeState.sort });
  if (homeState.q) params.set('q', homeState.q);
  if (homeState.category && homeState.category !== 'All') params.set('category', homeState.category);
  const data = await api(`/api/products?${params}`);
  data.products.forEach((p) => productCache.set(p.id, p));
  return data;
}

function updateSearchSuggestion(data) {
  const el = $('#search-suggestion');
  if (!el) return;
  const suggestion = data?.didYouMean;
  const current = (homeState.q || '').trim();
  if (suggestion && suggestion !== current) {
    el.innerHTML = `<div class="search-suggestion"><span>${bi(`هل تقصد: <strong>${esc(suggestion)}</strong>؟`, `Did you mean: <strong>${esc(suggestion)}</strong>?`)}</span><button type="button" class="btn btn-primary btn-sm" data-did-you-mean="${esc(suggestion)}">${bi('إظهار النتائج الصحيحة', 'Show correct results')}</button></div>`;
  } else {
    el.innerHTML = '';
  }
}

async function refreshHomeResults() {
  const holder = $('#home-products');
  if (!holder) return;
  const titleEl = $('#home-products-title');
  if (titleEl) {
    titleEl.textContent = homeState.q
      ? (lang === 'ar' ? `نتائج البحث عن “${homeState.q}”` : `Results for “${homeState.q}”`)
      : bi('اليوم على Jeepoo', 'Today on Jeepoo');
  }
  holder.innerHTML = skeletonGrid(6);
  try {
    const data = await fetchHomeProducts();
    holder.innerHTML = productGridHtml(data.products);
    const rc = $('#result-count');
    if (rc) rc.textContent = lang === 'ar' ? productWord(data.total) : `${data.total} product(s)`;
    updateSearchSuggestion(data);
  } catch (err) {
    holder.innerHTML = errorPanel(err);
  }
}

function applyLiveSearch(q) {
  homeState.q = q;
  const { parts } = parseRoute();
  const target = q ? `#/?q=${encodeURIComponent(q)}` : '#/';
  if (parts[0]) {
    location.hash = target;
  } else {
    history.replaceState(null, '', target);
    refreshHomeResults();
  }
}

function productGridHtml(products) {
  return products.length
    ? `<div class="product-grid">${products.map(productCard).join('')}</div>`
    : `<div class="empty-state"><h2>No products found</h2><p>Try a different search or category — new local stores join Jeepoo every week.</p></div>`;
}

async function renderHome(params) {
  homeState = { q: params.get('q') || '', category: 'All', sort: 'featured' };
  const mobileSearch = $('#mobile-search-input');
  const headerSearch = $('#header-search-input');
  if (mobileSearch) mobileSearch.value = homeState.q;
  if (headerSearch) headerSearch.value = homeState.q;

  app.innerHTML = `
    ${disclaimerHtml()}
    <section class="hero">
      <h1>Shop local stores. Chat on WhatsApp. Delivered to your door.</h1>
      <p>Jeepoo brings neighbourhood sellers onto one marketplace — message the seller directly on WhatsApp before you buy.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="#/stores">Browse stores</a>
        <a class="btn btn-wa" href="#/sell">${WA_ICON} Sell on Jeepoo</a>
      </div>
    </section>
    <div class="trust-strip">
      <div class="trust-item"><strong>WhatsApp-first</strong><span>Real sellers reply in minutes</span></div>
      <div class="trust-item"><strong>Local stores</strong><span>Independent sellers near you</span></div>
      <div class="trust-item"><strong>Free delivery 50+ JOD</strong><span>Per store, confirmed on chat</span></div>
      <div class="trust-item"><strong>Pay the seller</strong><span>Cash or card on delivery</span></div>
    </div>
    <section aria-labelledby="home-products-title">
      <h2 id="home-products-title" class="section-title" style="margin-top:6px">${homeState.q ? `Results for “${esc(homeState.q)}”` : 'Today on Jeepoo'}</h2>
      <div id="category-chips" class="chips">${'<span class="chip">Loading categories…</span>'}</div>
      <div class="filter-row">
        <span id="result-count" style="color:var(--muted);font-size:14px"></span>
        <label class="sr-only" for="home-sort">Sort products</label>
        <select id="home-sort" style="width:auto;min-height:42px">
          <option value="featured">Featured</option>
          <option value="price_asc">Price: low to high</option>
          <option value="price_desc">Price: high to low</option>
          <option value="rating">Top rated</option>
          <option value="newest">Newest</option>
        </select>
      </div>
      <div id="search-suggestion"></div>
      <div id="home-products">${skeletonGrid()}</div>
    </section>
    <section aria-labelledby="home-stores-title">
      <h2 id="home-stores-title" class="section-title">Featured stores</h2>
      <div id="home-stores">${skeletonGrid(3)}</div>
      <div style="margin-top:12px"><a class="btn btn-outline" href="#/stores">See all stores</a></div>
    </section>
    <section aria-labelledby="how-title">
      <h2 id="how-title" class="section-title">How Jeepoo ordering works</h2>
      <div class="steps-grid">
        <div class="step-card"><div class="step-num">1</div><h3>Find it &amp; chat</h3><p>Browse many local stores in one place. Tap WhatsApp on any product to ask the seller about size, stock or delivery.</p></div>
        <div class="step-card"><div class="step-num">2</div><h3>Order in a few taps</h3><p>Fill the short checkout, then send your order to the seller on WhatsApp with the full summary attached automatically.</p></div>
        <div class="step-card"><div class="step-num">3</div><h3>Pay on delivery</h3><p>The seller confirms on WhatsApp, you pay when it arrives (cash or card as agreed), and track the order status here.</p></div>
      </div>
    </section>`;

  const sortEl = $('#home-sort');
  sortEl.value = homeState.sort;
  sortEl.addEventListener('change', async () => {
    homeState.sort = sortEl.value;
    $('#home-products').innerHTML = skeletonGrid();
    $('#home-products').innerHTML = productGridHtml((await fetchHomeProducts()).products);
  });

  try {
    const [cats, prods, stores] = await Promise.all([
      api('/api/categories'),
      fetchHomeProducts(),
      api('/api/stores'),
    ]);
    const chips = [{ name: 'All' }, ...cats.categories];
    const chipsEl = $('#category-chips');
    if (chipsEl) {
      chipsEl.innerHTML = chips.map((c) => `<button type="button" class="chip ${c.name === homeState.category ? 'active' : ''}" data-cat="${esc(c.name)}">${esc(c.icon ? `${c.icon} ` : '')}${esc(catLabel(c.name))}${c.productCount !== undefined ? ` (${c.productCount})` : ''}</button>`).join('');
      chipsEl.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-cat]');
        if (!btn) return;
        homeState.category = btn.dataset.cat;
        $$('#category-chips .chip').forEach((ch) => ch.classList.toggle('active', ch === btn));
        const holder = $('#home-products');
        if (holder) {
          holder.innerHTML = skeletonGrid();
          const data = await fetchHomeProducts();
          holder.innerHTML = productGridHtml(data.products);
          const rc = $('#result-count'); if (rc) rc.textContent = `${data.total} product(s)`;
        }
      });
    }
    const holder = $('#home-products');
    if (holder) {
      holder.innerHTML = productGridHtml(prods.products);
      const rc = $('#result-count'); if (rc) rc.textContent = `${prods.total} product(s)`;
      updateSearchSuggestion(prods);
    }
    const storesEl = $('#home-stores');
    if (storesEl) storesEl.innerHTML = stores.stores.length
      ? `<div class="store-grid">${stores.stores.slice(0, 3).map(storeCard).join('')}</div>`
      : '<p style="color:var(--muted)">Stores are joining soon.</p>';
  } catch (err) {
    const holder = $('#home-products');
    if (holder) holder.innerHTML = errorPanel(err);
  }
}

async function renderStores(params) {
  const q = params.get('q') || '';
  app.innerHTML = `
    <h1 class="page-title">All stores</h1>
    <p class="page-sub">Independent sellers on Jeepoo. Every store chats on WhatsApp.</p>
    <form id="stores-search" class="filter-row" role="search">
      <input type="search" name="q" value="${esc(q)}" placeholder="Search stores…" aria-label="Search stores" style="flex:1;min-width:180px;width:auto">
      <button class="btn btn-primary btn-sm" type="submit">Search</button>
    </form>
    <div id="stores-holder">${skeletonGrid(3)}</div>`;
  $('#stores-search').addEventListener('submit', (e) => {
    e.preventDefault();
    location.hash = `#/stores?q=${encodeURIComponent(new FormData(e.target).get('q') || '')}`;
  });
  const storeInput = $('#stores-search input[name="q"]');
  let storeTimer;
  storeInput?.addEventListener('input', () => {
    clearTimeout(storeTimer);
    storeTimer = setTimeout(async () => {
      const qq = storeInput.value.trim();
      history.replaceState(null, '', qq ? `#/stores?q=${encodeURIComponent(qq)}` : '#/stores');
      try {
        const data = await api(`/api/stores${qq ? `?q=${encodeURIComponent(qq)}` : ''}`);
        const holder2 = $('#stores-holder');
        if (holder2) {
          holder2.innerHTML = data.stores.length
            ? `<div class="store-grid">${data.stores.map(storeCard).join('')}</div>`
            : `<div class="empty-state"><h2>No stores found</h2><p>Try another search, or be the first seller in your area.</p><a class="btn btn-primary" href="#/sell">Sell on Jeepoo</a></div>`;
        }
      } catch { /* keep the previous list on transient errors */ }
    }, 250);
  });
  try {
    const data = await api(`/api/stores${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    $('#stores-holder').innerHTML = data.stores.length
      ? `<div class="store-grid">${data.stores.map(storeCard).join('')}</div>`
      : `<div class="empty-state"><h2>No stores found</h2><p>Try another search, or be the first seller in your area.</p><a class="btn btn-primary" href="#/sell">Sell on Jeepoo</a></div>`;
  } catch (err) { $('#stores-holder').innerHTML = errorPanel(err); }
}

async function renderStore(slug) {
  app.innerHTML = skeletonGrid(3);
  try {
    const { store } = await api(`/api/stores/${encodeURIComponent(slug)}`);
    storeCache.set(store.slug, store);
    (store.products || []).forEach((p) => productCache.set(p.id, p));
    const accent = store.accentColor || '#ea580c';
    app.innerHTML = `
      <a class="back-link" href="#/stores">← All stores</a>
      <article class="store-card" style="--store-accent:${esc(accent)};margin-bottom:16px">
        <div class="store-cover" style="height:200px">${store.coverUrl ? `<img src="${esc(store.coverUrl)}" alt="" onerror="this.remove()">` : ''}</div>
        <div class="store-avatar" aria-hidden="true">${esc((store.name || 'S').charAt(0).toUpperCase())}</div>
        <div class="store-card-body">
          <h1 style="margin:4px 0 2px;font-size:24px">${esc(store.name)}</h1>
          <p>${esc(store.tagline || '')}</p>
          ${store.description ? `<p style="color:var(--text)">${esc(store.description)}</p>` : ''}
          <div class="store-meta">${store.products?.length ?? 0} products · Replies on WhatsApp${store.email ? ` · ${esc(store.email)}` : ''}</div>
          <div class="store-actions">
            <button type="button" class="btn btn-wa" data-wa-store="${esc(store.slug)}">${WA_ICON} Chat on WhatsApp</button>
          </div>
        </div>
      </article>
      <h2 class="section-title">Products from ${esc(store.name)}</h2>
      ${productGridHtml(store.products || [])}`;
  } catch (err) { app.innerHTML = errorPanel(err); }
}

async function renderProduct(id) {
  app.innerHTML = skeletonGrid(2);
  try {
    const { product } = await api(`/api/products/${id}`);
    productCache.set(product.id, product);
    let qty = 1;
    const discount = product.compareAtCents && product.compareAtCents > product.priceCents
      ? Math.round((1 - product.priceCents / product.compareAtCents) * 100) : 0;
    app.innerHTML = `
      <a class="back-link" href="#/">← Back to marketplace</a>
      <div class="product-detail">
        <div class="detail-media"><img src="${esc(product.imageUrl || product.images?.[0] || '')}" alt="${esc(product.title)}" onerror="this.onerror=null;this.src='https://picsum.photos/seed/jeepoo${product.id}/900/900'"></div>
        <div class="detail-info">
          ${product.category ? `<span class="pill">${esc(catLabel(product.category))}</span>` : ''}
          <h1>${esc(product.title)}</h1>
          <div class="rating-line"><span class="stars">${stars(product.rating)}</span> ${Number(product.rating).toFixed(1)} · ${product.ratingCount} rating(s)</div>
          <div class="price-row" style="margin-top:8px">
            <span class="price" style="font-size:28px">${money(product.priceCents)}</span>
            ${product.compareAtCents ? `<span class="compare-price" style="font-size:17px">${money(product.compareAtCents)}</span>` : ''}
            ${discount ? `<span class="discount-label">Save ${discount}%</span>` : ''}
          </div>
          ${product.store ? `
          <div class="seller-card">
            <div class="seller-avatar" style="background:${esc(product.store.accentColor || '#ea580c')}">${esc(product.store.name.charAt(0).toUpperCase())}</div>
            <div style="flex:1;min-width:0">
              <div class="seller-name"><a href="#/store/${esc(product.store.slug)}" style="text-decoration:none">${esc(product.store.name)}</a></div>
              <div class="seller-sub">${bi('يُباع ويُسلّم من البائع مباشرة · Jeepoo تربطك به فقط وليست طرفاً في المعاملة', 'Sold & delivered directly by the seller · Jeepoo only connects you and is not part of this transaction')}</div>
            </div>
            <button type="button" class="btn btn-wa btn-sm" data-wa-product="${product.id}">${WA_ICON} Chat</button>
          </div>` : ''}
          <div class="qty-row">
            <label for="qty-value">Qty</label>
            <span class="qty-control">
              <button type="button" id="qty-dec" aria-label="Decrease quantity">−</button>
              <output id="qty-value">1</output>
              <button type="button" id="qty-inc" aria-label="Increase quantity">+</button>
            </span>
            <span style="color:var(--muted);font-size:14px">${product.stock > 0 ? `${product.stock} in stock` : '<strong style="color:var(--danger)">Out of stock</strong>'}</span>
          </div>
          <div class="detail-ctas">
            <button type="button" class="btn btn-wa" data-wa-product="${product.id}">${WA_ICON} Ask &amp; order on WhatsApp</button>
            <button type="button" class="btn btn-primary" id="buy-add" ${product.stock <= 0 ? 'disabled' : ''}>Add to Cart</button>
            <button type="button" class="btn btn-outline" id="listen-product">🔊 ${bi('استمع لوصف المنتج والسعر والبائع', 'Listen: product, price & seller')}</button>
          </div>
          <div class="delivery-note">Free delivery for this store on orders over 50.00 JOD (otherwise 3.00 JOD). The seller confirms stock, delivery time and payment (cash/card on delivery) on WhatsApp before you pay anything.</div>
          <form id="report-form" class="form-card" style="margin-top:14px">
            <h3 style="margin:0 0 4px;font-size:16px">${bi('الإبلاغ عن منتج مخالف', 'Report a prohibited item')}</h3>
            <p style="color:var(--muted);font-size:13.5px;margin:0 0 12px">${bi('Jeepoo لا تبيع هذا المنتج ولا تشارك في بيعه. إذا كان مخالفاً للقوانين الأردنية أو لسياسة الأصناف المحظورة، بلّغ عنه وسيراجعه فريقنا.', 'Jeepoo does not sell this item and plays no part in selling it. If it breaks Jordanian law or the prohibited-items policy, report it and our team will review it.')}</p>
            <div class="form-row">
              <div class="field"><label for="report-reason">${bi('سبب البلاغ', 'Reason')}</label>
                <select id="report-reason" name="reason">
                  <option value="prohibited">${bi('صنف محظور قانوناً', 'Prohibited by law')}</option>
                  <option value="counterfeit">${bi('بضاعة مقلدة أو مزيفة', 'Counterfeit / fake')}</option>
                  <option value="unsafe">${bi('غير آمن أو خطير', 'Unsafe / dangerous')}</option>
                  <option value="scam">${bi('احتيال أو تضليل', 'Scam / misleading')}</option>
                  <option value="other">${bi('أخرى', 'Other')}</option>
                </select></div>
              <div class="field"><label for="report-contact">${bi('بيانات التواصل (اختياري)', 'Your contact (optional)')}</label><input id="report-contact" name="contact" type="text" placeholder="${bi('واتساب أو بريد', 'WhatsApp or email')}"></div>
            </div>
            <div class="field"><label for="report-details">${bi('تفاصيل إضافية', 'Details')}</label><textarea id="report-details" name="details" rows="2" maxlength="500"></textarea></div>
            <div class="field-error" id="report-error"></div>
            <div id="report-done"></div>
            <button class="btn btn-outline btn-sm" type="submit">${bi('إرسال البلاغ', 'Submit report')}</button>
            <a href="#/prohibited" style="font-size:13.5px;color:var(--accent-dark);font-weight:700;margin-inline-start:10px">${bi('سياسة الأصناف المحظورة', 'Prohibited-items policy')}</a>
          </form>
          ${product.description ? `<h2 class="section-title">About this item</h2><p style="color:var(--muted)">${esc(product.description)}</p>` : ''}
        </div>
      </div>
      <h2 class="section-title">Customer reviews</h2>
      <div id="reviews-list">
        ${(product.reviews || []).length
          ? product.reviews.map((r) => `<div class="review-card"><span class="stars">${stars(r.rating)}</span> <strong>${esc(r.authorName)}</strong> <span style="color:var(--muted);font-size:13px">${fmtDate(r.createdAt)}</span><p style="margin:6px 0 0">${esc(r.comment || '')}</p></div>`).join('')
          : '<p style="color:var(--muted)">No reviews yet — be the first after you buy.</p>'}
      </div>
      ${currentUser ? `
      <form id="review-form" class="form-card">
        <h2 style="margin-top:0;font-size:18px">Write a review</h2>
        <div class="field"><label for="review-rating">Rating</label>
          <select id="review-rating" name="rating" style="width:auto"><option>5</option><option>4</option><option>3</option><option>2</option><option>1</option></select></div>
        <div class="field"><label for="review-comment">Comment</label><textarea id="review-comment" name="comment" maxlength="500" placeholder="What was it like to buy from this seller?"></textarea></div>
        <button class="btn btn-primary" type="submit">Post review</button>
      </form>` : `<p style="color:var(--muted)"><a href="#/login" style="color:var(--accent-dark);font-weight:700">Log in</a> to write a review.</p>`}
      ${product.related?.length ? `<h2 class="section-title">You may also like</h2><div class="product-grid">${product.related.map(productCard).join('')}</div>` : ''}`;

    $('#qty-dec').addEventListener('click', () => { qty = Math.max(1, qty - 1); $('#qty-value').textContent = qty; });
    $('#qty-inc').addEventListener('click', () => { qty = Math.min(Math.max(1, product.stock), qty + 1); $('#qty-value').textContent = qty; });
    $('#buy-add')?.addEventListener('click', () => { addToCart(product, qty); });
    $('#listen-product')?.addEventListener('click', async () => {
      const text = lang === 'ar'
        ? `${product.title}. السعر ${money(product.priceCents)}${product.compareAtCents ? ` بدلاً من ${money(product.compareAtCents)}` : ''}. البائع: ${product.store?.name || ''}. ${product.stock > 0 ? `متوفر: ${product.stock} قطعة` : 'نفد من المخزون'}. التوصيل مجاني فوق خمسين ديناراً من هذا المتجر، وإلا ثلاثة دنانير. للطلب أو الاستفسار اضغط زر واتساب.`
        : `${product.title}. Price ${money(product.priceCents)}${product.compareAtCents ? `, was ${money(product.compareAtCents)}` : ''}. Seller: ${product.store?.name || ''}. ${product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}. Delivery from this store is free over 50 JOD, otherwise 3 JOD. Tap the WhatsApp button to ask or order.`;
      lastSpokenText = text;
      const spoken = await window.JeepooVoice?.speak(text, { lang });
      if (!spoken) toast(bi('النطق الصوتي غير متاح في هذا المتصفح', 'Voice playback is not available in this browser'));
    });
    $('#report-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#report-error'); const doneEl = $('#report-done');
      errEl.textContent = ''; doneEl.innerHTML = '';
      try {
        const res = await postJson('/api/reports', {
          productId: product.id,
          reason: e.target.reason.value,
          details: e.target.details.value.trim(),
          contact: e.target.contact.value.trim(),
          name: savedBuyer.name || currentUser?.name || '',
        });
        doneEl.innerHTML = `<div class="alert alert-success">${bi('شكراً لك. استلمنا بلاغك وسيراجعه فريق Jeepoo، وقد نخفي المنتج أثناء المراجعة.', 'Thank you. We received your report and the Jeepoo team will review it — the listing may be hidden meanwhile.')}${res.flaggedCategory ? `<br><strong>${bi('تصنيف محظور محتمل', 'Likely prohibited category')}:</strong> ${esc(lang === 'ar' ? res.flaggedCategory.titleAr : res.flaggedCategory.titleEn)}` : ''}</div>`;
        e.target.reset();
      } catch (err) { errEl.textContent = err.message; }
    });
    $('#review-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await postJson(`/api/products/${product.id}/reviews`, { rating: Number(e.target.rating.value), comment: e.target.comment.value.trim() });
        toast('Review posted — thank you');
        renderProduct(product.id);
      } catch (err) { toast(err.message); }
    });
  } catch (err) { app.innerHTML = errorPanel(err); }
}

function cartGroups() {
  const groups = new Map();
  for (const item of cart) {
    const key = item.storeSlug || 'store';
    if (!groups.has(key)) groups.set(key, { storeName: item.storeName || 'Seller', storeSlug: item.storeSlug, items: [], subtotal: 0 });
    const g = groups.get(key);
    g.items.push(item);
    g.subtotal += item.priceCents * item.qty;
  }
  return [...groups.values()];
}
const deliveryFor = (subtotal) => (subtotal >= 5000 ? 0 : 300);

function renderCart() {
  if (!cart.length) {
    app.innerHTML = `<div class="empty-state"><h2>Your cart is empty</h2><p>Add something from a local store — then send the order to the seller on WhatsApp in one tap.</p><a class="btn btn-primary" href="#/">Start shopping</a></div>`;
    return;
  }
  const groups = cartGroups();
  const subtotal = groups.reduce((s, g) => s + g.subtotal, 0);
  const delivery = groups.reduce((s, g) => s + deliveryFor(g.subtotal), 0);
  app.innerHTML = `
    <h1 class="page-title">Your cart</h1>
    <p class="page-sub">${cartCount()} item(s). Checkout splits your order by store — each seller gets their own order on WhatsApp.</p>
    <div class="cart-layout">
      <div>
        ${groups.map((g) => `
          <div class="cart-line">
            <div style="font-weight:700;margin-bottom:8px">${g.storeSlug ? `<a href="#/store/${esc(g.storeSlug)}" style="text-decoration:none">${esc(g.storeName)}</a>` : esc(g.storeName)} <span style="color:var(--muted);font-weight:400;font-size:13px">· free delivery over 50.00 JOD</span></div>
            ${g.items.map((i) => `
              <div class="cart-line-item" style="padding:8px 0;border-top:1px solid var(--border)">
                <a href="#/product/${i.id}"><img class="cart-thumb" src="${esc(i.imageUrl || `https://picsum.photos/seed/jeepoo${i.id}/200/200`)}" alt="" onerror="this.onerror=null;this.src='https://picsum.photos/seed/jeepoo${i.id}/200/200'"></a>
                <div style="flex:1;min-width:0">
                  <div style="font-weight:600"><a href="#/product/${i.id}" style="text-decoration:none">${esc(i.title)}</a></div>
                  <div style="color:var(--muted);font-size:14px">${money(i.priceCents)} each</div>
                  <div style="display:flex;gap:8px;align-items:center;margin-top:6px;flex-wrap:wrap">
                    <span class="qty-control">
                      <button type="button" data-cart-dec="${i.id}" aria-label="Decrease">−</button><output>${i.qty}</output><button type="button" data-cart-inc="${i.id}" aria-label="Increase">+</button>
                    </span>
                    <button type="button" class="btn btn-ghost btn-sm" data-cart-remove="${i.id}" style="color:var(--danger)">Remove</button>
                  </div>
                </div>
                <strong>${money(i.priceCents * i.qty)}</strong>
              </div>`).join('')}
          </div>`).join('')}
      </div>
      <aside class="summary-box">
        <h2 style="margin:0 0 6px;font-size:18px">Order summary</h2>
        <div class="summary-row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
        <div class="summary-row"><span>Delivery (est.)</span><span>${delivery ? money(delivery) : 'Free'}</span></div>
        <div class="summary-row total"><span>Estimated total</span><span>${money(subtotal + delivery)}</span></div>
        <p style="color:var(--muted);font-size:13.5px">Final prices are confirmed by each seller. You pay the seller (cash/card on delivery) — Jeepoo never charges your card first.</p>
        <a class="btn btn-primary btn-block" href="#/checkout">Checkout</a>
        <a class="btn btn-outline btn-block" href="#/" style="margin-top:8px">Continue shopping</a>
      </aside>
    </div>`;
}

function renderCheckout() {
  if (!cart.length) { location.hash = '#/cart'; return; }
  const groups = cartGroups();
  const subtotal = groups.reduce((s, g) => s + g.subtotal, 0);
  const delivery = groups.reduce((s, g) => s + deliveryFor(g.subtotal), 0);
  app.innerHTML = `
    <h1 class="page-title">Checkout</h1>
    <p class="page-sub">One order is created per store. After placing it, you send each order to its seller on WhatsApp.</p>
    <div id="checkout-alert"></div>
    <div class="checkout-layout">
      <form id="checkout-form" class="form-card" novalidate>
        <div class="field"><label for="co-name">Full name *</label><input id="co-name" name="name" type="text" autocomplete="name" required value="${esc(savedBuyer.name || currentUser?.name || '')}"></div>
        <div class="form-row">
          <div class="field"><label for="co-phone">WhatsApp number *</label><input id="co-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+96279…" required value="${esc(savedBuyer.phone || currentUser?.phone || currentUser?.whatsapp || '')}"><div class="hint">Sellers reply here to confirm your order.</div></div>
          <div class="field"><label for="co-email">Email</label><input id="co-email" name="email" type="email" autocomplete="email" value="${esc(savedBuyer.email || currentUser?.email || '')}"><div class="hint">For your order confirmation email.</div></div>
        </div>
        <div class="field"><label for="co-address">Delivery address</label><input id="co-address" name="address" type="text" autocomplete="street-address" placeholder="City, area, street, building…"></div>
        <div class="field"><label for="co-notes">Note for sellers (optional)</label><textarea id="co-notes" name="notes" placeholder="Preferred delivery time, colour/size choice…"></textarea></div>
        <div class="alert alert-warn">${bi('الدفع والتوصيل يتم مباشرة بينك وبين كل بائع على واتساب (عند الاستلام مثلاً). Jeepoo ليست طرفاً في المعاملة ولا تستلم أي دفعات.', 'Payment and delivery are arranged directly between you and each seller on WhatsApp (for example cash on delivery). Jeepoo is not a party to the transaction and takes no payment.')}</div>
        <button class="btn btn-primary btn-block" type="submit" id="place-order-btn">Place order (${groups.length} seller${groups.length === 1 ? '' : 's'})</button>
      </form>
      <aside class="summary-box">
        <h2 style="margin:0 0 6px;font-size:18px">Your order</h2>
        ${groups.map((g) => `<div style="padding:8px 0;border-bottom:1px dashed var(--border)"><strong>${esc(g.storeName)}</strong><div style="font-size:13.5px;color:var(--muted)">${g.items.map((i) => `${esc(i.title)} × ${i.qty}`).join('<br>')}</div><div style="text-align:right;font-weight:600">${money(g.subtotal + deliveryFor(g.subtotal))}</div></div>`).join('')}
        <div class="summary-row"><span>Subtotal</span><span>${money(subtotal)}</span></div>
        <div class="summary-row"><span>Delivery (est.)</span><span>${delivery ? money(delivery) : 'Free'}</span></div>
        <div class="summary-row total"><span>Estimated total</span><span>${money(subtotal + delivery)}</span></div>
      </aside>
    </div>`;

  $('#checkout-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.target;
    const btn = $('#place-order-btn');
    btn.disabled = true; btn.textContent = 'Placing your order…';
    const customer = {
      name: form.name.value.trim(), phone: form.phone.value.trim(),
      email: form.email.value.trim(), address: form.address.value.trim(), notes: form.notes.value.trim(),
    };
    savedBuyer = { name: customer.name, phone: customer.phone, email: customer.email };
    saveJson('jeepoo_buyer_v1', savedBuyer);
    try {
      const res = await postJson('/api/orders', { customer, lang, items: cart.map((i) => ({ productId: i.id, quantity: i.qty })) });
      const previous = loadJson('jeepoo_guest_orders_v1', []);
      saveJson('jeepoo_guest_orders_v1', [...res.orders, ...previous]);
      cart = []; persistCart();
      renderOrderSuccess(res.orders);
      window.scrollTo({ top: 0 });
    } catch (err) {
      $('#checkout-alert').innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
      btn.disabled = false; btn.textContent = `Place order (${groups.length} seller${groups.length === 1 ? '' : 's'})`;
    }
  });
}

function renderOrderSuccess(orders) {
  app.innerHTML = `
    <div class="empty-state" style="margin-bottom:16px">
      <h2>Order placed 🎉</h2>
      <p>${orders.length > 1 ? `${orders.length} orders created — one per seller.` : 'Your order was created.'} Send each one to its seller on WhatsApp now so they can confirm stock and delivery.</p>
    </div>
    ${orders.map((o) => orderCard(o)).join('')}
    <div style="text-align:center;margin-top:16px"><a class="btn btn-outline" href="#/orders">Track my orders</a> <a class="btn btn-primary" href="#/">Keep shopping</a></div>`;
}

async function renderOrders() {
  app.innerHTML = `
    <h1 class="page-title">My orders</h1>
    <p class="page-sub">Status updates from sellers land here. Chasing something? Message the seller on WhatsApp from the order card.</p>
    <div class="form-card">
      <h2 style="margin-top:0;font-size:17px">Track an order with its code</h2>
      <form id="track-form">
        <div class="form-row">
          <div class="field"><label for="track-code">Order code</label><input id="track-code" name="code" type="text" placeholder="JP-20261217-ABC123" required></div>
          <div class="field"><label for="track-phone">WhatsApp number used at checkout</label><input id="track-phone" name="phone" type="tel" inputmode="tel" placeholder="+96279…" required></div>
        </div>
        <button class="btn btn-outline" type="submit">Track order</button>
        <div class="field-error" id="track-error"></div>
      </form>
    </div>
    <div id="track-result"></div>
    <div id="orders-holder">${skeletonGrid(2)}</div>`;

  $('#track-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const q = new URLSearchParams({ code: e.target.code.value.trim(), phone: e.target.phone.value.trim() });
    const result = $('#track-result'); const errEl = $('#track-error');
    errEl.textContent = ''; result.innerHTML = '';
    try {
      const res = await api(`/api/orders/track?${q}`);
      result.innerHTML = orderCard(res.order);
    } catch (err) { errEl.textContent = err.message; }
  });

  const holder = $('#orders-holder');
  if (currentUser) {
    try {
      const res = await api('/api/my/orders');
      holder.innerHTML = res.orders.length ? res.orders.map((o) => orderCard(o)).join('')
        : `<div class="empty-state"><h2>No orders yet</h2><p>When you place an order while logged in, it will appear here with live seller updates.</p><a class="btn btn-primary" href="#/">Start shopping</a></div>`;
    } catch (err) { holder.innerHTML = errorPanel(err); }
  } else {
    const saved = loadJson('jeepoo_guest_orders_v1', []);
    holder.innerHTML = saved.length
      ? `<h2 class="section-title" style="margin-top:4px">Orders from this device</h2>${saved.map((o) => orderCard(o)).join('')}<p style="color:var(--muted);font-size:13.5px">Tip: <a href="#/login" style="font-weight:700;color:var(--accent-dark)">log in</a> after ordering with the same email to keep everything in one place next time.</p>`
      : `<div class="empty-state"><h2>No orders yet</h2><p>Place an order and it will show up here (and we will email your confirmation).</p><a class="btn btn-primary" href="#/">Start shopping</a></div>`;
  }
}

/* -------------------------------- Auth ---------------------------------- */

function authShell(title, sub, inner) {
  return `<div class="container-narrow">
    <div class="form-card" style="margin-top:14px">
      <h1 class="page-title">${esc(title)}</h1>
      <p class="page-sub" style="margin-bottom:14px">${esc(sub)}</p>
      <div id="auth-alert"></div>
      ${inner}
    </div>
  </div>`;
}
const showAuthError = (msg) => { const el = $('#auth-alert'); if (el) el.innerHTML = `<div class="alert alert-error">${esc(msg)}</div>`; };
const formObj = (form) => Object.fromEntries(new FormData(form).entries());

function renderLogin(params) {
  const next = params.get('next') || '';
  app.innerHTML = authShell('Welcome back', 'Log in to track orders, chat history and your store.', `
    <form id="login-form" novalidate>
      <div class="field"><label for="li-email">Email</label><input id="li-email" name="email" type="email" autocomplete="email" required></div>
      <div class="field"><label for="li-password">Password</label><input id="li-password" name="password" type="password" autocomplete="current-password" required></div>
      <button class="btn btn-primary btn-block" type="submit">Log in</button>
      <p style="text-align:right;margin:10px 0 0"><a href="#/forgot" style="color:var(--accent-dark);font-weight:600;font-size:14px">Forgot password?</a></p>
    </form>
    <p class="auth-alt">New to Jeepoo? <a href="#/register">Create an account</a></p>
    ${devMode ? `<div class="alert alert-warn" style="margin-top:14px">Demo accounts — Buyer: <strong>buyer@jeepoo.local / Buyer12345!</strong> · Seller: <strong>tech@jeepoo.local / Vendor12345!</strong></div>` : ''}`);
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await postJson('/api/auth/login', formObj(e.target));
      currentUser = res.user;
      updateAccountLink();
      toast(`Welcome back, ${currentUser.name.split(' ')[0]}`);
      location.hash = next && next.startsWith('/') ? `#${next}` : (currentUser.role === 'vendor' ? '#/vendor' : '#/');
    } catch (err) { showAuthError(err.message); }
  });
}

function renderRegister(params) {
  const presetRole = params.get('role') === 'vendor' ? 'vendor' : 'buyer';
  app.innerHTML = authShell('Create your Jeepoo account', 'One account to shop and sell. Email verification keeps sellers honest.', `
    <form id="register-form" novalidate>
      <div class="role-choice" role="radiogroup" aria-label="Account type">
        <label><input type="radio" name="role" value="buyer" ${presetRole === 'buyer' ? 'checked' : ''}><strong>I want to shop</strong><span>Buy from many local stores, chat on WhatsApp.</span></label>
        <label><input type="radio" name="role" value="vendor" ${presetRole === 'vendor' ? 'checked' : ''}><strong>I want to sell</strong><span>Open your own store and receive orders on WhatsApp.</span></label>
      </div>
      <div class="field"><label for="rg-name">Full name *</label><input id="rg-name" name="name" type="text" autocomplete="name" required></div>
      <div class="field"><label for="rg-email">Email *</label><input id="rg-email" name="email" type="email" autocomplete="email" required><div class="hint">We send a verification link and order confirmations here.</div></div>
      <div class="form-row">
        <div class="field"><label for="rg-password">Password *</label><input id="rg-password" name="password" type="password" autocomplete="new-password" required><div class="hint">At least 8 characters.</div></div>
        <div class="field"><label for="rg-phone">WhatsApp number</label><input id="rg-phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+96279…"><div class="hint">Sellers reply here.</div></div>
      </div>
      <button class="btn btn-primary btn-block" type="submit">Create account</button>
    </form>
    <p class="auth-alt">Already have an account? <a href="#/login">Log in</a></p>
    <div id="register-done"></div>`);
  $('#register-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await postJson('/api/auth/register', formObj(e.target));
      currentUser = res.user;
      updateAccountLink();
      $('#register-done').innerHTML = `
        <div class="alert alert-success" style="margin-top:14px">
          Account created — a verification email was sent to <strong>${esc(res.user.email)}</strong>.
          ${devMode ? `<br><br>Demo mode (email provider: ${esc(emailProvider)}): <a href="#/dev-emails" style="font-weight:800">open your outbox email →</a>` : ''}
          <br><br><a class="btn btn-primary btn-sm" href="${res.user.role === 'vendor' ? '#/vendor' : '#/'}" style="margin-top:6px">${res.user.role === 'vendor' ? 'Set up my store' : 'Start shopping'}</a>
        </div>`;
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
    } catch (err) { showAuthError(err.message); }
  });
}

function renderForgot() {
  app.innerHTML = authShell('Reset your password', 'Enter your account email and we will send you a reset link.', `
    <form id="forgot-form" novalidate>
      <div class="field"><label for="fp-email">Email</label><input id="fp-email" name="email" type="email" autocomplete="email" required></div>
      <button class="btn btn-primary btn-block" type="submit">Send reset link</button>
    </form>
    <div id="forgot-done" style="margin-top:14px"></div>
    <p class="auth-alt"><a href="#/login">Back to login</a></p>`);
  $('#forgot-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await postJson('/api/auth/forgot', formObj(e.target));
      $('#forgot-done').innerHTML = `<div class="alert alert-success">${esc(res.message)}${devMode ? `<br><a href="#/dev-emails" style="font-weight:800">Demo mode: open the outbox email →</a>` : ''}</div>`;
    } catch (err) { showAuthError(err.message); }
  });
}

function renderReset(params) {
  const token = params.get('token') || '';
  app.innerHTML = authShell('Choose a new password', 'This link works once and expires after an hour.', `
    <form id="reset-form" novalidate>
      <div class="field"><label for="rs-password">New password</label><input id="rs-password" name="password" type="password" autocomplete="new-password" required><div class="hint">At least 8 characters.</div></div>
      <div class="field"><label for="rs-confirm">Confirm password</label><input id="rs-confirm" name="confirm" type="password" autocomplete="new-password" required></div>
      <button class="btn btn-primary btn-block" type="submit">Set new password</button>
    </form>`);
  $('#reset-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = formObj(e.target);
    if (f.password !== f.confirm) return showAuthError('Passwords do not match.');
    try {
      const res = await postJson('/api/auth/reset', { token, password: f.password });
      app.innerHTML = authShell('Password updated', res.message, `<a class="btn btn-primary btn-block" href="#/login">Log in</a>`);
    } catch (err) { showAuthError(err.message); }
  });
}

async function renderVerify(params) {
  const token = params.get('token') || '';
  app.innerHTML = authShell('Verifying your email…', 'One moment.', '<p style="color:var(--muted)">Checking your verification link…</p>');
  try {
    const res = await postJson('/api/auth/verify', { token });
    if (currentUser && res.user) currentUser = res.user;
    updateAccountLink();
    app.innerHTML = authShell('Email verified ✓', `${res.user.name}, your Jeepoo account is fully activated. You are ready to shop or sell.`, `
      <a class="btn btn-primary btn-block" href="${res.user.role === 'vendor' ? '#/vendor' : '#/'}">${res.user.role === 'vendor' ? 'Set up my store' : 'Start shopping'}</a>`);
  } catch (err) {
    app.innerHTML = authShell('Verification link problem', err.message, `
      ${currentUser && !currentUser.emailVerified ? '<button class="btn btn-primary btn-block" id="resend-verify" type="button">Resend verification email</button>' : '<a class="btn btn-primary btn-block" href="#/login">Go to login</a>'}`);
    $('#resend-verify')?.addEventListener('click', async (ev) => {
      ev.target.disabled = true;
      try { const r = await postJson('/api/auth/resend-verification', {}); toast(r.message); if (devMode) location.hash = '#/dev-emails'; }
      catch (e2) { toast(e2.message); ev.target.disabled = false; }
    });
  }
}

async function renderAccount() {
  if (!currentUser) {
    app.innerHTML = `<div class="empty-state" style="margin-top:16px"><h2>Your Jeepoo account</h2><p>Log in to track orders, save favourites and — if you sell — run your store.</p><a class="btn btn-primary" href="#/login">Log in</a> <a class="btn btn-outline" href="#/register">Create account</a></div>`;
    return;
  }
  const me = await api('/api/me').catch(() => null);
  const store = me?.store || null;
  app.innerHTML = `
    <h1 class="page-title">Hi, ${esc(currentUser.name)}</h1>
    <p class="page-sub">${esc(currentUser.email)} · ${esc(currentUser.role === 'vendor' ? 'Seller' : currentUser.role === 'admin' ? 'Admin' : 'Buyer')} ${currentUser.emailVerified ? '· <span style="color:var(--wa);font-weight:700">email verified</span>' : '· <span style="color:var(--danger);font-weight:700">email not verified</span>'}</p>
    <div id="account-alert"></div>
    <div class="form-card">
      <h2 style="margin-top:0;font-size:18px">Profile</h2>
      <form id="profile-form">
        <div class="field"><label for="pf-name">Full name</label><input id="pf-name" name="name" type="text" value="${esc(currentUser.name)}"></div>
        <div class="form-row">
          <div class="field"><label for="pf-phone">Phone</label><input id="pf-phone" name="phone" type="tel" value="${esc(currentUser.phone || '')}"></div>
          <div class="field"><label for="pf-whatsapp">WhatsApp</label><input id="pf-whatsapp" name="whatsapp" type="tel" value="${esc(currentUser.whatsapp || '')}" placeholder="+96279…"></div>
        </div>
        <button class="btn btn-primary" type="submit">Save profile</button>
      </form>
      ${!currentUser.emailVerified ? `<button class="btn btn-outline btn-sm" id="resend-verify-2" type="button" style="margin-top:12px">Resend verification email</button>` : ''}
    </div>
    <div class="form-card">
      <h2 style="margin-top:0;font-size:18px">Shortcuts</h2>
      <div class="row-actions">
        <a class="btn btn-outline btn-sm" href="#/orders">My orders</a>
        ${currentUser.role === 'vendor' ? `<a class="btn btn-primary btn-sm" href="#/vendor">Vendor dashboard${store ? ` — ${esc(store.name)}` : ''}</a>` : ''}
        ${currentUser.role === 'buyer' ? `<button class="btn btn-primary btn-sm" id="become-vendor" type="button">Become a seller</button>` : ''}
        ${currentUser.role === 'admin' ? `<a class="btn btn-outline btn-sm" href="#/admin">Admin overview</a>` : ''}
        <button class="btn btn-danger btn-sm" id="logout-btn" type="button">Log out</button>
      </div>
    </div>`;
  $('#profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await patchJson('/api/me', formObj(e.target));
      currentUser = res.user; updateAccountLink(); toast('Profile saved');
    } catch (err) { $('#account-alert').innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`; }
  });
  $('#resend-verify-2')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { const r = await postJson('/api/auth/resend-verification', {}); toast(r.message); if (devMode) location.hash = '#/dev-emails'; }
    catch (err) { toast(err.message); e.target.disabled = false; }
  });
  $('#become-vendor')?.addEventListener('click', async (e) => {
    e.target.disabled = true;
    try { const r = await postJson('/api/me/become-vendor', {}); currentUser = r.user; updateAccountLink(); toast('You are a seller now — create your store'); location.hash = '#/vendor'; }
    catch (err) { toast(err.message); e.target.disabled = false; }
  });
  $('#logout-btn').addEventListener('click', async () => {
    await postJson('/api/auth/logout', {}).catch(() => {});
    currentUser = null; updateAccountLink(); toast('Logged out'); location.hash = '#/';
  });
}

function updateAccountLink() {
  const el = $('#account-link');
  if (!el) return;
  if (!currentUser) el.textContent = bi('الحساب', 'Account');
  else if (currentUser.role === 'vendor') el.textContent = bi('متجري', 'My Store');
  else el.textContent = currentUser.name.split(' ')[0];
}

/* ------------------------------- Vendor --------------------------------- */

async function renderVendor() {
  if (!currentUser) { location.hash = '#/login?next=/vendor'; return; }
  app.innerHTML = skeletonGrid(3);
  try {
    const data = await api('/api/vendor/dashboard');
    vendorData = data;
    renderVendorDashboard(data);
  } catch (err) { app.innerHTML = errorPanel(err); }
}

function renderVendorDashboard(data) {
  const { store, stats } = data;
  if (!store) {
    app.innerHTML = `
      <h1 class="page-title">Sell on Jeepoo</h1>
      <p class="page-sub">Create your store once — then you get your own storefront, product list and buyer messages on WhatsApp.</p>
      ${currentUser.role === 'buyer' ? `<div class="alert alert-warn">Your account is a buyer account. <button class="btn btn-primary btn-sm" id="become-vendor-2" type="button">Become a seller</button></div>` : ''}
      <form id="create-store-form" class="form-card">
        <h2 style="margin-top:0;font-size:18px">Create your store</h2>
        <div class="field"><label for="st-name">Store name *</label><input id="st-name" name="name" type="text" placeholder="e.g. Zara Cosmetics" required></div>
        <div class="field"><label for="st-slug">Store URL slug (optional)</label><input id="st-slug" name="slug" type="text" placeholder="leave blank — we generate it from the name"><div class="hint">Your page will be jeepoo…/#/store/&lt;slug&gt;</div></div>
        <div class="field"><label for="st-tagline">Tagline</label><input id="st-tagline" name="tagline" type="text" placeholder="Short promise to shoppers"></div>
        <div class="form-row">
          <div class="field"><label for="st-whatsapp">Store WhatsApp number *</label><input id="st-whatsapp" name="whatsapp" type="tel" inputmode="tel" placeholder="+96279…" required><div class="hint">Buyers message this number. Use your business WhatsApp.</div></div>
          <div class="field"><label for="st-email">Store email</label><input id="st-email" name="email" type="email" placeholder="Orders also emailed here"></div>
        </div>
        <div class="field"><label for="st-desc">About your store</label><textarea id="st-desc" name="description" placeholder="Delivery areas, warranty, working hours…"></textarea></div>
        <div class="field"><label for="st-accent">Brand colour</label><input id="st-accent" name="accentColor" type="color" value="#ea580c"></div>
        <div class="field"><label style="display:flex;gap:10px;align-items:flex-start;font-weight:400;cursor:pointer"><input type="checkbox" name="agreePolicy" required style="width:20px;height:20px;margin-top:3px;accent-color:var(--accent);flex:0 0 auto"><span>${bi('أوافق على أنني لن أدرج أي أصناف محظورة بموجب القوانين الأردنية أو ', 'I agree not to list any items prohibited under Jordanian law or ')}<a href="#/prohibited" style="color:var(--accent-dark);font-weight:700">${bi('سياسة Jeepoo للأصناف المحظورة', 'Jeepoo prohibited-items policy')}</a>${bi('. وأتحمل مسؤولية منتجاتي ودقة أوصافها والتزامها بالقانون.', '. I take responsibility for my products, their descriptions and legal compliance.')}</span></label></div>
        <div class="field-error" id="store-error"></div>
        <button class="btn btn-primary btn-block" type="submit">Create store</button>
      </form>`;
    $('#become-vendor-2')?.addEventListener('click', async (e) => {
      e.target.disabled = true;
      try { const r = await postJson('/api/me/become-vendor', {}); currentUser = r.user; updateAccountLink(); renderVendor(); }
      catch (err) { toast(err.message); e.target.disabled = false; }
    });
    $('#create-store-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await postJson('/api/stores', { ...formObj(e.target), agreePolicy: e.target.agreePolicy?.checked === true });
        toast('Store created — welcome to Jeepoo');
        renderVendor();
      } catch (err) { $('#store-error').textContent = err.message; }
    });
    return;
  }

  const categories = [...new Set(['Electronics', 'Fashion', 'Home & Kitchen', 'Beauty', 'Accessories', ...new Set(data.products.map((p) => p.category).filter(Boolean))])];
  app.innerHTML = `
    <div style="display:flex;gap:10px;align-items:start;flex-wrap:wrap">
      <div style="flex:1;min-width:220px">
        <h1 class="page-title">${esc(store.name)} <span class="pill pill-delivered">live</span></h1>
        <p class="page-sub">Store page: <a href="#/store/${esc(store.slug)}" style="color:var(--accent-dark);font-weight:700">/#/store/${esc(store.slug)}</a> · WhatsApp: ${esc(store.whatsapp)}</p>
      </div>
      <a class="btn btn-outline btn-sm" href="#/store/${esc(store.slug)}">View my store</a>
    </div>
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-num">${stats.products}</div><div class="stat-label">Live products</div></div>
      <div class="stat-card"><div class="stat-num">${stats.pendingOrders}</div><div class="stat-label">Pending orders</div></div>
      <div class="stat-card"><div class="stat-num">${stats.newInquiries}</div><div class="stat-label">New buyer messages</div></div>
      <div class="stat-card"><div class="stat-num">${money(stats.revenueCents)}</div><div class="stat-label">Revenue (excl. cancelled)</div></div>
    </div>
    <div class="dash-tabs" role="tablist">
      ${['overview', 'products', 'orders', 'inquiries', 'settings'].map((t, i) => `<button type="button" class="chip ${i === 0 ? 'active' : ''}" data-tab="${t}">${t[0].toUpperCase() + t.slice(1)}${t === 'orders' && stats.pendingOrders ? ` (${stats.pendingOrders})` : ''}${t === 'inquiries' && stats.newInquiries ? ` (${stats.newInquiries})` : ''}</button>`).join('')}
    </div>

    <section class="dash-section active" data-panel="overview">
      <div class="form-card">
        <h2 style="margin-top:0;font-size:17px">Buyer messages on WhatsApp</h2>
        <p style="color:var(--muted);margin-top:0">Every “Chat on WhatsApp” tap on your products is saved here even if the buyer does not finish sending — so no lead is lost.</p>
        ${data.inquiries.slice(0, 3).map(inquiryRow).join('') || '<p style="color:var(--muted)">No buyer messages yet. Share your store link (#/store/' + esc(store.slug) + ') on your socials.</p>'}
      </div>
      <div class="form-card">
        <h2 style="margin-top:0;font-size:17px">Latest orders</h2>
        ${data.orders.slice(0, 3).map((o) => orderCard(o, { vendor: true })).join('') || '<p style="color:var(--muted)">No orders yet.</p>'}
      </div>
    </section>

    <section class="dash-section" data-panel="products">
      <form id="product-form" class="form-card">
        <h2 style="margin-top:0;font-size:17px" id="product-form-title">Add a product</h2>
        <div class="alert alert-warn">${bi('ممنوع إدراج الأصناف المحظورة بموجب القوانين الأردنية (أسلحة، مخدرات، كحول، تبغ، قمار، مقلّدات، أدوية بوصفة…). سيتم رفض المنتجات المخالفة تلقائياً. ', 'Items prohibited under Jordanian law are forbidden (weapons, narcotics, alcohol, tobacco, gambling, counterfeits, prescription medicines…). Violating listings are rejected automatically. ')}<a href="#/prohibited" style="font-weight:800">${bi('القائمة الكاملة', 'Full list')}</a></div>
        <input type="hidden" name="id">
        <div class="field"><label for="pr-title">Title *</label><input id="pr-title" name="title" type="text" required placeholder="e.g. Wireless Earbuds — Bluetooth 5.3"></div>
        <div class="form-row">
          <div class="field"><label for="pr-price">Price (JOD) *</label><input id="pr-price" name="price" type="number" step="0.01" min="0.01" required></div>
          <div class="field"><label for="pr-compare">Compare-at price (optional)</label><input id="pr-compare" name="compareAt" type="number" step="0.01" min="0" placeholder="Show a discount"></div>
        </div>
        <div class="form-row">
          <div class="field"><label for="pr-category">Category</label><select id="pr-category" name="category">${categories.map((c) => `<option value="${esc(c)}">${esc(catLabel(c))}</option>`).join('')}</select></div>
          <div class="field"><label for="pr-stock">Stock</label><input id="pr-stock" name="stock" type="number" min="0" value="10"></div>
        </div>
        <div class="field"><label for="pr-image">Image URL</label><input id="pr-image" name="imageUrl" type="url" placeholder="https://… (or leave blank for a placeholder)"></div>
        <div class="field"><label for="pr-badge">Badge (optional)</label><input id="pr-badge" name="badge" type="text" placeholder="e.g. Best Seller, -20%"></div>
        <div class="field"><label for="pr-desc">Description</label><textarea id="pr-desc" name="description" placeholder="Sizes, colours, warranty, delivery…"></textarea></div>
        <div class="field-error" id="product-error"></div>
        <div class="row-actions">
          <button class="btn btn-primary" type="submit">Save product</button>
          <button class="btn btn-outline" type="button" id="product-cancel" hidden>Cancel edit</button>
        </div>
      </form>
      <div id="vendor-products-list">
        ${data.products.map((p) => `
          <div class="list-card" style="display:flex;gap:12px;align-items:center">
            <img class="cart-thumb" src="${esc(p.imageUrl || p.images?.[0] || `https://picsum.photos/seed/jeepoo${p.id}/200/200`)}" alt="" onerror="this.onerror=null;this.src='https://picsum.photos/seed/jeepoo${p.id}/200/200'">
            <div style="flex:1;min-width:0"><strong>${esc(p.title)}</strong><div style="color:var(--muted);font-size:13.5px">${money(p.priceCents)} · stock ${p.stock} · ${esc(p.category || '—')}</div></div>
            <div class="row-actions">
              <a class="btn btn-outline btn-sm" href="#/product/${p.id}">View</a>
              <button class="btn btn-outline btn-sm" type="button" data-edit-product="${p.id}">Edit</button>
              <button class="btn btn-danger btn-sm" type="button" data-delete-product="${p.id}">Remove</button>
            </div>
          </div>`).join('') || '<div class="empty-state"><h2>No products yet</h2><p>Add your first product above — buyers will find it in search instantly.</p></div>'}
      </div>
    </section>

    <section class="dash-section" data-panel="orders">
      ${data.orders.map((o) => orderCard(o, { vendor: true })).join('') || '<div class="empty-state"><h2>No orders yet</h2><p>Share your store link. When a buyer checks out, their order appears here and you get an email.</p></div>'}
    </section>

    <section class="dash-section" data-panel="inquiries">
      ${data.inquiries.map(inquiryRow).join('') || '<div class="empty-state"><h2>No buyer messages yet</h2><p>WhatsApp chats started from your products will be saved here.</p></div>'}
    </section>

    <section class="dash-section" data-panel="settings">
      <form id="store-settings-form" class="form-card">
        <h2 style="margin-top:0;font-size:17px">Store settings</h2>
        <div class="field"><label for="ss-name">Store name</label><input id="ss-name" name="name" type="text" value="${esc(store.name)}" required></div>
        <div class="field"><label for="ss-slug">Store URL slug</label><input id="ss-slug" name="slug" type="text" value="${esc(store.slug)}"></div>
        <div class="field"><label for="ss-tagline">Tagline</label><input id="ss-tagline" name="tagline" type="text" value="${esc(store.tagline || '')}"></div>
        <div class="form-row">
          <div class="field"><label for="ss-whatsapp">WhatsApp number *</label><input id="ss-whatsapp" name="whatsapp" type="tel" value="${esc(store.whatsapp)}" required></div>
          <div class="field"><label for="ss-email">Store email</label><input id="ss-email" name="email" type="email" value="${esc(store.email || '')}"></div>
        </div>
        <div class="field"><label for="ss-desc">About your store</label><textarea id="ss-desc" name="description">${esc(store.description || '')}</textarea></div>
        <div class="form-row">
          <div class="field"><label for="ss-cover">Cover image URL</label><input id="ss-cover" name="coverUrl" type="url" value="${esc(store.coverUrl || '')}"></div>
          <div class="field"><label for="ss-accent">Brand colour</label><input id="ss-accent" name="accentColor" type="color" value="${esc(store.accentColor || '#ea580c')}"></div>
        </div>
        <div class="field-error" id="settings-error"></div>
        <button class="btn btn-primary" type="submit">Save settings</button>
      </form>
    </section>`;

  $$('.dash-tabs [data-tab]').forEach((btn) => btn.addEventListener('click', () => {
    $$('.dash-tabs [data-tab]').forEach((b) => b.classList.toggle('active', b === btn));
    $$('.dash-section').forEach((s) => s.classList.toggle('active', s.dataset.panel === btn.dataset.tab));
  }));

  const productForm = $('#product-form');
  productForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const values = formObj(e.target);
    const id = values.id;
    const payload = { ...values };
    delete payload.id;
    if (!payload.compareAt) delete payload.compareAt;
    try {
      if (id) { await patchJson(`/api/products/${id}`, payload); toast('Product updated'); }
      else { await postJson('/api/products', payload); toast('Product published'); }
      renderVendor();
    } catch (err) { $('#product-error').textContent = err.message; }
  });

  $('#store-settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/stores/mine', { method: 'PUT', body: JSON.stringify(formObj(e.target)) });
      toast('Store settings saved');
      renderVendor();
    } catch (err) { $('#settings-error').textContent = err.message; }
  });
}

function inquiryRow(i) {
  return `
  <div class="list-card">
    <div class="order-head"><strong>${esc(i.buyerName || 'Buyer')}</strong><span class="pill pill-${esc(i.status)}">${esc(i.status)}</span><span class="date">${fmtDate(i.createdAt)}</span></div>
    ${i.productTitle ? `<div style="font-size:14px"><strong>About:</strong> ${esc(i.productTitle)}</div>` : ''}
    <p style="margin:6px 0;font-size:14.5px">${esc(i.message || '')}</p>
    <div style="color:var(--muted);font-size:13.5px;margin-bottom:10px">${esc(i.buyerPhone || '')}${i.buyerEmail ? ` · ${esc(i.buyerEmail)}` : ''}</div>
    <div class="row-actions">
      ${i.whatsappReplyUrl ? `<a class="btn btn-wa btn-sm" href="${esc(i.whatsappReplyUrl)}" target="_blank" rel="noopener">${WA_ICON} Reply on WhatsApp</a>` : ''}
      <label class="sr-only" for="inq-status-${i.id}">Inquiry status</label>
      <select id="inq-status-${i.id}" data-inquiry-status="${i.id}" style="width:auto;min-height:38px;padding:7px">
        ${['new', 'read', 'replied', 'archived'].map((s) => `<option value="${s}" ${s === i.status ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
    </div>
  </div>`;
}

/* ------------------------------ Sell / Admin ---------------------------- */

function renderSell() {
  app.innerHTML = `
    <section class="hero">
      <h1>Your shop, on every phone in Jordan.</h1>
      <p>Open a free Jeepoo storefront in minutes. Buyers find you in the marketplace — and reach you where you already work: WhatsApp.</p>
      <div class="hero-actions">
        ${currentUser?.role === 'vendor'
          ? '<a class="btn btn-primary" href="#/vendor">Open vendor dashboard</a>'
          : '<a class="btn btn-primary" href="#/register?role=vendor">Create seller account</a>'}
        <a class="btn btn-wa" href="#/stores">${WA_ICON} See live stores</a>
      </div>
    </section>
    <div class="steps-grid">
      <div class="step-card"><div class="step-num">1</div><h3>Create your store</h3><p>Pick a name and your business WhatsApp number. Your storefront gets its own link you can share anywhere.</p></div>
      <div class="step-card"><div class="step-num">2</div><h3>List products</h3><p>Add photos, prices and stock from the vendor dashboard — no coding, works from your phone.</p></div>
      <div class="step-card"><div class="step-num">3</div><h3>Confirm on WhatsApp</h3><p>Every order and buyer question arrives by email and lands in your dashboard, ready to reply on WhatsApp in one tap.</p></div>
    </div>
    <div class="form-card" style="margin-top:16px">
      <h2 style="margin-top:0">What sellers ask us</h2>
      <p><strong>Does Jeepoo take payment?</strong><br><span style="color:var(--muted)">Not yet — buyers pay you directly (cash/card on delivery) as agreed on WhatsApp. There are no card surprises for anyone.</span></p>
      <p><strong>What does it cost?</strong><br><span style="color:var(--muted)">Opening a store and listing products is free in this version. Delivery is free per store over 50 JOD, otherwise 3 JOD.</span></p>
      <p style="margin-bottom:0"><strong>Do I need a website or app?</strong><br><span style="color:var(--muted)">No. Jeepoo is mobile-first and works in any phone browser — add it to your home screen like an app.</span></p>
    </div>`;
}

async function renderAdmin() {
  if (!currentUser || currentUser.role !== 'admin') {
    app.innerHTML = `<div class="empty-state" style="margin-top:16px"><h2>Admins only</h2><p>Log in with an admin account to see the overview.</p><a class="btn btn-primary" href="#/login?next=/admin">Admin login</a></div>`;
    return;
  }
  app.innerHTML = skeletonGrid(3);
  try {
    const res = await api('/api/admin/overview');
    const c = res.counts;
    app.innerHTML = `
      <h1 class="page-title">Jeepoo admin</h1>
      <p class="page-sub">Platform overview across all stores (tenants).</p>
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-num">${c.users}</div><div class="stat-label">Users</div></div>
        <div class="stat-card"><div class="stat-num">${c.stores}</div><div class="stat-label">Stores</div></div>
        <div class="stat-card"><div class="stat-num">${c.products}</div><div class="stat-label">Live products</div></div>
        <div class="stat-card"><div class="stat-num">${c.orders}</div><div class="stat-label">Orders</div></div>
        <div class="stat-card"><div class="stat-num">${c.inquiries}</div><div class="stat-label">WhatsApp inquiries</div></div>
        <div class="stat-card"><div class="stat-num">${c.emails}</div><div class="stat-label">Emails sent (${esc(emailProvider)})</div></div>
      </div>
      <div class="form-card"><h2 style="margin-top:0">Users</h2><div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Verified</th></tr></thead><tbody>
        ${res.users.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td>${u.emailVerified ? 'yes' : 'no'}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="form-card"><h2 style="margin-top:0">Stores</h2><div class="table-wrap"><table><thead><tr><th>Store</th><th>Slug</th><th>Products</th><th>WhatsApp</th></tr></thead><tbody>
        ${res.stores.map((s) => `<tr><td><a href="#/store/${esc(s.slug)}">${esc(s.name)}</a></td><td class="mono-small">${esc(s.slug)}</td><td>${s.productCount ?? 0}</td><td>${esc(s.whatsapp)}</td></tr>`).join('')}
      </tbody></table></div></div>
      <div class="form-card"><h2 style="margin-top:0">${bi('بلاغات الأصناف المحظورة والمخالفات', 'Prohibited & unsafe listing reports')}</h2>
        ${(res.reports || []).length ? res.reports.map((r) => `
          <div class="list-card">
            <div class="order-head"><strong>${esc(r.product_title || r.store_name || '—')}</strong><span class="pill">${esc(r.reason)}</span><span class="pill pill-${r.status === 'open' ? 'pending' : r.status === 'hidden' ? 'cancelled' : ''}">${esc(r.status)}</span><span class="date">${fmtDate(r.created_at)}</span></div>
            <div style="font-size:14px;color:var(--muted)">${esc(r.details || '')} ${r.reporter_contact ? `· ${esc(r.reporter_contact)}` : ''}</div>
            ${r.status === 'open' ? `<div class="row-actions" style="margin-top:10px"><button type="button" class="btn btn-danger btn-sm" data-report-hide="${r.id}">${bi('إخفاء المنتج', 'Hide product')}</button><button type="button" class="btn btn-outline btn-sm" data-report-dismiss="${r.id}">${bi('تجاهل البلاغ', 'Dismiss')}</button></div>` : ''}
          </div>`).join('') : `<p style="color:var(--muted)">${bi('لا بلاغات. سيظهر هنا كل ما يبلّغ عنه المستخدمون من منتجات مخالفة.', 'No reports. User reports about violating listings will appear here.')}</p>`}
      </div>
      <div class="form-card"><h2 style="margin-top:0">Recent orders</h2>${res.orders.map((o) => orderCard(o)).join('') || '<p style="color:var(--muted)">No orders yet.</p>'}</div>
      ${devMode ? `<p><a class="btn btn-outline" href="#/dev-emails">Open dev email outbox</a></p>` : ''}`;
  } catch (err) { app.innerHTML = errorPanel(err); }
}

async function renderDevEmails() {
  app.innerHTML = `<h1 class="page-title">Dev email outbox</h1><p class="page-sub">Local demo only — in production these go through ${esc(emailProvider)}. Verification and reset links below are clickable.</p><div id="dev-emails-holder">${skeletonGrid(2)}</div>`;
  const holder = $('#dev-emails-holder');
  try {
    const res = await api('/api/dev/emails');
    holder.innerHTML = res.emails.length ? res.emails.map((e) => `
      <div class="form-card">
        <div class="order-head"><strong>${esc(e.subject)}</strong><span class="pill">${esc(e.provider)} · ${esc(e.status)}</span><span class="date">${fmtDate(e.created_at)}</span></div>
        <div style="color:var(--muted);font-size:13.5px;margin-bottom:8px">To: ${esc(e.recipient)}</div>
        <div style="white-space:pre-wrap;font-size:14px">${escapeAndLink(e.body_text)}</div>
      </div>`).join('')
      : '<div class="empty-state"><h2>No emails yet</h2><p>Register an account or place an order and the outgoing email will appear here.</p></div>';
  } catch (err) {
    holder.innerHTML = `<div class="empty-state"><h2>Outbox unavailable</h2><p>${esc(err.message)} (This page exists only when NODE_ENV is not production.)</p></div>`;
  }
}

/* ------------------------------- Router --------------------------------- */

/* ------------------------------ Terms & Policy --------------------------- */

function renderTerms() {
  app.innerHTML = `
    <h1 class="page-title">${bi('شروط استخدام Jeepoo', 'Jeepoo Terms of Use')}</h1>
    <p class="page-sub">${bi('باستخدامك Jeepoo فأنت توافق على ما يلي:', 'By using Jeepoo you agree to the following:')}</p>
    ${disclaimerHtml()}
    <div class="form-card">
      <h2 style="margin-top:0;font-size:17px">${bi('1. اتفاقية المستخدم وإخلاء مسؤولية Jeepoo.com', '1. User agreement & Jeepoo.com liability disclaimer')}</h2>
      <p style="color:var(--muted)">${bi('باستخدامك Jeepoo.com أو تصفحها أو تسجيلك أو شرائك أو بيعك عبرها، فأنت تقرّ وتوافق — بصفتك عميلاً أو بائعاً/تاجراً — على ما يلي: (أ) جميع المعاملات، بما فيها الطلب والدفع والتوصيل والإرجاع والضمان وجودة المنتج، تتم حصرياً ومباشرة بين العميل والبائع؛ (ب) Jeepoo.com ليست بائعاً ولا مشترياً ولا ضامناً ولا وكيلاً لأي طرف، وليست طرفاً في أي معاملة، ولا تستلم ثمن أي منتج؛ (ج) دور Jeepoo.com الوحيد هو توفير وسيلة تقنية لتعريف المشترين بالبائعين وتمكينهم من إيجاد بعضهما والتواصل عبر واتساب؛ (د) أنت تتحمّل وحدك مسؤولية التحقق من الطرف الآخر ومنتجه ودفعاته وتوصيله، وتُبرئ Jeepoo.com ومديريها وموظفيها من أي مطالبة أو ضرر ينشأ عن معاملة بين عميل وبائع، وذلك بالقدر الذي يسمح به القانون المطبق. إذا لم توافق على ذلك، فلا تستخدم المنصة.', 'By using, browsing, registering, buying or selling on Jeepoo.com, you acknowledge and agree — as a customer or as a vendor/seller — that: (a) all transactions, including ordering, payment, delivery, returns, warranty and product quality, take place exclusively and directly between the customer and the vendor; (b) Jeepoo.com is not a seller, buyer, guarantor or agent of either party, is not a party to any transaction, and receives no payment for any product; (c) Jeepoo.com’s sole role is to provide the technology that introduces buyers to sellers and enables them to find each other and communicate on WhatsApp; (d) you alone are responsible for verifying the other party, their products, payments and delivery, and you release Jeepoo.com and its directors and staff from any claim or damage arising from a customer–vendor transaction, to the fullest extent permitted by applicable law. If you do not agree, do not use the platform.')}</p>
      <h2 style="font-size:17px">${bi('2. مسؤولية البائع', '2. Seller responsibility')}</h2>
      <p style="color:var(--muted)">${bi('كل بائع مسؤول وحده عن منتجاته وأوصافها وأسعارها والتزامه بجميع القوانين الأردنية النافذة، بما فيها قائمة الأصناف المحظورة أدناه. قد تزيل Jeepoo أي إدراج مخالف دون إشعار.', 'Each seller is solely responsible for their products, descriptions, prices and compliance with all applicable Jordanian laws, including the prohibited-items list below. Jeepoo may remove any violating listing without notice.')}</p>
      <p><a href="#/prohibited" style="color:var(--accent-dark);font-weight:800">${bi('← عرض قائمة الأصناف المحظورة', '← View the prohibited-items list')}</a></p>
      <h2 style="font-size:17px">${bi('3. التواصل والدفع والتوصيل', '3. Communication, payment & delivery')}</h2>
      <p style="color:var(--muted)">${bi('يتم تأكيد التوفر وموعد التوصيل وطريقة الدفع (مثلاً عند الاستلام) مباشرة بين البائع والعميل على واتساب. لا تقدّم Jeepoo ضمانات على توفر المنتجات أو مواعيد التوصيل أو سلامة المعاملات بين الطرفين.', 'Availability, delivery timing and payment method (for example cash/card on delivery) are confirmed directly between vendor and customer on WhatsApp. Jeepoo makes no guarantees about product availability, delivery times, or the safety of transactions between the parties.')}</p>
      <h2 style="font-size:17px">${bi('4. البلاغات والإزالة', '4. Reports & removal')}</h2>
      <p style="color:var(--muted)">${bi('يمكن لأي مستخدم الإبلاغ عن منتج مخالف من صفحته. تراجع Jeepoo البلاغات وقد تخفي المنتج أو تعلّق المتجر المخالف. إرسال بلاغات كيدية قد يؤدي إلى تقييد الحساب.', 'Any user may report a violating product from its page. Jeepoo reviews reports and may hide the listing or suspend the offending store. Abusive reporting may lead to account restrictions.')}</p>
    </div>`;
}

async function renderProhibited() {
  app.innerHTML = skeletonGrid(3);
  try {
    const policy = await api('/api/policy/prohibited');
    const ar = lang === 'ar';
    app.innerHTML = `
      <h1 class="page-title">${bi('الأصناف المحظورة على Jeepoo', 'Items prohibited on Jeepoo')}</h1>
      <p class="page-sub">${esc(ar ? policy.disclaimerAr : policy.disclaimerEn)}</p>
      <div class="alert alert-warn">${bi('يُمنع إدراج أي من الأصناف التالية. تُفحص المنتجات عند النشر والتعديل وتمنع المخالفة تلقائياً، كما يمكن للمستخدمين الإبلاغ عن أي منتج مخالف من صفحته.', 'Listing any of the following is forbidden. Products are checked on create and edit and violations are blocked automatically; users can also report any violating product from its page.')}</div>
      <div class="steps-grid" style="grid-template-columns:1fr">
        ${policy.categories.map((c, idx) => `
          <div class="step-card">
            <div class="step-num">${idx + 1}</div>
            <h3>${esc(ar ? c.titleAr : c.titleEn)}</h3>
            <p>${esc(ar ? c.descriptionAr : c.descriptionEn)}</p>
            <p style="font-size:12.5px;margin-top:8px"><strong>${bi('الأساس القانوني:', 'Legal basis:')}</strong> ${esc(ar ? c.basisAr : c.basisEn)}</p>
          </div>`).join('')}
      </div>
      <div class="form-card" style="margin-top:14px">
        <h2 style="margin-top:0;font-size:16px">${bi('رأيت منتجاً مخالفاً؟', 'Seen a violating listing?')}</h2>
        <p style="color:var(--muted);margin-bottom:0">${bi('افتح صفحة المنتج واستخدم نموذج «الإبلاغ عن منتج مخالف» أسفل وصف البائع. سيصل بلاغك إلى فريقنا فوراً ويمكننا إخفاء المنتج أثناء المراجعة.', 'Open the product page and use the “Report a prohibited item” form under the seller card. Your report reaches our team immediately and we can hide the listing while reviewing it.')}</p>
      </div>`;
  } catch (err) { app.innerHTML = errorPanel(err); }
}

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = hash.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  return { parts, params: new URLSearchParams(queryPart), path: pathPart };
}

function setActiveNav(route) {
  const name = route === 'stores' || route === 'store' ? 'stores'
    : route === 'cart' || route === 'checkout' ? 'cart'
    : route === 'orders' ? 'orders'
    : ['account', 'login', 'register', 'forgot', 'reset', 'verify', 'vendor', 'admin'].includes(route) ? 'account'
    : 'home';
  $$('.bottom-nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === name));
}

let currentRouteParts = [];

async function router() {
  const { parts, params } = parseRoute();
  currentRouteParts = parts;
  const [route, arg] = parts;
  setActiveNav(route || 'home');
  window.scrollTo({ top: 0 });
  try {
    if (!route) await renderHome(params);
    else if (route === 'stores') await renderStores(params);
    else if (route === 'store') await renderStore(decodeURIComponent(arg || ''));
    else if (route === 'product') await renderProduct(arg);
    else if (route === 'cart') renderCart();
    else if (route === 'checkout') renderCheckout();
    else if (route === 'orders') await renderOrders();
    else if (route === 'login') renderLogin(params);
    else if (route === 'register') renderRegister(params);
    else if (route === 'forgot') renderForgot();
    else if (route === 'reset') renderReset(params);
    else if (route === 'verify') await renderVerify(params);
    else if (route === 'account') await renderAccount();
    else if (route === 'vendor') await renderVendor();
    else if (route === 'sell') renderSell();
    else if (route === 'admin') await renderAdmin();
    else if (route === 'dev-emails') await renderDevEmails();
    else if (route === 'terms') renderTerms();
    else if (route === 'prohibited') await renderProhibited();
    else app.innerHTML = `<div class="empty-state"><h2>Page not found</h2><p>That page does not exist on Jeepoo.</p><a class="btn btn-primary" href="#/">Go home</a></div>`;
  } catch (err) {
    app.innerHTML = errorPanel(err);
  } finally {
    applyI18n();
  }
}

/* --------------------------- Global events ------------------------------ */

/* --------------------------- Voice assistant ------------------------------ */

let lastSpokenText = '';
let assistantListening = false;
let lastResultsProducts = [];
let lastResultsStores = [];
let liveCall = null;
let liveCurrentRole = null;
let liveLineEl = null;

function renderVoiceExamples() {
  const holder = $('#voice-examples');
  if (!holder) return;
  const examples = lang === 'ar'
    ? ['ابحث عن سماعات', 'اعرض المتاجر', 'افتح السلة', 'ما هي طلباتي؟', 'تحدث مع البائع', 'اقرأ النتائج']
    : ['Search for headphones', 'Show me the stores', 'Open my cart', 'Show my orders', 'Chat with the seller', 'Read the results'];
  holder.innerHTML = examples.map((x) => `<button type="button" class="chip" data-voice-example="${esc(x)}">${esc(x)}</button>`).join('');
}

function setVoiceStatus(text) {
  const el = $('#voice-status');
  if (el) el.textContent = text;
}

function closeVoicePanel() {
  if (liveCall) {
    const lc = liveCall;
    liveCall = null;
    lc.stop().catch(() => {});
    const area = $('#voice-live-area');
    if (area) area.hidden = true;
    const startBtn = $('#voice-live-start');
    if (startBtn) startBtn.hidden = false;
  }
  const panel = $('#voice-panel');
  if (panel) panel.hidden = true;
  window.JeepooVoice?.stopListening();
  window.JeepooVoice?.stopSpeaking();
  $('#voice-fab')?.classList.remove('listening');
  panel?.classList.remove('listening');
}

async function voiceRespond(text, { followUp = false } = {}) {
  lastSpokenText = text;
  const responseEl = $('#voice-response');
  if (responseEl) responseEl.textContent = text;
  setVoiceStatus(bi('أتحدث…', 'Speaking…'));
  const spoken = await window.JeepooVoice?.speak(text, { lang });
  setVoiceStatus(spoken
    ? bi('اضغط «تحدث الآن» أو قل طلبك التالي', 'Tap Talk or say your next request')
    : bi('النطق الصوتي غير متاح في هذا المتصفح — اقرأ الرد أعلاه', 'Voice playback is not available in this browser — read the reply above'));
  if (followUp && !$('#voice-panel')?.hidden) startAssistantListening();
  return spoken;
}

function startAssistantListening() {
  const panel = $('#voice-panel');
  const transcript = $('#voice-transcript');
  if (!window.JeepooVoice?.recognitionSupported) {
    setVoiceStatus(bi('التعرف الصوتي غير متاح في هذا المتصفح — جرّب Chrome أو Edge، ويمكنك الكتابة في البحث', 'Speech recognition is not available in this browser — try Chrome or Edge, or type your search'));
    return;
  }
  assistantListening = true;
  panel?.classList.add('listening');
  $('#voice-fab')?.classList.add('listening');
  if (transcript) {
    transcript.dataset.placeholder = bi('أستمع… قل طلبك الآن', 'Listening… say your request now');
    transcript.textContent = '';
  }
  setVoiceStatus(bi('أستمع إليك…', 'Listening to you…'));
  window.JeepooVoice.listen({
    lang,
    onInterim: (txt) => { if (transcript) transcript.textContent = txt; },
    onFinal: async (txt) => { if (transcript) transcript.textContent = txt; await handleVoiceCommand(txt); },
    onError: (code) => {
      if (code === 'not-allowed' || code === 'service-not-allowed') setVoiceStatus(bi('يرجى السماح بالميكروفون في المتصفح ثم اضغط «تحدث الآن» مجدداً', 'Please allow microphone access, then tap Talk again'));
      else if (code === 'no-speech') setVoiceStatus(bi('لم أسمع شيئاً — اضغط «تحدث الآن» وحاول مجدداً', 'I didn’t hear anything — tap Talk and try again'));
      else if (code && code !== 'aborted') setVoiceStatus(bi('حدثت مشكلة في الصوت — يمكنك الكتابة في البحث', 'There was a voice problem — you can type your search instead'));
    },
    onEnd: () => {
      assistantListening = false;
      panel?.classList.remove('listening');
      $('#voice-fab')?.classList.remove('listening');
    },
  });
}

function normalizeSpeech(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[ً-ٟـ]/g, '')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[؟?!.,،:؛"«»()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractSearchQuery(norm) {
  let q = norm;
  const prefixes = [
    'search for', 'looking for', 'show me', 'find me', 'i am looking for', 'i want', 'i need',
    'please search for', 'please find', 'please show me', 'find', 'search', 'buy', 'show', 'get me',
    'ابحث عن', 'أبحث عن', 'ابحث', 'أبحث', 'دور على', 'دور علي', 'بدي', 'أريد', 'عاوز', 'عايز',
    'عايز أشوف', 'أريد أن أجد', 'وريني', 'اعرض لي', 'اعرض', 'جيب لي', 'هات لي', 'لو سمحت',
  ].sort((a, b) => b.length - a.length);
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of prefixes) {
      if (q === p) { q = ''; changed = true; break; }
      if (q.startsWith(`${p} `)) { q = q.slice(p.length + 1).trim(); changed = true; break; }
    }
  }
  q = q.replace(/\s+(on jeepoo|in jeepoo|على جيبو|علي جيبو)$/i, '').trim();
  return q;
}

function productSpeech(p) {
  return lang === 'ar'
    ? `${p.title}. السعر ${money(p.priceCents)}${p.compareAtCents ? ` بدلاً من ${money(p.compareAtCents)}` : ''}. البائع: ${p.store?.name || ''}. ${p.stock > 0 ? `متوفر: ${p.stock} قطعة` : 'نفد من المخزون'}.`
    : `${p.title}. Price ${money(p.priceCents)}${p.compareAtCents ? `, was ${money(p.compareAtCents)}` : ''}. Seller: ${p.store?.name || ''}. ${p.stock > 0 ? `${p.stock} in stock` : 'Out of stock'}.`;
}

function summarizeProducts(list) {
  return list.slice(0, 3).map((p) => `${p.title} ${bi('بـ', 'for')} ${money(p.priceCents)} ${bi('من', 'from')} ${p.store?.name || ''}`).join(bi('؛ ', '; '));
}

async function handleVoiceCommand(raw) {
  const norm = normalizeSpeech(raw);
  if (!norm) return;
  const has = (...words) => words.some((w) => norm.includes(w));

  if (has('stop speaking', 'be quiet', 'quiet please', 'اسكت', 'اصمت', 'توقف عن الكلام')) {
    window.JeepooVoice?.stopSpeaking();
    await voiceRespond(bi('حسناً، توقفت.', 'Okay, I have stopped.'));
    return;
  }
  if (has('english', 'انجليزي', 'إنجليزي', 'بالانجليزيه', 'بالإنجليزية') && has('speak', 'احك', 'احكي', 'اتكلم', 'تحدث')) {
    setLang('en');
    await voiceRespond('Okay, I will speak English from now on. You can search products, open your cart, or chat with a seller.', { followUp: true });
    return;
  }
  if (has('arabic', 'عربي', 'العربيه', 'العربية') && has('speak', 'احك', 'احكي', 'اتكلم', 'تحدث')) {
    setLang('ar');
    await voiceRespond('حسناً، سأتحدث بالعربية من الآن. يمكنك البحث عن المنتجات أو فتح السلة أو التحدث مع البائع.', { followUp: true });
    return;
  }
  if (has('help', 'what can you do', 'مساعده', 'مساعدة', 'ماذا تستطيع', 'ماذا يمكنك', 'ساعدني')) {
    await voiceRespond(bi('أستطيع البحث صوتياً عن المنتجات والمتاجر، وفتح السلة والطلبات، وقراءة النتائج بصوت طبيعي، وفتح محادثة واتساب مع البائع. قل: ابحث عن سماعات، أو اعرض المتاجر، أو افتح الأول.', 'I can voice-search products and stores, open your cart and orders, read results aloud in a natural voice, and open a WhatsApp chat with the seller. Say: search for headphones, show me the stores, or open the first result.'), { followUp: true });
    return;
  }
  if (has('read the results', 'read results', 'repeat that', 'say that again', 'اقرا النتائج', 'اقرأ النتائج', 'اقرا لي النتائج', 'كرر ما قلت')) {
    if (lastResultsProducts.length) await voiceRespond(`${bi('النتائج: ', 'Results: ')}${summarizeProducts(lastResultsProducts)}`, { followUp: true });
    else if (lastResultsStores.length) await voiceRespond(`${bi('وجدت متاجر: ', 'Stores found: ')}${lastResultsStores.slice(0, 3).map((s) => s.name).join(bi('؛ ', '; '))}`, { followUp: true });
    else await voiceRespond(bi('لم أبحث عن شيء بعد. قل: ابحث عن سماعات.', 'I have not searched yet. Say: search for headphones.'), { followUp: true });
    return;
  }
  if (has('cart', 'basket', 'سلتي', 'سلة التسوق', 'سله')) {
    location.hash = '#/cart';
    await voiceRespond(lang === 'ar' ? `لديك ${itemWord(cartCount())} في السلة. يمكنك إتمام الطلب من هنا، أو قل: ابحث عن شيء آخر.` : `You have ${cartCount()} item(s) in your cart. You can check out from there, or say: search again.`, { followUp: true });
    return;
  }
  if (has('checkout', 'check out', 'اتمام الطلب', 'إتمام الطلب', 'انهاء الطلب', 'إنهاء الطلب')) {
    if (cart.length) { location.hash = '#/checkout'; await voiceRespond(bi('هذا نموذج إتمام الطلب. املأ بياناتك وسيرسل كل بائع طلبه على واتساب.', 'Here is checkout. Fill your details and each seller receives their order on WhatsApp.'), { followUp: true }); }
    else { location.hash = '#/cart'; await voiceRespond(bi('سلتك فارغة. ابحث عن منتج أولاً.', 'Your cart is empty. Search for a product first.'), { followUp: true }); }
    return;
  }
  if (has('my orders', 'track my order', 'order status', 'طلباتي', 'تتبع طلب', 'حالة الطلب', 'حاله الطلب')) {
    location.hash = '#/orders';
    await voiceRespond(bi('هذه صفحة طلباتك وحالة كل طلب.', 'Here are your orders and each order’s status.'), { followUp: true });
    return;
  }
  if (norm === 'home' || has('go home', 'الصفحة الرئيسية', 'الصفحه الرئيسيه', 'الرئيسية')) {
    location.hash = '#/';
    await voiceRespond(bi('عدت إلى الصفحة الرئيسية.', 'Back to the home page.'), { followUp: true });
    return;
  }
  if (has('whatsapp', 'واتساب', 'chat with', 'talk to the seller', 'message the seller', 'تحدث مع البائع', 'كلم البائع', 'راسل البائع', 'محادثة مع البائع', 'التحدث مع البائع')) {
    let product = null;
    if (currentRouteParts[0] === 'product') {
      try { product = (await api(`/api/products/${currentRouteParts[1]}`)).product; } catch { /* fall through */ }
    }
    if (!product && lastResultsProducts[0]) product = lastResultsProducts[0];
    if (product) {
      closeVoicePanel();
      openInquiry({ product });
      toast(bi(`جارٍ فتح محادثة واتساب مع ${product.store?.name || ''}`, `Opening WhatsApp chat with ${product.store?.name || 'the seller'}`));
      return;
    }
    await voiceRespond(bi('افتح منتجاً أولاً، أو قل: ابحث عن سماعات — ثم قل: تحدث مع البائع.', 'Open a product first, or say: search for headphones — then say: chat with the seller.'), { followUp: true });
    return;
  }
  if (currentRouteParts[0] === 'product' && has('read', 'listen', 'speak the product', 'اقرا', 'استمع', 'اسمع')) {
    try {
      const p = (await api(`/api/products/${currentRouteParts[1]}`)).product;
      await voiceRespond(`${productSpeech(p)} ${bi('قل: تحدث مع البائع، أو ابحث عن شيء آخر.', 'Say: chat with the seller, or search again.')}`, { followUp: true });
    } catch { await voiceRespond(bi('تعذر تحميل المنتج.', 'Could not load the product.'), { followUp: true }); }
    return;
  }
  if (has('open the first', 'first product', 'show the first', 'افتح الأول', 'افتح الاول', 'المنتج الأول', 'تفاصيل المنتج')) {
    const p = lastResultsProducts[0];
    if (p) {
      location.hash = `#/product/${p.id}`;
      await voiceRespond(`${productSpeech(p)} ${bi('قل: تحدث مع البائع على واتساب، أو ابحث عن شيء آخر.', 'Say: chat with the seller on WhatsApp, or search again.')}`, { followUp: true });
    } else {
      await voiceRespond(bi('لا توجد نتائج سابقة لأفتحها. قل: ابحث عن سماعات أولاً.', 'No previous results to open. Say: search for headphones first.'), { followUp: true });
    }
    return;
  }

  const storeIntent = has('stores', 'store', 'shops', 'shop', 'vendors', 'sellers', 'متاجر', 'محلات', 'بائعين', 'بائع', 'متجر');
  const query = extractSearchQuery(norm);
  if (storeIntent) {
    try {
      const data = await api(`/api/stores${query ? `?q=${encodeURIComponent(query)}` : ''}`);
      lastResultsStores = data.stores || [];
      lastResultsProducts = [];
      location.hash = query ? `#/stores?q=${encodeURIComponent(query)}` : '#/stores';
      if (!lastResultsStores.length) {
        await voiceRespond(bi(`لم أجد متاجر مطابقة${query ? ` لـ ${query}` : ''}. جرّب كلمة أخرى أو ابحث عن منتج.`, `No stores found${query ? ` for ${query}` : ''}. Try another word, or search a product.`), { followUp: true });
      } else {
        const names = lastResultsStores.slice(0, 3).map((s) => s.name).join(bi('؛ ', '; '));
        await voiceRespond(lang === 'ar'
          ? `وجدت ${arCount(lastResultsStores.length, 'متجراً واحداً', 'متجرين', 'متاجر', 'متجراً')}: ${names}. يمكنك زيارة أي متجر من الصفحة، أو قل: ابحث عن منتج.`
          : `Found ${lastResultsStores.length} store(s): ${names}. Open any store from this page, or say: search for a product.`, { followUp: true });
      }
    } catch {
      await voiceRespond(bi('تعذر تحميل المتاجر الآن.', 'Could not load stores right now.'), { followUp: true });
    }
    return;
  }

  if (!query) {
    await voiceRespond(bi('ماذا تبحث عنه؟ قل مثلاً: ابحث عن سماعات.', 'What are you looking for? Say: search for headphones.'), { followUp: true });
    return;
  }
  try {
    const data = await api(`/api/products?q=${encodeURIComponent(query)}&limit=10`);
    lastResultsProducts = data.products || [];
    lastResultsStores = [];
    location.hash = `#/?q=${encodeURIComponent(query)}`;
    if (!lastResultsProducts.length) {
      await voiceRespond(bi(`لم أجد منتجات مطابقة لـ "${query}". جرّب كلمة أخرى.`, `No products found for "${query}". Try another word.`), { followUp: true });
      return;
    }
    await voiceRespond(`${lang === 'ar' ? `وجدت ${productWord(data.total)} مطابقة لـ ${query}: ` : `Found ${data.total} product(s) for ${query}: `}${summarizeProducts(lastResultsProducts)}${bi('. قل: افتح الأول للتفاصيل، أو تحدث مع البائع على واتساب، أو ابحث عن شيء آخر.', '. Say: open the first for details, chat with the seller on WhatsApp, or search again.')}`, { followUp: true });
  } catch {
    await voiceRespond(bi('تعذر البحث الآن. حاول مجدداً.', 'Search failed right now. Please try again.'), { followUp: true });
  }
}

async function handleLiveTool(name, args = {}) {
  try {
    switch (name) {
      case 'search_products': {
        const q = String(args.query || '').trim();
        if (!q) return { error: 'Missing query. Ask the caller what they are looking for.' };
        if (args.scope === 'store') {
          const data = await api(`/api/stores?q=${encodeURIComponent(q)}`);
          lastResultsStores = data.stores || [];
          lastResultsProducts = [];
          location.hash = `#/stores?q=${encodeURIComponent(q)}`;
          return {
            found: lastResultsStores.length,
            stores: lastResultsStores.slice(0, 5).map((s) => ({ name: s.name, tagline: s.tagline || '' })),
            guidance: 'Store cards are on screen. Tell the caller briefly the names found and ask what they want.',
          };
        }
        const data = await api(`/api/products?q=${encodeURIComponent(q)}&limit=10`);
        lastResultsProducts = data.products || [];
        lastResultsStores = [];
        location.hash = `#/?q=${encodeURIComponent(q)}`;
        return {
          found: data.total,
          didYouMean: data.didYouMean || null,
          products: lastResultsProducts.slice(0, 5).map((p) => ({ title: p.title, price: money(p.priceCents), seller: p.store?.name || '' })),
          guidance: 'Products are on screen. Say briefly the top result and ask if they want details or to chat with the seller on WhatsApp.',
        };
      }
      case 'open_first_result': {
        const p = lastResultsProducts[0];
        if (!p) return { error: 'No previous search results to open. Search first.' };
        location.hash = `#/product/${p.id}`;
        return { opened: p.title, price: money(p.priceCents), seller: p.store?.name || '', guidance: 'Product page is on screen. Offer WhatsApp chat with the seller.' };
      }
      case 'open_cart':
        location.hash = '#/cart';
        return { itemsInCart: cartCount(), guidance: 'Cart is on screen.' };
      case 'show_orders':
        location.hash = '#/orders';
        return { shown: true, guidance: 'Orders page is on screen.' };
      case 'chat_with_seller': {
        let product = null;
        if (args.product_id) {
          try { product = (await api(`/api/products/${Number(args.product_id)}`)).product; } catch { product = null; }
        }
        if (!product && currentRouteParts[0] === 'product') {
          try { product = (await api(`/api/products/${currentRouteParts[1]}`)).product; } catch { product = null; }
        }
        if (!product) product = lastResultsProducts[0] || null;
        if (!product) return { error: 'No product is open and no search result exists. Ask the caller what they are looking for first.' };
        const seller = product.store?.name || 'the seller';
        setTimeout(() => { closeVoicePanel(); openInquiry({ product }); }, 300);
        return { openingWhatsAppChatWith: seller, product: product.title, guidance: 'The WhatsApp chat form is opening on screen for the caller to send.' };
      }
      case 'switch_language': {
        const l = args.language === 'en' ? 'en' : 'ar';
        setLang(l);
        return { language: l };
      }
      default:
        return { error: `Unknown tool ${name}` };
    }
  } catch (e) {
    return { error: String(e.message || e) };
  }
}

function appendLiveTranscript(role, chunk) {
  const el = $('#voice-live-transcript');
  if (!el || !chunk) return;
  if (liveCurrentRole !== role) {
    liveCurrentRole = role;
    liveLineEl = document.createElement('div');
    const strong = document.createElement('strong');
    strong.textContent = `${role === 'user' ? bi('أنت', 'You') : 'Jeepoo'}: `;
    liveLineEl.appendChild(strong);
    el.appendChild(liveLineEl);
    el.dataset.placeholder = '';
  }
  liveLineEl?.appendChild(document.createTextNode(chunk));
  el.scrollTop = el.scrollHeight;
}

function setLiveUi(on) {
  const area = $('#voice-live-area');
  const startBtn = $('#voice-live-start');
  if (area) area.hidden = !on;
  if (startBtn) startBtn.hidden = on;
  if (!on) { liveCurrentRole = null; liveLineEl = null; }
}

async function startLiveCall() {
  if (!window.JeepooLiveCall?.supported) {
    toast(bi('المكالمات الصوتية المباشرة غير مدعومة في هذا المتصفح — جرّب Chrome أو Edge', 'Live voice calls are not supported in this browser — try Chrome or Edge'));
    return;
  }
  window.JeepooVoice?.stopSpeaking();
  window.JeepooVoice?.stopListening();
  setLiveUi(true);
  const statusEl = $('#voice-live-status');
  const transcriptEl = $('#voice-live-transcript');
  if (transcriptEl) {
    transcriptEl.innerHTML = '';
    transcriptEl.dataset.placeholder = bi('تحدث الآن — المكالمة مباشرة دون أزرار…', 'Speak now — hands-free live call…');
  }
  liveCall = window.JeepooLiveCall.create({
    onText: (role, chunk) => appendLiveTranscript(role, chunk),
    onTurnComplete: () => { liveCurrentRole = null; liveLineEl = null; },
    onToolCall: (name, args) => handleLiveTool(name, args || {}),
    onStatus: (status, speaking) => {
      if (statusEl) {
        statusEl.textContent = status === 'connecting' ? t('va_live_connecting') : (speaking ? t('va_live_speaking') : t('va_live_listening'));
      }
    },
    onError: (code) => {
      setLiveUi(false);
      liveCall = null;
      const msg = code === 'not_configured' ? t('va_live_not_configured')
        : code === 'rate' ? bi('محاولات كثيرة — انتظر قليلاً ثم حاول مجدداً', 'Too many calls — wait a moment and try again')
        : code === 'mic' ? bi('يرجى السماح بالميكروفون من أيقونة القفل بجانب العنوان في المتصفح، ثم أعد المحاولة', 'Please allow the microphone via the lock icon next to the address bar, then try again')
        : code === 'ended' ? t('va_live_ended')
        : code === 'unsupported' ? bi('المكالمات المباشرة غير مدعومة في هذا المتصفح — استخدم Chrome أو Edge', 'Live calls are not supported in this browser — use Chrome or Edge')
        : bi('تعذّر الاتصال بالمكالمة الصوتية — حاول مجدداً', 'Could not connect the voice call — try again');
      if (statusEl) statusEl.textContent = msg;
      toast(msg);
    },
  });
  await liveCall.start(lang);
}

function initVoiceAssistant() {
  const fab = $('#voice-fab');
  const panel = $('#voice-panel');
  if (!fab || !panel) return;
  renderVoiceExamples();

  fab.addEventListener('click', async () => {
    if (!panel.hidden) { closeVoicePanel(); return; }
    panel.hidden = false;
    translateDom(panel);
    renderVoiceExamples();
    await voiceRespond(bi('مرحباً بك في Jeepoo! كيف أستطيع مساعدتك؟ قل: ابحث عن سماعات، أو اعرض المتاجر، أو افتح السلة.', 'Welcome to Jeepoo! How can I help? Say: search for headphones, show me the stores, or open my cart.'), { followUp: true });
  });
  $('#voice-close')?.addEventListener('click', closeVoicePanel);
  $('#voice-live-start')?.addEventListener('click', () => { void startLiveCall(); });
  $('#voice-live-end')?.addEventListener('click', async () => {
    const lc = liveCall;
    liveCall = null;
    setLiveUi(false);
    await lc?.stop().catch(() => {});
    const st = $('#voice-live-status');
    if (st) st.textContent = t('va_live_ended');
  });
  $('#voice-talk')?.addEventListener('click', () => {
    if (assistantListening) window.JeepooVoice?.stopListening();
    else startAssistantListening();
  });
  $('#voice-stop')?.addEventListener('click', () => {
    window.JeepooVoice?.stopSpeaking();
    window.JeepooVoice?.stopListening();
    setVoiceStatus(bi('تم إيقاف الصوت. اضغط «تحدث الآن» للمتابعة.', 'Voice stopped. Tap Talk to continue.'));
  });
  $('#voice-repeat')?.addEventListener('click', async () => {
    if (lastSpokenText) await voiceRespond(lastSpokenText);
    else setVoiceStatus(bi('لا يوجد شيء لأعيده بعد.', 'Nothing to repeat yet.'));
  });
  $('#voice-examples')?.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-voice-example]');
    if (chip) await handleVoiceCommand(chip.dataset.voiceExample);
  });

  // Hands-free voice search buttons in both search bars
  $$('[data-voice-search]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.voiceSearch);
      if (!input) return;
      if (!window.JeepooVoice?.recognitionSupported) {
        toast(bi('البحث الصوتي غير متاح في هذا المتصفح — جرّب Chrome أو Edge', 'Voice search is not available in this browser — try Chrome or Edge'));
        return;
      }
      if (btn.classList.contains('listening')) { window.JeepooVoice.stopListening(); return; }
      btn.classList.add('listening');
      btn.textContent = '●';
      const form = input.form;
      window.JeepooVoice.listen({
        lang,
        onInterim: (txt) => { input.value = txt; },
        onFinal: (txt) => {
          input.value = txt;
          form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        },
        onError: (code) => {
          if (code === 'not-allowed' || code === 'service-not-allowed') toast(bi('يرجى السماح بالميكروفون لاستخدام البحث الصوتي', 'Please allow microphone access for voice search'));
          else if (code && code !== 'aborted' && code !== 'no-speech') toast(bi('تعذر البحث الصوتي — اكتب بحثك يدوياً', 'Voice search failed — type your search instead'));
        },
        onEnd: () => { btn.classList.remove('listening'); btn.textContent = '🎤'; },
      });
    });
  });
}

document.addEventListener('click', async (e) => {
  const dyBtn = e.target.closest('[data-did-you-mean]');
  if (dyBtn) {
    const corrected = dyBtn.dataset.didYouMean;
    const h = $('#header-search-input');
    const m = $('#mobile-search-input');
    if (h) h.value = corrected;
    if (m) m.value = corrected;
    applyLiveSearch(corrected);
    return;
  }
  const addBtn = e.target.closest('[data-add]');
  if (addBtn) {
    const product = productCache.get(Number(addBtn.dataset.add));
    if (product) addToCart(product, 1);
    return;
  }
  const wishBtn = e.target.closest('[data-wish]');
  if (wishBtn) {
    const id = Number(wishBtn.dataset.wish);
    if (wishlist.has(id)) { wishlist.delete(id); wishBtn.classList.remove('active'); wishBtn.textContent = '♡'; }
    else { wishlist.add(id); wishBtn.classList.add('active'); wishBtn.textContent = '♥'; toast('Saved to favourites'); }
    saveJson('jeepoo_wishlist_v1', [...wishlist]);
    return;
  }
  const waProduct = e.target.closest('[data-wa-product]');
  if (waProduct) {
    let product = productCache.get(Number(waProduct.dataset.waProduct));
    if (!product) { try { product = (await api(`/api/products/${waProduct.dataset.waProduct}`)).product; } catch { toast('Could not load that product'); return; } }
    openInquiry({ product });
    return;
  }
  const waStore = e.target.closest('[data-wa-store]');
  if (waStore) {
    let store = storeCache.get(waStore.dataset.waStore);
    if (!store) { try { store = (await api(`/api/stores/${encodeURIComponent(waStore.dataset.waStore)}`)).store; } catch { toast('Could not load that store'); return; } }
    openInquiry({ store });
    return;
  }
  const dec = e.target.closest('[data-cart-dec]');
  const inc = e.target.closest('[data-cart-inc]');
  const rem = e.target.closest('[data-cart-remove]');
  if (dec || inc || rem) {
    const id = Number((dec || inc || rem).dataset.cartDec || (dec || inc || rem).dataset.cartInc || (dec || inc || rem).dataset.cartRemove);
    const line = cart.find((i) => i.id === id);
    if (!line) return;
    if (rem) cart = cart.filter((i) => i.id !== id);
    else if (inc) line.qty = Math.min(99, line.qty + 1);
    else line.qty -= 1;
    if (line.qty <= 0) cart = cart.filter((i) => i.id !== id);
    persistCart();
    const { parts } = parseRoute();
    if (parts[0] === 'cart') renderCart();
    if (parts[0] === 'checkout') renderCheckout();
    return;
  }
  const reportHide = e.target.closest('[data-report-hide]');
  const reportDismiss = e.target.closest('[data-report-dismiss]');
  if (reportHide || reportDismiss) {
    const id = (reportHide || reportDismiss).dataset.reportHide || (reportHide || reportDismiss).dataset.reportDismiss;
    try {
      await postJson(`/api/admin/reports/${id}/action`, { action: reportHide ? 'hide' : 'dismiss' });
      toast(reportHide ? bi('تم إخفاء المنتج', 'Product hidden') : bi('تم تجاهل البلاغ', 'Report dismissed'));
      renderAdmin();
    } catch (err) { toast(err.message); }
    return;
  }
  const editBtn = e.target.closest('[data-edit-product]');
  if (editBtn) {
    const p = vendorData?.products?.find((x) => x.id === Number(editBtn.dataset.editProduct));
    if (!p) return;
    const form = $('#product-form');
    form.id.value = p.id;
    form.title.value = p.title;
    form.price.value = (p.priceCents / 100).toFixed(2);
    form.compareAt.value = p.compareAtCents ? (p.compareAtCents / 100).toFixed(2) : '';
    form.category.value = p.category || '';
    form.stock.value = p.stock;
    form.imageUrl.value = p.imageUrl || '';
    form.badge.value = p.badge || '';
    form.description.value = p.description || '';
    $('#product-form-title').textContent = 'Edit product';
    $('#product-cancel').hidden = false;
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (e.target.closest('#product-cancel')) {
    $('#product-form').reset();
    $('#product-form').id.value = '';
    $('#product-form-title').textContent = 'Add a product';
    e.target.closest('#product-cancel').hidden = true;
    return;
  }
  const delBtn = e.target.closest('[data-delete-product]');
  if (delBtn) {
    if (!confirm('Remove this product from your store?')) return;
    try {
      await api(`/api/products/${delBtn.dataset.deleteProduct}`, { method: 'DELETE' });
      toast('Product removed');
      renderVendor();
    } catch (err) { toast(err.message); }
  }
});

document.addEventListener('change', async (e) => {
  const statusEl = e.target.closest('[data-order-status]');
  if (statusEl) {
    try {
      await patchJson(`/api/vendor/orders/${statusEl.dataset.orderStatus}/status`, { status: statusEl.value });
      toast(`Order marked ${statusEl.value}`);
      renderVendor();
    } catch (err) { toast(err.message); }
    return;
  }
  const inqEl = e.target.closest('[data-inquiry-status]');
  if (inqEl) {
    try {
      await patchJson(`/api/vendor/inquiries/${inqEl.dataset.inquiryStatus}`, { status: inqEl.value });
      toast(`Message marked ${inqEl.value}`);
    } catch (err) { toast(err.message); }
  }
});

for (const formId of ['header-search', 'mobile-search']) {
  document.getElementById(formId)?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = new FormData(e.target).get('q') ?? e.target.querySelector('input').value;
    const value = String(q || '').trim();
    applyLiveSearch(value);
  });
}

/* ------------------------------ Text chat -------------------------------- */
/* Text-only shopping helper. The decisions (what the shopper meant) live in
   chat-intents.js, which has tests. This part only shows messages, runs the
   product or store search the shopper asks for, and links to the right page.
   Nothing is stored; the chat starts fresh on each visit. */

const chatIntents = window.JeepooChatIntents;
const CHAT_LINKS = { stores: '#/stores', sell: '#/sell', orders: '#/orders', cart: '#/cart', prohibited: '#/prohibited' };
const CHAT_LINK_LABEL = {
  stores: ['تصفح المتاجر', 'Browse stores'],
  sell: ['بع على Jeepoo', 'Sell on Jeepoo'],
  orders: ['طلباتي', 'My orders'],
  cart: ['سلتي', 'My cart'],
  prohibited: ['الأصناف المحظورة', 'Prohibited items'],
};
let chatBusy = false;

function chatAppend(role, html) {
  const log = $('#chat-log');
  if (!log) return;
  const row = document.createElement('div');
  row.className = `chat-msg chat-msg-${role}`;
  row.innerHTML = html;
  log.appendChild(row);
  log.scrollTop = log.scrollHeight;
}

function chatRenderChips() {
  const holder = $('#chat-chips');
  if (!holder) return;
  const labels = chatIntents.CHIPS[lang === 'en' ? 'en' : 'ar'];
  holder.innerHTML = labels.map((label) => `<button type="button" class="chip" data-chat-chip="${esc(label)}">${esc(label)}</button>`).join('');
}

function chatBotSay(key, links = []) {
  const linkHtml = links.map((k) => {
    const label = CHAT_LINK_LABEL[k];
    return `<a class="btn btn-outline btn-sm" href="${CHAT_LINKS[k]}">${esc(bi(label[0], label[1]))}</a>`;
  }).join(' ');
  chatAppend('bot', `<p>${esc(chatIntents.copy(key, lang))}</p>${linkHtml ? `<p class="chat-links">${linkHtml}</p>` : ''}`);
}

async function chatSearch(query) {
  const data = await api(`/api/products?${new URLSearchParams({ q: query, limit: '5' })}`);
  if (data.products?.length) {
    const items = data.products.slice(0, 5).map((p) => `<li><a href="#/product/${esc(p.id)}">${esc(p.title)}</a> <span class="chat-price">${money(p.priceCents)}</span></li>`).join('');
    chatAppend('bot', `<p>${esc(bi(`وجدت ${data.total ?? data.products.length} منتجاً:`, `Found ${data.total ?? data.products.length} product(s):`))}</p><ul class="chat-results">${items}</ul>`);
    return;
  }
  const stores = await api(`/api/stores?${new URLSearchParams({ q: query })}`);
  if (stores.stores?.length) {
    const items = stores.stores.slice(0, 3).map((s) => `<li><a href="#/store/${esc(s.slug)}">${esc(s.name)}</a></li>`).join('');
    chatAppend('bot', `<p>${esc(bi('لم أجد منتجات بهذا الاسم، لكن هذه متاجر قد تهمك:', 'No products by that name, but these stores may help:'))}</p><ul class="chat-results">${items}</ul>`);
    return;
  }
  chatBotSay('noResults', ['stores']);
}

async function chatSend(raw) {
  const text = String(raw || '').trim().slice(0, 200);
  if (!text || chatBusy || !chatIntents) return;
  chatAppend('user', `<p>${esc(text)}</p>`);
  const plan = chatIntents.planReply(text);
  if (plan.kind === 'empty') return;
  if (plan.kind === 'search') {
    chatBusy = true;
    try { await chatSearch(plan.query); }
    catch { chatBotSay('unknown', ['stores']); }
    finally { chatBusy = false; }
    return;
  }
  const linkFor = { stores: ['stores'], sell: ['sell'], orders: ['orders'], cart: ['cart'], prohibited: ['prohibited'] };
  chatBotSay(plan.kind, linkFor[plan.kind] || []);
}

function initChat() {
  if (!chatIntents || document.getElementById('chat-fab')) return;

  const fab = document.createElement('button');
  fab.type = 'button';
  fab.id = 'chat-fab';
  fab.className = 'chat-fab';
  fab.setAttribute('aria-controls', 'chat-panel');
  fab.setAttribute('aria-expanded', 'false');

  const panel = document.createElement('section');
  panel.id = 'chat-panel';
  panel.className = 'chat-panel';
  panel.hidden = true;
  panel.innerHTML = `
    <header class="chat-head">
      <strong class="chat-title"></strong>
      <button type="button" class="chat-close" aria-label="Close">×</button>
    </header>
    <div class="chat-log" id="chat-log" aria-live="polite"></div>
    <div class="chips chat-chips" id="chat-chips"></div>
    <form class="chat-form" id="chat-form" autocomplete="off">
      <input id="chat-input" name="msg" type="text" maxlength="200" required>
      <button type="submit" class="btn btn-primary chat-send"></button>
    </form>`;
  document.body.append(fab, panel);

  let greeted = false;
  const labelsFor = () => {
    const isEn = lang === 'en';
    fab.innerHTML = `<span aria-hidden="true">💬</span> ${isEn ? 'Ask Jeepoo' : 'اسأل Jeepoo'}`;
    fab.setAttribute('aria-label', isEn ? 'Open the Jeepoo chat' : 'افتح محادثة Jeepoo');
    $('.chat-title', panel).textContent = isEn ? 'Jeepoo assistant' : 'مساعد Jeepoo';
    $('.chat-close', panel).setAttribute('aria-label', isEn ? 'Close' : 'إغلاق');
    $('#chat-input', panel).placeholder = isEn ? 'Type what you are looking for…' : 'اكتب ما تبحث عنه…';
    $('#chat-input', panel).setAttribute('aria-label', isEn ? 'Your message' : 'رسالتك');
    $('.chat-send', panel).textContent = isEn ? 'Send' : 'إرسال';
    chatRenderChips();
  };

  const setOpen = (open) => {
    panel.hidden = !open;
    fab.hidden = open;
    fab.setAttribute('aria-expanded', String(open));
    if (open) {
      labelsFor();
      if (!greeted) { greeted = true; chatBotSay('greet'); }
      $('#chat-input', panel).focus();
    } else {
      fab.focus();
    }
  };

  fab.addEventListener('click', () => setOpen(true));
  $('.chat-close', panel).addEventListener('click', () => setOpen(false));
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  $('#chat-form', panel).addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#chat-input', panel);
    const value = input.value;
    input.value = '';
    chatSend(value);
  });
  $('#chat-chips', panel).addEventListener('click', (e) => {
    const chip = e.target.closest('[data-chat-chip]');
    if (chip) chatSend(chip.dataset.chatChip);
  });
  labelsFor();
}

/* -------------------------------- Boot ---------------------------------- */

(async function boot() {
  applyStaticI18n();
  document.getElementById('lang-toggle')?.addEventListener('click', () => setLang(lang === 'ar' ? 'en' : 'ar'));
  initVoiceAssistant();
  initChat();
  // Live search: results update as the user types (debounced, focus preserved —
  // the header inputs live outside #app and are never re-rendered).
  for (const id of ['header-search-input', 'mobile-search-input']) {
    const input = document.getElementById(id);
    input?.addEventListener('input', () => {
      clearTimeout(window.__jeepooLiveSearchTimer);
      window.__jeepooLiveSearchTimer = setTimeout(() => applyLiveSearch(input.value.trim()), 250);
    });
  }
  updateCartBadges();
  try {
    const health = await api('/api/health');
    devMode = Boolean(health.devMode);
    emailProvider = health.emailProvider || 'outbox';
  } catch { /* offline — page still renders from API calls */ }
  try {
    const me = await api('/api/me');
    currentUser = me.user;
  } catch { currentUser = null; }
  updateAccountLink();
  await router();
})();

window.addEventListener('hashchange', router);
