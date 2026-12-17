# Jeepoo

A mobile-first, multi-vendor marketplace (Amazon-style) where **WhatsApp is the main channel between buyers and selling vendors**.

- **Multi-tenant stores** — every seller gets their own storefront (`/#/store/<slug>`), products, orders and inbox. The marketplace home aggregates all stores.
- **WhatsApp-first commerce** — every product and store has a chat action. The buyer fills a short form, the inquiry is **saved to the database even if they never hit send**, then WhatsApp opens (`wa.me`) with the message pre-filled. Checkout creates one order per seller and hands the buyer a ready-to-send WhatsApp order message per store. Vendors reply to buyers from their dashboard with one tap.
- **Login + database + email** — email/password accounts (buyer / seller / admin) with hashed passwords (`scrypt`), httpOnly session cookies, email verification, password reset, and order/inquiry notification emails.
- **Mobile-first, desktop-ready** — 2-column product grid and a bottom tab bar on phones; full header nav and 3–4 column grids on desktop. Light and dark mode via `prefers-color-scheme`. Installable (web manifest + icon).

## Marketplace rules, languages & voice

### Transaction disclaimer (first thing on the landing page)

A prominent banner at the top of the home page states that **all transactions take place exclusively between the vendor and the customer**, that Jeepoo is **not a party to any transaction and sells nothing itself**, and that its role is only to enable buyers and sellers to find each other and communicate on WhatsApp. The same responsibility note appears on product pages, at checkout, and in the footer, with full text on the **Terms** page (`/#/terms`).

### Arabic / English (Arabic default)

The whole UI defaults to **Arabic (RTL)** and switches to English (LTR) with the header toggle — the choice is remembered. Menus, product cards, cart, checkout, auth, vendor dashboard, admin, orders, emails links and WhatsApp order messages all follow the selected language. Product search understands common Arabic↔English synonyms (e.g. «سماعات» finds “Wireless Headphones”), because catalogs may be written in either language.

### Prohibited items (Jordanian law)

Sellers must agree to the prohibited-items policy when creating a store, and listings are checked **server-side on create and edit** (Arabic + English terms) for 10 categories based on the Jordan Customs prohibited goods framework and related Jordanian laws: weapons/ammunition/explosives, narcotics, alcohol, tobacco & nicotine/vaping, gambling, adult sexual content/products, counterfeits & forged documents, prescription/controlled medicines, endangered wildlife, and hacking/spyware/personal-data sale. Violating listings are rejected with the category named (both languages). Anyone can **report** a listing from its product page; reports land in the admin overview where an admin can hide the product. Full bilingual list: `/#/prohibited`. (Policy summary, not legal advice — sellers are responsible for legal compliance.)

### Hands-free voice (free, in-browser)

Uses the browser Web Speech API — no cost, no key. Best in Chrome/Edge; microphone permission is required for recognition.

- **Voice assistant** (floating «تحدث / Talk» button): tap, then speak naturally — e.g. «ابحث عن سماعات», “search for headphones”, «اعرض المتاجر», “open my cart”, «ما هي طلباتي؟”, “chat with the seller”, “open the first result”, «اقرأ النتائج». It searches, navigates, then **answers out loud in a natural system voice** (prefers Google/Microsoft neural-style Arabic/English voices) and keeps listening for your next command (“open the first…”, “chat with the seller…”) until you say «اسكت» / “stop” or close the panel.
- **Voice search buttons** in both search bars: speak a product/store query hands-free.
- **Read aloud**: every product page has a “Listen” button that speaks the title, price, seller, stock and delivery terms.
- **Dictation**: in the WhatsApp enquiry modal, tap the mic and dictate your message instead of typing.
- Privacy note: Chrome sends recognition audio to Google’s servers; the panel says so.

## Run it (local demo)

Requirements: **Node.js ≥ 22** (uses built-in `node:sqlite`, `fetch`, and `crypto` — zero npm dependencies to install).

```bash
cd jeepoo
npm start
# open http://localhost:3000
```

First boot creates the SQLite database (`data/jeepoo.db`) and seeds demo data:

