import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { dictionary as SEED_DICTIONARY } from '../data/seed-dictionary.js';
import { DEFAULT_SETTINGS, DEFAULT_DAILY_HANZI, STARTER_ARTICLES } from '../data/seed-content.js';
import { plainPinyin, syllablesOf, toneOfSyllable, numberedToMarked } from '../shared/pinyin.js';
import { RU_ALIASES, buildRecognizeIndex, detectInputKind, queryHasTone, recognizeText, toneSignature } from '../shared/recognize.js';

export function createDb(dbPath) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA synchronous = NORMAL;');
  db.exec('PRAGMA busy_timeout = 3000;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS words (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      hanzi TEXT NOT NULL,
      pinyin TEXT NOT NULL,
      plain_pinyin TEXT NOT NULL,
      ru TEXT NOT NULL,
      hsk INTEGER NOT NULL DEFAULT 1,
      pos TEXT NOT NULL DEFAULT 'слово',
      examples_json TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      verified INTEGER NOT NULL DEFAULT 1,
      published INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_words_hsk ON words(hsk, published);
    CREATE INDEX IF NOT EXISTS idx_words_hanzi ON words(hanzi);
    CREATE INDEX IF NOT EXISTS idx_words_plain ON words(plain_pinyin);

    CREATE TABLE IF NOT EXISTS articles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      excerpt TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      tag TEXT NOT NULL DEFAULT 'Журнал',
      read_minutes INTEGER NOT NULL DEFAULT 3,
      verified INTEGER NOT NULL DEFAULT 1,
      published INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS empty_searches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      query TEXT NOT NULL UNIQUE,
      count INTEGER NOT NULL DEFAULT 1,
      hidden INTEGER NOT NULL DEFAULT 0,
      last_searched_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS daily_hanzi (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      hanzi TEXT NOT NULL,
      pinyin TEXT NOT NULL,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_index INTEGER NOT NULL DEFAULT 0,
      explanation TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pageviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_pageviews_path ON pageviews(path);

    CREATE TABLE IF NOT EXISTS app_clicks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL,
      source_path TEXT NOT NULL DEFAULT '/',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_auth (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      username TEXT NOT NULL DEFAULT 'admin',
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Backwards-compatible migrations
  try {
    const cols = db.prepare('PRAGMA table_info(admin_auth)').all().map((c) => c.name);
    if (!cols.includes('username')) {
      db.exec("ALTER TABLE admin_auth ADD COLUMN username TEXT NOT NULL DEFAULT 'admin'");
    }
  } catch { /* ignore */ }
  try {
    const wordCols = db.prepare('PRAGMA table_info(words)').all().map((c) => c.name);
    if (!wordCols.includes('publish_at')) db.exec('ALTER TABLE words ADD COLUMN publish_at TEXT');
    const artCols = db.prepare('PRAGMA table_info(articles)').all().map((c) => c.name);
    if (!artCols.includes('publish_at')) db.exec('ALTER TABLE articles ADD COLUMN publish_at TEXT');
  } catch { /* ignore */ }

  seedIfEmpty(db);

  // Auto-fix stale broken .amvera.dev default if still set
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'app_web_url'").get();
    if (row && row.value === 'https://laosha-artemzerebko098.msk1.amvera.dev/') {
      db.prepare("UPDATE settings SET value = ? WHERE key = 'app_web_url'").run(DEFAULT_SETTINGS.app_web_url);
    }
  } catch { /* ignore */ }
  return db;
}

function nowIso() {
  return new Date().toISOString();
}

const LIVE_SQL = `(published = 1 AND (publish_at IS NULL OR publish_at = '' OR publish_at <= ?))`;

export function normalizePublishAt(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  const iso = raw.length === 16 ? `${raw}:00.000Z` : raw;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

const STAMP_RECHECK_MS = 1000;
const dbCaches = new WeakMap();

function emptyDbCache() {
  return {
    stamp: '',
    bucket: -1,
    checkedAt: 0,
    words: null,
    articles: null,
    stats: null,
    bySlug: null,
    articlesBySlug: null,
    settings: null,
    daily: null,
  };
}

function getDbCache(db) {
  let cache = dbCaches.get(db);
  if (!cache) {
    cache = emptyDbCache();
    dbCaches.set(db, cache);
  }
  return cache;
}

function scheduleBucket() {
  return Math.floor(Date.now() / 30000);
}

function canReuseStamp(cache) {
  return Boolean(
    cache.stamp &&
    cache.words &&
    cache.bucket === scheduleBucket() &&
    Date.now() - cache.checkedAt < STAMP_RECHECK_MS,
  );
}

export function invalidatePublicCache(db) {
  const cache = getDbCache(db);
  cache.stamp = '';
  cache.bucket = -1;
  cache.checkedAt = 0;
  cache.words = null;
  cache.articles = null;
  cache.stats = null;
  cache.bySlug = null;
  cache.articlesBySlug = null;
}

function readStamp(db) {
  const words = db.prepare('SELECT COUNT(*) AS c, MAX(updated_at) AS u FROM words').get();
  const articles = db.prepare('SELECT COUNT(*) AS c, MAX(updated_at) AS u FROM articles').get();
  return `${words.c}:${words.u || ''}:${articles.c}:${articles.u || ''}:${scheduleBucket()}`;
}

function loadPublicCache(db) {
  const cache = getDbCache(db);
  if (canReuseStamp(cache)) return cache;
  const stamp = readStamp(db);
  if (cache.stamp === stamp && cache.words) {
    cache.checkedAt = Date.now();
    cache.bucket = scheduleBucket();
    return cache;
  }
  const now = nowIso();
  const words = db.prepare(`SELECT * FROM words WHERE ${LIVE_SQL} ORDER BY hsk ASC, id ASC`).all(now).map(hydrateWord);
  const articles = db.prepare(`SELECT * FROM articles WHERE ${LIVE_SQL} ORDER BY updated_at DESC, id DESC`).all(now);
  cache.stamp = stamp;
  cache.bucket = scheduleBucket();
  cache.checkedAt = Date.now();
  cache.words = words;
  cache.articles = articles;
  cache.stats = null;
  cache.bySlug = new Map(words.map((word) => [word.slug, word]));
  cache.articlesBySlug = new Map(articles.map((article) => [article.slug, article]));
  return cache;
}

function seedIfEmpty(db) {
  const now = nowIso();

  // Ensure all seed words exist (INSERT OR IGNORE never overwrites existing words or admin edits)
  {
    const insertWord = db.prepare(`
      INSERT OR IGNORE INTO words
      (slug, hanzi, pinyin, plain_pinyin, ru, hsk, pos, examples_json, notes, verified, published, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', 1, 1, ?)
    `);
    const existingHanzi = new Set(db.prepare('SELECT hanzi FROM words').all().map((r) => r.hanzi));
    db.exec('BEGIN');
    try {
      for (const w of SEED_DICTIONARY) {
        if (existingHanzi.has(w.hanzi)) continue;
        insertWord.run(
          w.id,
          w.hanzi,
          w.pinyin,
          w.plain || plainPinyin(w.pinyin),
          w.ru,
          Number(w.hsk) || 1,
          w.pos || 'слово',
          JSON.stringify(w.examples || []),
          now,
        );
        existingHanzi.add(w.hanzi);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }

  const artCount = db.prepare('SELECT COUNT(*) AS c FROM articles').get().c;
  if (artCount === 0) {
    const insertArt = db.prepare(`
      INSERT OR IGNORE INTO articles
      (slug, title, excerpt, body, tag, read_minutes, verified, published, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of STARTER_ARTICLES) {
      insertArt.run(a.slug, a.title, a.excerpt, a.body, a.tag, a.read_minutes, a.verified, a.published, now);
    }
  }

  const daily = db.prepare('SELECT id FROM daily_hanzi WHERE id = 1').get();
  if (!daily) {
    db.prepare(`
      INSERT INTO daily_hanzi (id, hanzi, pinyin, question, options_json, correct_index, explanation, updated_at)
      VALUES (1, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      DEFAULT_DAILY_HANZI.hanzi,
      DEFAULT_DAILY_HANZI.pinyin,
      DEFAULT_DAILY_HANZI.question,
      JSON.stringify(DEFAULT_DAILY_HANZI.options),
      DEFAULT_DAILY_HANZI.correct_index,
      DEFAULT_DAILY_HANZI.explanation,
      now,
    );
  }

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(k, v);
  }
  insertSetting.run('session_secret', crypto.randomBytes(32).toString('hex'));
}

export function hydrateWord(row) {
  if (!row) return null;
  let examples = [];
  try {
    examples = JSON.parse(row.examples_json || '[]');
  } catch {
    examples = [];
  }
  return {
    id: row.id,
    slug: row.slug,
    hanzi: row.hanzi,
    pinyin: row.pinyin,
    plain: row.plain_pinyin,
    syllables: syllablesOf(row.pinyin),
    ru: row.ru,
    hsk: row.hsk,
    pos: row.pos,
    examples,
    notes: row.notes || '',
    verified: Boolean(row.verified),
    published: Boolean(row.published),
    publish_at: row.publish_at || '',
    updated_at: row.updated_at,
  };
}

export function getSettings(db) {
  const cache = getDbCache(db);
  if (cache.settings) return { ...cache.settings };
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const map = { ...DEFAULT_SETTINGS };
  for (const r of rows) map[r.key] = r.value;
  cache.settings = map;
  return { ...map };
}

export function updateSettings(db, entries) {
  const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const [k, v] of Object.entries(entries)) {
    if (k === 'session_secret') continue;
    stmt.run(k, String(v ?? '').trim());
  }
  getDbCache(db).settings = null;
}

export function getDailyHanzi(db) {
  const cache = getDbCache(db);
  if (cache.daily) return { ...cache.daily, options: [...cache.daily.options] };
  const row = db.prepare('SELECT * FROM daily_hanzi WHERE id = 1').get();
  if (!row) {
    cache.daily = { ...DEFAULT_DAILY_HANZI, options: [...DEFAULT_DAILY_HANZI.options] };
    return { ...cache.daily, options: [...cache.daily.options] };
  }
  let options = [];
  try {
    options = JSON.parse(row.options_json);
  } catch {
    options = DEFAULT_DAILY_HANZI.options;
  }
  cache.daily = {
    hanzi: row.hanzi,
    pinyin: row.pinyin,
    question: row.question,
    options,
    correct_index: row.correct_index,
    explanation: row.explanation,
    updated_at: row.updated_at,
  };
  return { ...cache.daily, options: [...cache.daily.options] };
}

export function updateDailyHanzi(db, data) {
  db.prepare(`
    UPDATE daily_hanzi
    SET hanzi = ?, pinyin = ?, question = ?, options_json = ?, correct_index = ?, explanation = ?, updated_at = ?
    WHERE id = 1
  `).run(
    String(data.hanzi || '').trim(),
    String(data.pinyin || '').trim(),
    String(data.question || '').trim(),
    JSON.stringify(data.options),
    Number(data.correct_index) || 0,
    String(data.explanation || '').trim(),
    nowIso(),
  );
  getDbCache(db).daily = null;
}

export function getPublishedWords(db, { hsk = null, q = '', limit = 500, offset = 0 } = {}) {
  let words = loadPublicCache(db).words;
  if (hsk) words = words.filter((w) => Number(w.hsk) === Number(hsk));
  if (q && q.trim()) {
    words = searchWordsList(words, q.trim(), limit);
    return { total: words.length, words };
  }
  return {
    total: words.length,
    words: words.slice(offset, offset + limit),
  };
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
}

function hasWholeWord(text, needle) {
  const re = new RegExp('(^|[^\\p{L}\\p{N}])' + escapeRegex(needle) + '([^\\p{L}\\p{N}]|$)', 'iu');
  return re.test(text);
}

function hasWordPrefix(text, needle) {
  const re = new RegExp('(^|[^\\p{L}\\p{N}])' + escapeRegex(needle), 'iu');
  return re.test(text);
}

export function searchWordsList(words, query, limit = 24) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const lower = raw.toLowerCase();
  const cleaned = lower
    .replace(/^(как\s+сказать|как\s+будет|как\s+переводится|что\s+значит|что\s+означает|как|что|перевод|слово|по-китайски|на\s+китайском|значит|означает)\s+/g, '')
    .replace(/[?!.,«»"']/g, '')
    .trim();
  const needle = cleaned || lower;
  const alias = RU_ALIASES[needle] || RU_ALIASES[needle.replace(/ё/g, 'е')];
  const ruNeedle = alias || needle;
  const markedQ = numberedToMarked(needle) || needle;
  const plainQ = plainPinyin(markedQ);
  const tonedQuery = queryHasTone(needle) || queryHasTone(markedQ);
  const wantTones = tonedQuery ? toneSignature(markedQ.includes(' ') ? markedQ : numberedToMarked(needle) || markedQ) : '';
  const hasHan = /[\u4e00-\u9fff]/.test(needle);
  const hasCyr = /[а-яё]/i.test(needle);

  const direct = [];
  const fallback = [];

  for (const w of words) {
    let score = 0;
    let isFallback = false;

    if (hasHan && w.hanzi.includes(needle)) {
      score = w.hanzi === needle ? 1200 : w.hanzi.startsWith(needle) ? 1000 : 800;
    } else if (hasCyr) {
      const ru = w.ru.toLowerCase();
      const parts = ru.split(/[;,/()]+/).map((p) => p.trim()).filter(Boolean);
      const keys = [needle, ruNeedle].filter(Boolean);
      if (keys.some((k) => ru === k)) {
        score = 1200;
      } else if (parts.some((p) => keys.includes(p))) {
        score = 1100;
      } else if (keys.some((k) => hasWholeWord(ru, k))) {
        score = 950;
      } else if (keys.some((k) => hasWordPrefix(ru, k))) {
        score = 780;
      } else if (needle.length >= 4 && ru.includes(needle)) {
        score = 350;
        isFallback = true;
      } else if (w.examples.some((ex) => keys.some((k) => hasWholeWord(ex.ru.toLowerCase(), k)))) {
        score = 220;
        isFallback = true;
      }
    } else if (plainQ) {
      const wordTones = toneSignature(w.pinyin);
      if (w.plain === plainQ) {
        if (tonedQuery && wantTones && wordTones === wantTones) score = 1600;
        else if (tonedQuery) score = 900;
        else score = 1100;
      } else if (w.plain.startsWith(plainQ)) score = 800;
      else if (w.syllables.includes(plainQ)) {
        if (tonedQuery && w.syllables.some((syl, idx) => syl === plainQ && String(toneOfSyllable(String(w.pinyin).trim().split(/\s+/)[idx] || '')) === String(toneOfSyllable(markedQ)))) {
          score = 1500;
        } else score = 700;
      } else if (plainQ.length >= 2 && w.plain.includes(plainQ)) score = 450;
    }

    if (score > 0) {
      if (isFallback) fallback.push({ w, score });
      else direct.push({ w, score });
    }
  }

  const byRank = (a, b) => b.score - a.score || a.w.hsk - b.w.hsk || a.w.hanzi.length - b.w.hanzi.length;
  direct.sort(byRank);
  fallback.sort(byRank);

  // Only include fallback (substring / example sentence) hits when direct word matches are scarce
  const combined = direct.length >= 3
    ? direct
    : direct.length > 0
      ? direct // keep clean direct matches (e.g. "чай" -> 茶, 喝茶) without polluting with unrelated examples!
      : fallback;

  return combined.slice(0, limit).map((s) => s.w);
}

function searchRecognizedWords(words, query, limit) {
  const raw = String(query || '').trim();
  if (!raw) return [];
  const kind = detectInputKind(raw);
  const multi = /[,，、;；|/]/.test(raw) || kind === 'mixed' || raw.split(/\s+/).filter(Boolean).length > 1;
  if (!multi) return [];
  const rec = recognizeText(raw, buildRecognizeIndex(words));
  const byHanzi = new Map(words.map((w) => [w.hanzi, w]));
  const out = [];
  const seen = new Set();
  for (const item of rec.words || []) {
    const hit = byHanzi.get(item.hanzi);
    if (!hit || seen.has(hit.slug || hit.hanzi)) continue;
    seen.add(hit.slug || hit.hanzi);
    out.push(hit);
    if (out.length >= limit) break;
  }
  return out;
}

export function searchPublicWords(db, query, { limit = 24, logEmpty = false, hsk = null, extra = false } = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  let all = loadPublicCache(db).words;
  if (extra) all = all.filter((w) => Number(w.hsk) >= 4);
  else if (hsk) all = all.filter((w) => Number(w.hsk) === Number(hsk));
  const recognized = searchRecognizedWords(all, q, limit);
  const results = recognized.length ? recognized : searchWordsList(all, q, limit);
  if (logEmpty && results.length === 0 && q.length >= 2 && q.length <= 120) {
    logEmptySearch(db, q);
  }
  return results;
}

export function logEmptySearch(db, query) {
  const normalized = String(query || '').trim().toLowerCase().slice(0, 120);
  if (!normalized) return;
  db.prepare(`
    INSERT INTO empty_searches (query, count, hidden, last_searched_at)
    VALUES (?, 1, 0, ?)
    ON CONFLICT(query) DO UPDATE SET
      count = count + 1,
      hidden = 0,
      last_searched_at = excluded.last_searched_at
  `).run(normalized, nowIso());
}

export function getWordBySlug(db, slug, { includeUnpublished = false } = {}) {
  if (includeUnpublished) {
    return hydrateWord(db.prepare('SELECT * FROM words WHERE slug = ?').get(slug));
  }
  const cached = loadPublicCache(db).bySlug.get(slug);
  if (cached) return cached;
  return hydrateWord(db.prepare(`SELECT * FROM words WHERE slug = ? AND ${LIVE_SQL}`).get(slug, nowIso()));
}

export function makeUniqueSlug(db, baseRaw, excludeId = null) {
  const base = plainPinyin(baseRaw) || 'word-' + Date.now().toString(36);
  let candidate = base.replace(/[^a-z0-9-]/g, '') || 'word';
  let suffix = 1;
  while (true) {
    const row = db.prepare('SELECT id FROM words WHERE slug = ?').get(candidate);
    if (!row || (excludeId && row.id === excludeId)) return candidate;
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }
}

export function upsertWord(db, data) {
  const now = nowIso();
  const hanzi = String(data.hanzi || '').trim();
  const pinyin = String(data.pinyin || '').trim();
  const ru = String(data.ru || '').trim();
  if (!hanzi || !pinyin || !ru) throw new Error('Заполни иероглиф, пиньинь и перевод');
  const hsk = Math.min(6, Math.max(1, Number(data.hsk) || 1));
  const pos = String(data.pos || 'слово').trim() || 'слово';
  const notes = String(data.notes || '').trim();
  const verified = data.verified ? 1 : 0;
  const published = data.published ? 1 : 0;
  const publishAt = normalizePublishAt(data.publish_at);
  const examples = Array.isArray(data.examples) ? data.examples : [];
  const plain = plainPinyin(pinyin);

  if (data.id) {
    const id = Number(data.id);
    const existing = db.prepare('SELECT * FROM words WHERE id = ?').get(id);
    if (!existing) throw new Error('Слово не найдено');
    const slug = data.slug ? makeUniqueSlug(db, data.slug, id) : existing.slug;
    db.prepare(`
      UPDATE words
      SET slug = ?, hanzi = ?, pinyin = ?, plain_pinyin = ?, ru = ?, hsk = ?, pos = ?,
          examples_json = ?, notes = ?, verified = ?, published = ?, publish_at = ?, updated_at = ?
      WHERE id = ?
    `).run(slug, hanzi, pinyin, plain, ru, hsk, pos, JSON.stringify(examples), notes, verified, published, publishAt, now, id);
    invalidatePublicCache(db);
    return hydrateWord(db.prepare('SELECT * FROM words WHERE id = ?').get(id));
  } else {
    const slug = makeUniqueSlug(db, data.slug || pinyin);
    const res = db.prepare(`
      INSERT INTO words (slug, hanzi, pinyin, plain_pinyin, ru, hsk, pos, examples_json, notes, verified, published, publish_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(slug, hanzi, pinyin, plain, ru, hsk, pos, JSON.stringify(examples), notes, verified, published, publishAt, now);
    invalidatePublicCache(db);
    return hydrateWord(db.prepare('SELECT * FROM words WHERE id = ?').get(res.lastInsertRowid));
  }
}

export function getArticles(db, { onlyPublished = true } = {}) {
  return onlyPublished
    ? loadPublicCache(db).articles
    : db.prepare('SELECT * FROM articles ORDER BY updated_at DESC, id DESC').all();
}

export function getArticleBySlug(db, slug, { includeUnpublished = false } = {}) {
  if (includeUnpublished) return db.prepare('SELECT * FROM articles WHERE slug = ?').get(slug);
  return loadPublicCache(db).articlesBySlug.get(slug) || null;
}

export function upsertArticle(db, data) {
  const now = nowIso();
  const title = String(data.title || '').trim();
  const excerpt = String(data.excerpt || '').trim();
  const body = String(data.body || '').trim();
  const tag = String(data.tag || 'Журнал').trim() || 'Журнал';
  const read_minutes = Math.max(1, Number(data.read_minutes) || 3);
  const verified = data.verified ? 1 : 0;
  const published = data.published ? 1 : 0;
  const publishAt = normalizePublishAt(data.publish_at);
  if (!title || !body) throw new Error('Заполни заголовок и текст статьи');

  const rawSlug = String(data.slug || '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || ('article-' + Date.now().toString(36));

  if (data.id) {
    const id = Number(data.id);
    db.prepare(`
      UPDATE articles
      SET slug = ?, title = ?, excerpt = ?, body = ?, tag = ?, read_minutes = ?, verified = ?, published = ?, publish_at = ?, updated_at = ?
      WHERE id = ?
    `).run(rawSlug, title, excerpt, body, tag, read_minutes, verified, published, publishAt, now, id);
    invalidatePublicCache(db);
    return db.prepare('SELECT * FROM articles WHERE id = ?').get(id);
  } else {
    const res = db.prepare(`
      INSERT INTO articles (slug, title, excerpt, body, tag, read_minutes, verified, published, publish_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(rawSlug, title, excerpt, body, tag, read_minutes, verified, published, publishAt, now);
    invalidatePublicCache(db);
    return db.prepare('SELECT * FROM articles WHERE id = ?').get(res.lastInsertRowid);
  }
}

const pendingPageviews = [];
let pageviewFlushScheduled = false;

function flushPageviews(db) {
  pageviewFlushScheduled = false;
  if (!pendingPageviews.length) return;
  const batch = pendingPageviews.splice(0, pendingPageviews.length);
  try {
    const insert = db.prepare('INSERT INTO pageviews (path, created_at) VALUES (?, ?)');
    db.exec('BEGIN');
    try {
      for (const [path, at] of batch) insert.run(path, at);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } catch (err) {
    console.error('pageview flush failed:', err);
  }
}

export function recordPageview(db, pathname) {
  // Queue the write and flush after the response is sent, so a slow disk
  // on the stats insert cannot delay the page itself.
  pendingPageviews.push([String(pathname).slice(0, 200), nowIso()]);
  if (pendingPageviews.length > 500) pendingPageviews.splice(0, pendingPageviews.length - 500);
  if (!pageviewFlushScheduled) {
    pageviewFlushScheduled = true;
    setImmediate(() => flushPageviews(db));
  }
}

export function recordAppClick(db, channel, sourcePath = '/') {
  db.prepare('INSERT INTO app_clicks (channel, source_path, created_at) VALUES (?, ?, ?)').run(channel, sourcePath.slice(0, 200), nowIso());
}

export function getDictionaryPage(db, { hsk = null, extra = false, page = 1, pageSize = 100 } = {}) {
  const now = nowIso();
  let where = LIVE_SQL;
  const args = [now];
  if (extra || [4, 5, 6].includes(Number(hsk))) {
    where += ' AND hsk >= 4';
  } else if (hsk) {
    where += ' AND hsk = ?';
    args.push(Number(hsk));
  }
  const total = Number(db.prepare(`SELECT COUNT(*) AS c FROM words WHERE ${where}`).get(...args).c);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const words = page >= 1 && page <= totalPages
    ? db.prepare(`SELECT * FROM words WHERE ${where} ORDER BY hsk ASC, id ASC LIMIT ? OFFSET ?`)
      .all(...args, pageSize, (page - 1) * pageSize).map(hydrateWord)
    : [];
  const counts = db.prepare(`SELECT COUNT(*) AS words,
    COALESCE(SUM(CASE WHEN hsk = 1 THEN 1 ELSE 0 END), 0) AS hsk1,
    COALESCE(SUM(CASE WHEN hsk = 2 THEN 1 ELSE 0 END), 0) AS hsk2,
    COALESCE(SUM(CASE WHEN hsk = 3 THEN 1 ELSE 0 END), 0) AS hsk3,
    COALESCE(SUM(CASE WHEN hsk >= 4 THEN 1 ELSE 0 END), 0) AS extra
    FROM words WHERE ${LIVE_SQL}`).get(now);
  return {
    words, total, page, totalPages, pageSize,
    counts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Number(v)])),
  };
}

export function getPublicStats(db) {
  const cache = loadPublicCache(db);
  if (cache.stats) return cache.stats;
  const words = cache.words.length;
  const hsk1 = cache.words.filter((w) => w.hsk === 1).length;
  const hsk2 = cache.words.filter((w) => w.hsk === 2).length;
  const hsk3 = cache.words.filter((w) => w.hsk === 3).length;
  const extra = cache.words.filter((w) => Number(w.hsk) >= 4).length;
  const articles = cache.articles.length;
  cache.stats = { words, hsk1, hsk2, hsk3, extra, hsk12: hsk1 + hsk2, articles, tools: 3, decks: 4 };
  return cache.stats;
}

export function hskLabel(hsk) {
  const n = Number(hsk) || 0;
  if (n >= 4) return 'полезное слово';
  if (n === 3) return 'HSK 3';
  if (n === 2) return 'HSK 2';
  return 'HSK 1';
}

export function publishedWordStamp(db) {
  return loadPublicCache(db).stamp;
}

export function getAdminDashboard(db) {
  const stats = getPublicStats(db);
  const totalWords = db.prepare('SELECT COUNT(*) AS c FROM words').get().c;
  const totalArticles = db.prepare('SELECT COUNT(*) AS c FROM articles').get().c;
  const totalPageviews = db.prepare('SELECT COUNT(*) AS c FROM pageviews').get().c;
  const clicksByChannel = db.prepare('SELECT channel, COUNT(*) AS c FROM app_clicks GROUP BY channel').all();
  const clicks = { web: 0, telegram: 0, max: 0 };
  for (const row of clicksByChannel) clicks[row.channel] = row.c;
  const topPages = db.prepare('SELECT path, COUNT(*) AS c FROM pageviews GROUP BY path ORDER BY c DESC LIMIT 10').all();
  const emptyCount = db.prepare('SELECT COUNT(*) AS c FROM empty_searches WHERE hidden = 0').get().c;
  return { stats, totalWords, totalArticles, totalPageviews, clicks, topPages, emptyCount };
}

export function getEmptySearches(db) {
  return db.prepare('SELECT * FROM empty_searches WHERE hidden = 0 ORDER BY count DESC, last_searched_at DESC LIMIT 100').all();
}

export function hideEmptySearch(db, id) {
  db.prepare('UPDATE empty_searches SET hidden = 1 WHERE id = ?').run(Number(id));
}
