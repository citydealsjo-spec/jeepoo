import { get, run } from './db.js';
import { hashPassword } from './auth.js';
import { slugify } from './utils.js';

const img = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=80`;

export const DEMO_ACCOUNTS = [
  { email: 'admin@jeepoo.local', password: 'Admin12345!', role: 'admin', note: 'Admin' },
  { email: 'buyer@jeepoo.local', password: 'Buyer12345!', role: 'buyer', note: 'Buyer' },
  { email: 'tech@jeepoo.local', password: 'Vendor12345!', role: 'vendor', note: 'Vendor — TechHub Jordan' },
  { email: 'fashion@jeepoo.local', password: 'Vendor12345!', role: 'vendor', note: 'Vendor — Amman Fashion' },
  { email: 'home@jeepoo.local', password: 'Vendor12345!', role: 'vendor', note: 'Vendor — Home & Beauty JO' },
];

function createUser(name, email, password, role, phone, whatsapp) {
  const { salt, hash } = hashPassword(password);
  const info = run(
    `INSERT INTO users (name, email, password_hash, password_salt, role, phone, whatsapp, email_verified_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    name, email, hash, salt, role, phone, whatsapp,
  );
  return Number(info.lastInsertRowid);
}

function createStore(ownerId, s) {
  const info = run(
    `INSERT INTO stores (owner_id, slug, name, tagline, description, whatsapp, phone, email, logo_url, cover_url, accent_color)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ownerId, s.slug, s.name, s.tagline, s.description, s.whatsapp, s.phone, s.email, '', s.cover, s.accent,
  );
  return Number(info.lastInsertRowid);
}

function createProduct(storeId, p) {
  const info = run(
    `INSERT INTO products (store_id, title, description, price_cents, compare_at_cents, category, stock, image_url, rating, rating_count, badge)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    storeId, p.title, p.description, p.price, p.compare || null, p.category, p.stock, p.image, p.rating, p.ratingCount, p.badge || '',
  );
  const pid = Number(info.lastInsertRowid);
  run(`INSERT INTO product_images (product_id, url, sort_order) VALUES (?, ?, 0)`, pid, p.image);
  return pid;
}

