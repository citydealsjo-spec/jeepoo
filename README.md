# Jeepoo — source backup


Live site: https://jeepoo.jeepoo-cloudflare.workers.dev

This private repo mirrors the two local working folders:

- `cloudflare/` — **the live version** (Cloudflare Workers + Durable Object SQLite).
  Deploy from there with `npx wrangler deploy`. See `cloudflare/README.md`.
- `node/` — the original Node.js version (same features, local SQLite file).
  Run with `npm start`. See `node/README.md`.

Local databases, `node_modules`, `.wrangler` state, outbox files and secrets
(`.env`, `.dev.vars`) are git-ignored and never committed.
