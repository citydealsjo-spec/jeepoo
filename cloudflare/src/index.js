import { handleRequest } from './app.js';
import { ensureSchema, setAdapter, SqliteAdapter } from './db.js';
import { setEnv } from './email.js';
import { setRuntimeEnv } from './utils.js';
import { seedIfEmpty } from './seed.js';
import { setVoiceEnv } from './voice-server.js';

/**
 * Single Durable Object owns the SQLite database (synchronous storage API),
 * so the existing synchronous route logic in app.js runs unchanged inside it.
 * The Worker itself only routes: /api/* -> Durable Object, everything else
 * -> static assets (the SPA in public/).
 */
export class JeepooDb {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
    this.sql = ctx.storage.sql;
    this.ready = false;
  }

  ensureReady() {
    if (this.ready) return;
    this.ready = true;
    setAdapter(new SqliteAdapter(this.sql));
    setEnv(this.env); setVoiceEnv(this.env);
    setRuntimeEnv(this.env);
    ensureSchema();
    seedIfEmpty();
  }

  async fetch(request) {
    this.ensureReady();
    // Input gates may interleave requests after awaits (e.g. Resend fetch);
    // re-assert this object's adapter/env before handling each request.
    setAdapter(new SqliteAdapter(this.sql));
    setEnv(this.env); setVoiceEnv(this.env);
    setRuntimeEnv(this.env);
    return handleRequest(request);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const stub = env.DB.get(env.DB.idFromName('jeepoo-main'));
      return stub.fetch(request);
    }
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found', { status: 404 });
  },
};
