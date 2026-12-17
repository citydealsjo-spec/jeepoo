import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto';

// Workers Free allows 10ms CPU per invocation, so password stretching is
// deliberately modest here (salted PBKDF2). Raise this freely on Workers Paid.
const PBKDF2_ITERATIONS = 20000;
import { all, get, run } from './db.js';
import { parseCookies, randomToken, sha256, sessionCookie, clearSessionCookie } from './utils.js';

export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 64, 'sha256').toString('hex');
  return { salt, hash };
}

export function verifyPassword(password, salt, expectedHash) {
  const actual = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 64, 'sha256');
  const expected = Buffer.from(expectedHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone || '',
    whatsapp: user.whatsapp || '',
    emailVerified: Boolean(user.email_verified_at),
    createdAt: user.created_at,
  };
}

export function createSession(userId) {
  const token = randomToken(32);
  const expires = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();
  // Clean expired sessions opportunistically
  run(`DELETE FROM sessions WHERE expires_at < datetime('now')`);
  run(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)`, sha256(token), userId, expires);
  return { token, cookie: sessionCookie(token) };
}

export function destroySession(req) {
  const token = parseCookies(req).jeepoo_session;
  if (token) run(`DELETE FROM sessions WHERE token_hash = ?`, sha256(token));
  return clearSessionCookie();
}

export function currentUser(req) {
  const token = parseCookies(req).jeepoo_session;
  if (!token) return null;
  const row = get(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > datetime('now')`,
    sha256(token),
  );
  return row || null;
}

export function createEmailToken(userId, type) {
  const token = randomToken(32);
  const ttlMs = type === 'reset' ? 1000 * 60 * 60 : 1000 * 60 * 60 * 48; // reset 1h, verify 48h
  const expires = new Date(Date.now() + ttlMs).toISOString();
  run(`UPDATE email_tokens SET used_at = datetime('now') WHERE user_id = ? AND type = ? AND used_at IS NULL`, userId, type);
  run(`INSERT INTO email_tokens (user_id, token_hash, type, expires_at) VALUES (?, ?, ?, ?)`, userId, sha256(token), type, expires);
  return token;
}

/** Returns the token row (with user_id) if valid & unused, else null. */
export function findEmailToken(token, type) {
  if (!token) return null;
  return get(
    `SELECT * FROM email_tokens WHERE token_hash = ? AND type = ? AND used_at IS NULL AND expires_at > datetime('now')`,
    sha256(token),
    type,
  ) || null;
}

export function consumeEmailToken(id) {
  run(`UPDATE email_tokens SET used_at = datetime('now') WHERE id = ?`, id);
}