| Account | Password | Role |
| --- | --- | --- |
| `buyer@jeepoo.local` | `Buyer12345!` | Buyer |
| `tech@jeepoo.local` | `Vendor12345!` | Seller — TechHub Jordan |
| `fashion@jeepoo.local` | `Vendor12345!` | Seller — Amman Fashion |
| `home@jeepoo.local` | `Vendor12345!` | Seller — Home & Beauty JO |
| `admin@jeepoo.local` | `Admin12345!` | Admin |

Demo WhatsApp numbers (`+96279…`) are fictional — replace them with real business numbers in the vendor dashboard settings.

### Email in demo mode

With no `RESEND_API_KEY` set, emails go to a local **outbox** (`data/outbox/*.eml`, also listed in the DB): open **#/dev-emails** in the app to click verification/reset links. This page is disabled when `NODE_ENV=production`.

### Smoke test

```bash
npm start       # terminal 1
npm test        # terminal 2 — 46 end-to-end checks (auth, orders, WhatsApp leads, vendor flows, prohibited-item blocking EN+AR, reports, Arabic order messages)
```

## Go-live with free tiers (from the `free-for-dev` list)

The app is intentionally built so the paid-free pieces are swappable by environment variables (see `.env.example`):

| Piece | Demo default | Free production option |
| --- | --- | --- |
| Database | SQLite file (`data/jeepoo.db`) | **Neon** managed Postgres (0.5 GB/project free) or **Supabase** — migrate `src/db.js` (schema is in that one file) and set `JEEPOO_DB` accordingly |
| Email | Local outbox files | **Resend** — 3,000 emails/month free: set `RESEND_API_KEY` + `EMAIL_FROM`. No code change (the email layer already calls Resend when the key is present) |
| Hosting | `node server.js` locally | Any host that runs Node long-lived (free Paas/VM tiers change often — check the provider first), or expose a local server with **Cloudflare Tunnel** (in the free-for-dev list) for a quick public demo |
| WhatsApp | `wa.me` deep links | Works as-is with normal WhatsApp numbers. Later, add the WhatsApp Business Cloud API for in-app messaging/notifications |
| Images | External image URLs per product | Keep URLs (Cloudflare R2/Supabase Storage free tiers work too) |

Set `APP_URL` to your public URL so email links point to the right host, and run with `NODE_ENV=production` (enables `Secure` cookies, disables the dev outbox page).

## How ordering works

1. Buyer chats on WhatsApp (inquiry saved) or adds items from several stores to one cart.
2. Checkout prices everything **server-side** and splits the cart into **one order per seller** (`JP-…` codes), decrementing stock and emailing buyer + each seller.
3. Buyer taps “Send order on WhatsApp” per seller — the message contains items, totals, name, phone and address.
4. Seller confirms in the vendor dashboard (status pipeline: pending → confirmed → preparing → shipped → delivered), then messages the buyer on WhatsApp from the same screen. Payment is agreed with the seller (e.g. cash on delivery) — no card is charged by Jeepoo in this version.
5. Delivery is free per store over 50.00 JOD, otherwise 3.00 JOD (server-enforced, see `delivery` in `server.js`).

## Project layout

```
jeepoo/
  server.js            HTTP server + REST API (marketplace, orders, vendor, admin)
  src/db.js            SQLite schema (users, stores/tenants, products, orders, inquiries, emails…)
  src/auth.js          Password hashing, sessions, email tokens
  src/email.js         Outbox / Resend provider + email templates
  src/seed.js          Demo stores, products and accounts (first boot only)
  src/policy.js        Prohibited-items categories (Jordan) + listing blocker
  src/utils.js         Phone normalisation, wa.me links, money, slugs
  public/              Mobile-first SPA (index.html, styles.css, app.js, voice.js, manifest) — Arabic default/RTL, English toggle
  scripts/smoke-test.js  End-to-end checks (npm test)
  data/                Database + outbox (git-ignored)
```

## Notes & honest limits

- This is an MVP/demo: carts live in the browser until checkout, product images are URLs, and there is no online payment gateway yet.
- Multi-tenancy is enforced in the API (sellers only touch their own store's products/orders/inquiries; admins see everything).
- To use it for real orders you need: real seller WhatsApp numbers, a public `APP_URL`, a persistent database location, and a Resend (or SMTP) key for email.
- Voice recognition quality depends on the device/browser (Chrome/Edge recommended) and microphone permission; the talked-back voice is the device's best available Arabic/English system voice.