export function seedIfEmpty() {
  if (get(`SELECT COUNT(*) AS n FROM users`)?.n > 0) return false;

  for (const [name, icon] of [
    ['Electronics', '💻'],
    ['Fashion', '👕'],
    ['Home & Kitchen', '🏠'],
    ['Beauty', '✨'],
    ['Accessories', '🎒'],
  ]) {
    run(`INSERT INTO categories (name, slug, icon) VALUES (?, ?, ?)`, name, slugify(name), icon);
  }

  createUser('Jeepoo Admin', 'admin@jeepoo.local', 'Admin12345!', 'admin', '+962790000000', '962790000000');
  const buyerId = createUser('Demo Buyer', 'buyer@jeepoo.local', 'Buyer12345!', 'buyer', '+962797654321', '962797654321');
  const techOwner = createUser('TechHub Owner', 'tech@jeepoo.local', 'Vendor12345!', 'vendor', '+962790000001', '962790000001');
  const fashionOwner = createUser('Amman Fashion Owner', 'fashion@jeepoo.local', 'Vendor12345!', 'vendor', '+962790000002', '962790000002');
  const homeOwner = createUser('Home Beauty Owner', 'home@jeepoo.local', 'Vendor12345!', 'vendor', '+962790000003', '962790000003');

  const tech = createStore(techOwner, {
    slug: 'tech-hub-jordan', name: 'TechHub Jordan',
    tagline: 'Phones, audio & smart gear — warranty-backed, same-day Amman delivery',
    description: 'Local electronics store on Jeepoo. Chat with us on WhatsApp for stock, warranty and delivery questions — replies usually within minutes during working hours.',
    whatsapp: '+962790000001', phone: '+962790000001', email: 'tech@jeepoo.local',
    cover: img('photo-1531297484001-80022131f5a1'), accent: '#0f766e',
  });
  const fashion = createStore(fashionOwner, {
    slug: 'amman-fashion', name: 'Amman Fashion',
    tagline: 'Sneakers, jackets & everyday style from local boutiques',
    description: 'Independent fashion sellers, one storefront. Ask about sizes and colours on WhatsApp before you order — we confirm availability first.',
    whatsapp: '+962790000002', phone: '+962790000002', email: 'fashion@jeepoo.local',
    cover: img('photo-1441986300917-64674bd600d8'), accent: '#b45309',
  });
  const home = createStore(homeOwner, {
    slug: 'home-beauty-jo', name: 'Home & Beauty JO',
    tagline: 'Kitchen finds, home comfort and honest skincare',
    description: 'Small-batch home and beauty goods. Message us on WhatsApp for instructions, ingredients and bulk pricing.',
    whatsapp: '+962790000003', phone: '+962790000003', email: 'home@jeepoo.local',
    cover: img('photo-1556911220-bff31c812dba'), accent: '#be185d',
  });

  const headphones = createProduct(tech, {
    title: 'Wireless Noise-Cancelling Headphones', description: '40-hour battery, active noise cancellation, USB-C fast charge and a fold-flat design. 1-year local warranty included.',
    price: 8999, compare: 12999, category: 'Electronics', stock: 34, rating: 4.8, ratingCount: 1240, badge: 'Best Seller',
    image: img('photo-1505740420928-5e560c06d30e'),
  });
  createProduct(tech, {
    title: 'Smart Watch Series 9 — GPS, Heart & Sleep Tracking', description: '1.9-inch AMOLED display, 10-day battery, fitness and sleep tracking, 5ATM water resistance.',
    price: 14900, compare: 19900, category: 'Electronics', stock: 21, rating: 4.7, ratingCount: 864, badge: '-25%',
    image: img('photo-1546868871-7041f2a55e12'),
  });
  createProduct(tech, {
    title: '5G Smartphone — 256GB, 120Hz Display', description: 'Flagship-class 5G phone with a 120Hz AMOLED screen, 108MP camera system and all-day battery. Official dealer stock.',
    price: 54900, compare: 64900, category: 'Electronics', stock: 12, rating: 4.6, ratingCount: 412, badge: '',
    image: img('photo-1511707171634-5f897ff02aa9'),
  });
  createProduct(tech, {
    title: 'Mirrorless Camera — 24MP, 4K Video Kit', description: 'Creator kit with 24MP sensor, in-body stabilisation, 4K60 video and an 18-55mm kit lens. Ask us about bundles on WhatsApp.',
    price: 72900, compare: 84900, category: 'Electronics', stock: 6, rating: 4.9, ratingCount: 238, badge: 'Pro Pick',
    image: img('photo-1526170375885-4d8ecf77b99f'),
  });

  createProduct(fashion, {
    title: 'Street Runner Sneakers — Lightweight Knit', description: 'Breathable knit runners with cushioned soles for long city days. Sizes 40-45 — confirm your size on WhatsApp.',
    price: 5999, compare: 8500, category: 'Fashion', stock: 48, rating: 4.7, ratingCount: 932, badge: 'Best Seller',
    image: img('photo-1542291026-7eec264c27ff'),
  });
  createProduct(fashion, {
    title: 'Classic Leather Jacket', description: 'Genuine leather, quilted lining, tailored fit. Sizes S-XXL. Send us your measurements on WhatsApp for the best fit.',
    price: 11900, compare: 15900, category: 'Fashion', stock: 9, rating: 4.8, ratingCount: 317, badge: '',
    image: img('photo-1551028719-00167b16eac5'),
  });
  createProduct(fashion, {
    title: 'Polarised Sunglasses — UV400', description: 'UV400 polarised lenses in a durable acetate frame. Includes hard case and microfibre cloth.',
    price: 3999, compare: 5999, category: 'Accessories', stock: 63, rating: 4.5, ratingCount: 508, badge: '-33%',
    image: img('photo-1572635196237-14b3f281503f'),
  });
  createProduct(fashion, {
    title: 'Everyday Canvas Backpack — 20L', description: 'Padded 15-inch laptop sleeve, water-repellent canvas, anti-theft back pocket. Fits a full day on the move.',
    price: 4500, compare: 6500, category: 'Accessories', stock: 27, rating: 4.6, ratingCount: 689, badge: '',
    image: img('photo-1553062407-98eeb64c6a62'),
  });

  createProduct(home, {
    title: 'Espresso Coffee Maker — 15-Bar Pump', description: '15-bar Italian pump espresso maker with milk frother, compact footprint and easy-clean drip tray.',
    price: 12900, compare: 16900, category: 'Home & Kitchen', stock: 15, rating: 4.7, ratingCount: 441, badge: 'Home Favourite',
    image: img('photo-1509042239860-f550ce710b93'),
  });
  createProduct(home, {
    title: 'Warm Minimal Table Lamp', description: 'Soft-touch dimmable lamp with warm 2700K light — bedside, desk or reading corner. USB-C powered.',
    price: 3499, compare: 4999, category: 'Home & Kitchen', stock: 40, rating: 4.6, ratingCount: 355, badge: '',
    image: img('photo-1507473885765-e6ed057f782c'),
  });
  createProduct(home, {
    title: 'Vitamin C Brightening Serum — 30ml', description: '15% vitamin C serum for a brighter, more even tone. Fragrance-free, suitable for daily use. Ingredients list on WhatsApp.',
    price: 2499, compare: 3400, category: 'Beauty', stock: 88, rating: 4.8, ratingCount: 1105, badge: 'Best Seller',
    image: img('photo-1556228720-195a672e8a03'),
  });
  createProduct(home, {
    title: 'Minimalist Analog Watch', description: 'Japanese quartz movement, scratch-resistant glass and a genuine leather strap. Gift box included.',
    price: 7999, compare: 10999, category: 'Accessories', stock: 19, rating: 4.7, ratingCount: 276, badge: '',
    image: img('photo-1523275335684-37898b6baf30'),
  });

  run(`INSERT INTO reviews (product_id, user_id, author_name, rating, comment) VALUES (?, ?, 'Layla A.', 5, 'Exactly as described, seller replied on WhatsApp within minutes.')`, headphones, buyerId);
  run(`INSERT INTO reviews (product_id, user_id, author_name, rating, comment) VALUES (?, ?, 'Omar K.', 4, 'Great sound. Delivery took a day longer than hoped but worth it.')`, headphones, buyerId);

  run(
    `INSERT INTO inquiries (store_id, product_id, user_id, buyer_name, buyer_phone, buyer_email, message) VALUES (?, ?, ?, 'Demo Buyer', '+962797654321', 'buyer@jeepoo.local', 'Hi, is the wireless headphones available in black? I need it by Thursday.')`,
    tech, headphones, buyerId,
  );

  console.log('[seed] Demo data created (users, 3 stores, 12 products).');
  return true;
}
