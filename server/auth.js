import crypto from 'node:crypto';

const COOKIE_NAME = 'laosha_admin_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

function getSecret(db) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'session_secret'").get();
  return row ? row.value : 'fallback-dev-secret';
}

export function isAdminConfigured(db) {
  const row = db.prepare('SELECT id FROM admin_auth WHERE id = 1').get();
  return Boolean(row);
}

export function setAdminPassword(db, password) {
  const pwd = String(password || '');
  if (pwd.length < 8) {
    throw new Error('Пароль должен быть не короче 8 символов');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pwd, salt, 64).toString('hex');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO admin_auth (id, password_hash, salt, created_at, updated_at)
    VALUES (1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET password_hash = excluded.password_hash, salt = excluded.salt, updated_at = excluded.updated_at
  `).run(derived, salt, now, now);
}

export function verifyAdminPassword(db, password) {
  const row = db.prepare('SELECT password_hash, salt FROM admin_auth WHERE id = 1').get();
  if (!row) return false;
  const derived = crypto.scryptSync(String(password || ''), row.salt, 64);
  const stored = Buffer.from(row.password_hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function createSessionCookie(db, isSecure = false) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SEC;
  const payload = `admin.${exp}`;
  const sig = crypto.createHmac('sha256', getSecret(db)).update(payload).digest('hex');
  const token = `${payload}.${sig}`;
  const parts = [
    `${COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
  ];
  if (isSecure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

export function isAuthenticatedRequest(db, req) {
  if (!isAdminConfigured(db)) return false;
  const cookies = parseCookies(req.headers.cookie || '');
  const token = cookies[COOKIE_NAME];
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [role, expStr, sig] = parts;
  if (role !== 'admin') return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = crypto.createHmac('sha256', getSecret(db)).update(`${role}.${expStr}`).digest('hex');
  const a = Buffer.from(sig, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}
