# Jeepoo on Cloudflare (fully serverless, $0 to run)

This is the Cloudflare Workers version of Jeepoo — the same marketplace
(Arabic-first, WhatsApp-first, multi-vendor, voice assistant), with **no
server to maintain**:

- **Website files** → Cloudflare Workers Static Assets (served from the CDN, free/unlimited)
- **API + business logic** → a Cloudflare Worker (`src/app.js`, the same routes as the Node version)
- **Database** → a SQLite-backed Durable Object (`JeepooDb` in `src/index.js`) — one managed
  database owned by Cloudflare; the existing synchronous SQL logic runs unchanged inside it
- **Email** → Resend when `RESEND_API_KEY` is set as a Worker secret; otherwise messages are
  recorded in the `emails` table as queued (still visible in the local dev view)

Free-plan limits (Cloudflare docs, checked Dec 2026): 100,000 Worker requests/day,
database 5M row-reads + 100k row-writes/day and 5 GB storage, static-asset requests free.
Exceeding a free daily limit pauses queries until the UTC reset — there is no bill on the Free plan.

## Test it locally (no Cloudflare account needed)

```bash
npm install        # installs wrangler (once)
npm run dev        # http://localhost:8787  (local Durable Object + SQLite)
npm test           # in a second terminal: 46 end-to-end checks against localhost:8787
```

Local demo accounts are seeded automatically on first request (same as the Node version):
`buyer@jeepoo.local / Buyer12345!`, `tech@jeepoo.local / Vendor12345!`, `admin@jeepoo.local / Admin12345!`

## Go live — the only manual step is one browser login

You need a free Cloudflare account (no credit card). Then:

```bash
npx wrangler login   # opens your browser — click "Allow" once. Never share passwords/keys in chat.
npm run deploy       # deploys Worker + assets + database object; prints your site URL
```

That URL (`https://jeepoo.<your-subdomain>.workers.dev`) is your live shop.
Everything after that is dashboard buttons if you ever need them:
Workers & Pages → `jeepoo` (logs, restarts, custom domain under Settings → Domains).

### Optional but recommended: real email delivery

1. Create a free account at resend.com (3,000 emails/month free).
2. Verify your sending domain (or use their onboarding sender for testing).
3. Set the secret (type it when prompted — it stays on your machine, never in chat):

```bash
npx wrangler secret put RESEND_API_KEY
```

Without this step the site works fully for shopping/orders/WhatsApp; only inbox emails
(verification, password reset, order notifications) stay queued in the database.

### Optional: your own domain (e.g. jeepoo.jo)

Add the domain to Cloudflare (free DNS), then in the dashboard:
Workers & Pages → `jeepoo` → Settings → Domains & Routes → Add custom domain.
Email links automatically use the request host, so no code change is needed.

## Layout

```
wrangler.jsonc        Worker + assets + Durable Object (SQLite) configuration
src/index.js          Routing: /api/* -> Durable Object, everything else -> static assets
src/app.js            All API routes (same logic as the Node server version)
src/db.js             Synchronous SQLite adapter over Durable Object storage + schema
src/auth.js           Password hashing (PBKDF2, tuned for Workers Free CPU limits) + sessions
src/email.js          Resend delivery / queued recording + email templates
src/policy.js         Prohibited-items policy (Jordan)
src/seed.js           Demo data (first run)
src/utils.js          Phone normalisation (WhatsApp), slugs, money, cookies
public/               The same Arabic-first SPA as the Node version
scripts/smoke-test.js End-to-end checks (npm test, expects the dev server on :8787)
```

## Notes

- The database lives in **one** Durable Object (`jeepoo-main`). That is plenty for a
  small/medium marketplace and keeps every order/inquiry in one place. If traffic ever
  outgrows it, the migration path is D1 (same SQLite dialect, async access layer).
- Password hashing iterations are modest (20k PBKDF2) to respect the Free plan's
  10 ms CPU-per-request limit; raise `PBKDF2_ITERATIONS` in `src/auth.js` on Workers Paid.
- `npm run dev` uses development variables (dev-email view enabled); `npm run deploy`
  uses the production variables in `wrangler.jsonc`.
