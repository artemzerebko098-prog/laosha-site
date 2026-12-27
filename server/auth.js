import crypto from 'node:crypto';

const COOKIE_NAME = 'laosha_admin_session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days
const USERNAME_RE = /^[a-zA-Z0-9._-]{2,40}$/;

function getSecret(db) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'session_secret'").get();
  return row ? row.value : 'fallback-dev-secret';
}

export function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

export function validateUsername(raw) {
  const u = normalizeUsername(raw);
  if (!USERNAME_RE.test(u)) {
    throw new Error('Логин должен быть длиной 2–40 символов (латинские буквы, цифры, точка, дефис или _).');
  }
  return u;
}

export function isAdminConfigured(db) {
  const row = db.prepare('SELECT id FROM admin_auth WHERE id = 1').get();
  return Boolean(row);
}

export function getAdminUsername(db) {
  const row = db.prepare('SELECT username FROM admin_auth WHERE id = 1').get();
  return row?.username || 'admin';
}

export function setAdminCredentials(db, username, password) {
  const user = validateUsername(username);
  const pwd = String(password || '');
  if (pwd.length < 8) {
    throw new Error('Пароль должен быть не короче 8 символов.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pwd, salt, 64).toString('hex');
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO admin_auth (id, username, password_hash, salt, created_at, updated_at)
    VALUES (1, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      username = excluded.username,
      password_hash = excluded.password_hash,
      salt = excluded.salt,
      updated_at = excluded.updated_at
  `).run(user, derived, salt, now, now);
  return user;
}

export function setAdminPassword(db, password, username = 'admin') {
  return setAdminCredentials(db, username, password);
}

export function verifyAdminCredentials(db, username, password) {
  const row = db.prepare('SELECT username, password_hash, salt FROM admin_auth WHERE id = 1').get();
  if (!row) return false;
  const expectedUser = normalizeUsername(row.username || 'admin');
  const providedUser = normalizeUsername(username);
  if (!providedUser) return false;
  const uA = Buffer.from(providedUser, 'utf8');
  const uB = Buffer.from(expectedUser, 'utf8');
  const userMatch = uA.length === uB.length && crypto.timingSafeEqual(uA, uB);

  const derived = crypto.scryptSync(String(password || ''), row.salt, 64);
  const stored = Buffer.from(row.password_hash, 'hex');
  const passMatch = derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
  return userMatch && passMatch;
}

export function verifyAdminPassword(db, password) {
  const row = db.prepare('SELECT username FROM admin_auth WHERE id = 1').get();
  if (!row) return false;
  return verifyAdminCredentials(db, row.username || 'admin', password);
}

export function updateAdminCredentials(db, { currentPassword, newUsername, newPassword }) {
  const row = db.prepare('SELECT username, password_hash, salt FROM admin_auth WHERE id = 1').get();
  if (!row) throw new Error('Администратор не настроен.');
  const derived = crypto.scryptSync(String(currentPassword || ''), row.salt, 64);
  const stored = Buffer.from(row.password_hash, 'hex');
  if (derived.length !== stored.length || !crypto.timingSafeEqual(derived, stored)) {
    throw new Error('Текущий пароль указан неверно.');
  }
  const nextUser = newUsername ? validateUsername(newUsername) : normalizeUsername(row.username || 'admin');
  if (newPassword) {
    if (String(newPassword).length < 8) {
      throw new Error('Новый пароль должен быть не короче 8 символов.');
    }
    return setAdminCredentials(db, nextUser, newPassword);
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE admin_auth SET username = ?, updated_at = ? WHERE id = 1').run(nextUser, now);
  return nextUser;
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
