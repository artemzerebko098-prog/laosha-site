import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pinyin as pinyinPro } from 'pinyin-pro';
import QRCode from 'qrcode';
import { numberedToMarked, splitPinyinSyllables } from '../shared/pinyin.js';
import { annotateHanziRuns, detectInputKind, recognizeText, segmentHanzi } from '../shared/recognize.js';
import { characterBreakdown, relatedByCharacter } from '../shared/dict-graph.js';
import { getRuntimeLexicon } from './lexicon.js';
import {
  createDb,
  getAdminDashboard,
  getArticleBySlug,
  getArticles,
  getDailyHanzi,
  getDictionaryPage,
  getEmptySearches,
  getPublicStats,
  getPublishedWords,
  getSettings,
  getWordBySlug,
  hideEmptySearch,
  hydrateWord,
  recordAppClick,
  recordPageview,
  searchPublicWords,
  updateDailyHanzi,
  updateSettings,
  upsertArticle,
  upsertWord,
} from './db.js';
import {
  clearSessionCookie,
  createSessionCookie,
  getAdminUsername,
  isAdminConfigured,
  isAuthenticatedRequest,
  setAdminCredentials,
  updateAdminCredentials,
  verifyAdminCredentials,
} from './auth.js';
import { DICTIONARY_PAGE_SIZE, dictionaryPageUrl } from './dictionary-pages.js';
import { getOrigin, renderLlmsTxt, renderRobotsTxt, renderSitemapXml } from './seo.js';
import {
  renderArticlePage,
  renderDeckDetailPage,
  renderDecksPage,
  renderDictionaryIndex,
  renderHomePage,
  renderHskPage,
  renderJournalIndex,
  renderNotFoundPage,
  renderSavedPage,
  renderSearchPage,
  renderWordPage,
} from './views/public.js';
import {
  renderLevelTestTool,
  renderPinyinTool,
  renderToolsHub,
  renderWorksheetsTool,
} from './views/tools.js';
import { renderAdminLogin, renderAdminPanel, renderAdminSetup } from './views/admin.js';
import { readings } from '../data/readings.js';
import { renderReadingIndex, renderReadingStory } from './views/reading.js';
import { PUBLIC_DECKS } from '../data/seed-content.js';
import { MASCOTS } from './mascots.js';
import { MARATHON_ART } from './marathon-art.js';
import { renderMarathonPage } from './views/marathon.js';
import { FAVICONS } from './favicons.js';
import { isSingleHanzi, loadStrokeData, hanziWriterScriptPath } from './strokes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const DEFAULT_DB_PATH = process.env.DB_PATH || path.resolve(__dirname, '../data/laosha-site.db');

const POPULAR_SLUGS = ['nihao', 'cha', 'xiexie', 'xihuan', 'haochi', 'pengyou', 'kafei', 'duibuqi', 'mifan', 'jichang'];

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
};

function sendHtml(res, status, html, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...extraHeaders });
  res.end(html);
}

function sendJson(res, status, data, extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': contentType });
  res.end(text);
}

function redirect(res, location, extraHeaders = {}) {
  res.writeHead(302, { Location: location, ...extraHeaders });
  res.end();
}

async function readFormBody(req, maxBytes = 1024 * 256) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      const params = new URLSearchParams(raw);
      const out = {};
      for (const [k, v] of params.entries()) out[k] = v;
      resolve(out);
    });
    req.on('error', reject);
  });
}

function buildDeepLinkUrl(channel, baseUrl, searchParams) {
  const safeStartApp = String(searchParams.get('startapp') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);

  if (channel === 'telegram') {
    const clean = String(baseUrl || 'https://t.me/Laosha_cn_bot/app');
    if (!safeStartApp) return clean;
    const u = new URL(clean);
    u.searchParams.set('startapp', safeStartApp);
    return u.toString();
  }

  if (channel === 'max') {
    const clean = String(baseUrl || 'https://max.ru/id280123631588_bot?startapp');
    if (!safeStartApp) return clean;
    const u = new URL(clean);
    u.searchParams.set('startapp', safeStartApp);
    return u.toString();
  }

  // Web app URL: forward startapp + rich context params
  const u = new URL(String(baseUrl || 'https://laosha-artemzerebko098.msk1.amvera.tech/'));
  if (safeStartApp) u.searchParams.set('startapp', safeStartApp);
  for (const key of ['word', 'pinyin', 'ru', 'slug', 'deck', 'lesson', 'level', 'mode', 'article', 'score']) {
    const val = searchParams.get(key);
    if (val) u.searchParams.set(key, String(val).slice(0, 100));
  }
  u.searchParams.set('src', 'site');
  return u.toString();
}

function syllablesFromPinyin(pinyin, hanzi) {
  const chars = [...String(hanzi || '')].filter((ch) => /\p{Script=Han}/u.test(ch));
  const split = splitPinyinSyllables(pinyin);
  if (split && split.length === chars.length) {
    return split.map((py) => ({ py, tone: 0 }));
  }
  if (split && split.length === 1 && chars.length > 1) {
    return split.map((py) => ({ py, tone: 0 }));
  }
  return String(pinyin || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((py) => ({ py, tone: 0 }));
}

function spacedPinyin(pinyin) {
  const split = splitPinyinSyllables(pinyin);
  const joined = split && split.length ? split.join(' ') : String(pinyin || '').trim();
  return joined.toLowerCase();
}

export function segmentChineseText(db, text) {
  const cleanText = String(text || '').slice(0, 600);
  if (!cleanText.trim()) return { tokens: [], plain: '' };

  const { index } = getRuntimeLexicon(db);
  const pyAll = pinyinPro(cleanText, { type: 'all', nonZh: 'spaced' });
  const chars = [...cleanText];
  const charMeta = [];
  for (const item of pyAll) {
    const origChars = [...String(item.origin || '')];
    for (const oc of origChars) {
      charMeta.push({
        ch: oc,
        isZh: Boolean(item.isZh),
        py: item.pinyin || '',
        tone: Number(item.num) || 0,
      });
    }
  }
  const useMeta = charMeta.length === chars.length;
  const recognized = segmentHanzi(cleanText, index);

  const tokens = [];
  const plainParts = [];
  let cursor = 0;
  for (const tok of recognized) {
    if (tok.type === 'punct') {
      tokens.push({ type: 'punct', text: tok.text });
      plainParts.push(tok.text);
      cursor += [...String(tok.text || '')].length;
      continue;
    }

    const hanzi = tok.hanzi;
    const spanLen = [...hanzi].length;
    const matched = tok.type === 'word' ? tok : null;
    let pinyin = matched && matched.pinyin ? matched.pinyin : '';
    let syls = pinyin ? syllablesFromPinyin(pinyin, hanzi) : [];

    if (!pinyin || (hanzi.length > 1 && matched && matched.pinyin && /儿$/.test(hanzi) && matched.pinyin)) {
      // keep dictionary/lexicon pinyin for matched words, including erhua like 这儿
    }

    if (!matched || !matched.pinyin) {
      syls = [];
      for (let k = 0; k < spanLen; k += 1) {
        const m = useMeta ? charMeta[cursor + k] : null;
        if (m && m.py) syls.push({ py: m.py, tone: m.tone });
        else {
          const single = pinyinPro(chars[cursor + k], { type: 'all' })[0];
          syls.push({ py: (single && single.pinyin) || '—', tone: Number(single && single.num) || 0 });
        }
      }
      pinyin = syls.map((s) => s.py).join(' ');
    } else if (!syls.length || (syls.length !== spanLen && !/儿$/.test(hanzi))) {
      syls = [];
      for (let k = 0; k < spanLen; k += 1) {
        const m = useMeta ? charMeta[cursor + k] : null;
        syls.push({ py: (m && m.py) || '—', tone: (m && m.tone) || 0 });
      }
    }

    const tones = syls.map((s) => s.tone);
    const displayPy = matched && matched.pinyin ? matched.pinyin : pinyin;
    const plainPy = matched && matched.pinyin ? spacedPinyin(matched.pinyin) : pinyin;

    if (!matched) {
      tokens.push({
        type: 'unknown',
        hanzi,
        pinyin: displayPy || '—',
        syllables: syls,
        tones,
        ru: '',
      });
      plainParts.push(plainPy || hanzi);
    } else {
      tokens.push({
        type: 'word',
        hanzi,
        pinyin: displayPy,
        syllables: syls.length ? syls : [{ py: displayPy, tone: 0 }],
        tones,
        ru: matched.ru || '',
        slug: matched.slug || '',
        hsk: matched.hsk,
      });
      plainParts.push(plainPy);
    }
    cursor += spanLen;
  }

  const plain = plainParts
    .join(' ')
    .replace(/\s+([，。！？,.!?；;：:、])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return { tokens, plain };
}

export function convertAnyText(db, text) {
  const raw = String(text || '').slice(0, 600);
  const kind = detectInputKind(raw);
  const { index } = getRuntimeLexicon(db);
  if (!raw.trim()) return { kind: 'empty', text: raw, tokens: [], plain: '', recognition: null };

  if (kind === 'zh') {
    const segmented = segmentChineseText(db, raw);
    return { kind: 'zh', text: raw, ...segmented, recognition: recognizeText(raw, index) };
  }

  if (kind === 'pinyin' || kind === 'ru' || kind === 'mixed') {
    const recognition = recognizeText(raw, index);
    const marked = kind === 'pinyin' ? (numberedToMarked(raw) || raw) : (recognition.words || []).map((w) => w.pinyin).filter(Boolean).join(' ');
    if (kind === 'mixed' && /\p{Script=Han}/u.test(raw) && !(recognition.words && recognition.words.length)) {
      const segmented = segmentChineseText(db, raw);
      return { kind: 'mixed', text: raw, ...segmented, recognition };
    }
    return {
      kind,
      text: raw,
      marked,
      tokens: [],
      plain: marked,
      recognition,
    };
  }

  return {
    kind: 'unknown',
    text: raw,
    tokens: [],
    plain: '',
    recognition: recognizeText(raw, index),
    message: 'Не получилось понять, это иероглифы, пиньинь или русский. Попробуй написать слово иначе.',
  };
}

export function createAppServer({ dbPath = DEFAULT_DB_PATH } = {}) {
  const db = createDb(dbPath);
  const qrCache = new Map();

  async function getQrSvg(urlStr) {
    if (qrCache.has(urlStr)) return qrCache.get(urlStr);
    try {
      const svg = await QRCode.toString(urlStr, {
        type: 'svg',
        margin: 1,
        width: 76,
        color: { dark: '#111318', light: '#FFFFFF' },
      });
      qrCache.set(urlStr, svg);
      return svg;
    } catch {
      return '';
    }
  }

  const server = http.createServer(async (req, res) => {
    const startedAt = Date.now();
    try {
      const url = new URL(req.url || '/', 'http://localhost');
      const pathname = url.pathname;

      // Liveness: no DB, no disk, no rendering. Used by monitoring and the watchdog.
      if ((req.method === 'GET' || req.method === 'HEAD') && (pathname === '/healthz' || pathname === '/healthz/')) {
        res.writeHead(200, {
          'Content-Type': 'text/plain; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(req.method === 'HEAD' ? undefined : 'ok');
        return;
      }

      res.on('finish', () => {
        const ms = Date.now() - startedAt;
        if (ms >= 2000) console.warn(`slow ${req.method} ${pathname} ${res.statusCode} ${ms}ms`);
      });
      const origin = getOrigin(req);
      const isSecure = (req.headers['x-forwarded-proto'] || '').includes('https');

      // Favicons (GET and HEAD)
      const faviconTypes = {
        '/favicon.ico': 'image/x-icon',
        '/favicon-32x32.png': 'image/png',
        '/favicon-120x120.png': 'image/png',
        '/apple-touch-icon.png': 'image/png',
      };
      if ((req.method === 'GET' || req.method === 'HEAD') && Object.hasOwn(faviconTypes, pathname)) {
        const data = Buffer.from(FAVICONS[pathname], 'base64');
        res.writeHead(200, {
          'Content-Type': faviconTypes[pathname],
          'Content-Length': data.length,
          'Cache-Control': 'public, max-age=3600',
        });
        res.end(req.method === 'HEAD' ? undefined : data);
        return;
      }

      // Static files
      if (req.method === 'GET' && (pathname.startsWith('/css/') || pathname.startsWith('/js/') || pathname.startsWith('/img/'))) {
        const safePath = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
        const filePath = path.join(PUBLIC_DIR, safePath);
        if (filePath.startsWith(PUBLIC_DIR) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const ext = path.extname(filePath).toLowerCase();
          res.writeHead(200, {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
            'Cache-Control': 'public, max-age=3600',
          });
          fs.createReadStream(filePath).pipe(res);
          return;
        }
        if (MASCOTS[pathname]) {
          res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' });
          res.end(Buffer.from(MASCOTS[pathname], 'base64'));
          return;
        }
        if (MARATHON_ART[pathname]) {
          res.writeHead(200, { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=86400' });
          res.end(Buffer.from(MARATHON_ART[pathname], 'base64'));
          return;
        }
        sendText(res, 404, 'Not found');
        return;
      }

      // SEO & AI Discovery routes
      if (req.method === 'GET' && pathname === '/googlec3749a188fdac669.html') {
        sendText(res, 200, 'google-site-verification: googlec3749a188fdac669.html', 'text/html; charset=utf-8');
        return;
      }
      if (req.method === 'GET' && pathname === '/robots.txt') {
        sendText(res, 200, renderRobotsTxt(origin));
        return;
      }
      if (req.method === 'GET' && pathname === '/sitemap.xml') {
        const { words } = getPublishedWords(db, { limit: 10000 });
        const articles = getArticles(db, { onlyPublished: true });
        sendText(res, 200, renderSitemapXml(origin, words, articles, PUBLIC_DECKS), 'application/xml; charset=utf-8');
        return;
      }
      if (req.method === 'GET' && pathname === '/llms.txt') {
        const stats = getPublicStats(db);
        sendText(res, 200, renderLlmsTxt(origin, stats, PUBLIC_DECKS), 'text/markdown; charset=utf-8');
        return;
      }

      // Stroke-order data (self-hosted from hanzi-writer-data)
      if ((req.method === 'GET' || req.method === 'HEAD') && pathname.startsWith('/api/strokes/')) {
        let char = '';
        try {
          char = decodeURIComponent(pathname.slice('/api/strokes/'.length)).replace(/\/$/, '');
        } catch {
          char = '';
        }
        if (!isSingleHanzi(char)) {
          sendJson(res, 400, { error: 'Нужен один китайский иероглиф' });
          return;
        }
        const data = loadStrokeData(char);
        if (!data) {
          sendJson(res, 404, { error: 'Для этого иероглифа нет данных о чертах' });
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=2592000, immutable',
        });
        res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ char, count: data.strokes.length, strokes: data.strokes, medians: data.medians }));
        return;
      }

      // Self-hosted Hanzi Writer (used only for the «Обвести» tracing mode)
      if ((req.method === 'GET' || req.method === 'HEAD') && pathname === '/vendor/hanzi-writer.min.js') {
        const file = hanziWriterScriptPath();
        if (!fs.existsSync(file)) {
          sendText(res, 404, 'Not found');
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'public, max-age=604800',
        });
        if (req.method === 'HEAD') res.end();
        else fs.createReadStream(file).pipe(res);
        return;
      }

      // Public JSON API
      if (req.method === 'GET' && pathname === '/api/public/stats') {
        sendJson(res, 200, getPublicStats(db));
        return;
      }
      if (req.method === 'GET' && pathname === '/api/public/search') {
        const q = url.searchParams.get('q') || '';
        const logEmpty = url.searchParams.get('log') === '1';
        const limit = Math.min(40, Math.max(1, Number(url.searchParams.get('limit')) || 12));
        const results = searchPublicWords(db, q, { limit, logEmpty });
        sendJson(res, 200, {
          query: q,
          count: results.length,
          results: results.map((w) => ({
            slug: w.slug,
            hanzi: w.hanzi,
            pinyin: w.pinyin,
            ru: w.ru,
            hsk: w.hsk,
            pos: w.pos,
            url: `/dictionary/${encodeURIComponent(w.slug)}`,
          })),
        });
        return;
      }
      if (req.method === 'GET' && pathname.startsWith('/api/public/word/')) {
        const slug = decodeURIComponent(pathname.slice('/api/public/word/'.length));
        const word = getWordBySlug(db, slug);
        if (!word) {
          sendJson(res, 404, { error: 'Word not found' });
          return;
        }
        sendJson(res, 200, word);
        return;
      }
      if (req.method === 'GET' && pathname === '/api/public/pinyin') {
        const text = url.searchParams.get('text') || '';
        const converted = convertAnyText(db, text);
        sendJson(res, 200, {
          text,
          tokens: converted.tokens || [],
          plain: converted.plain || '',
          kind: converted.kind,
          marked: converted.marked || '',
          recognition: converted.recognition || null,
          message: converted.message || '',
        });
        return;
      }
      if (req.method === 'GET' && pathname === '/api/public/recognize') {
        const text = url.searchParams.get('text') || '';
        const { index } = getRuntimeLexicon(db);
        sendJson(res, 200, { text, ...recognizeText(text, index) });
        return;
      }

      // App click tracking redirects with deep-link forwarding
      if (req.method === 'GET' && pathname.startsWith('/go/')) {
        const channel = pathname.slice(4).toLowerCase();
        const settings = getSettings(db);
        const from = url.searchParams.get('from') || '/';
        const targets = {
          web: settings.app_web_url,
          telegram: settings.app_tg_url,
          max: settings.app_max_url,
        };
        if (targets[channel]) {
          recordAppClick(db, channel, from);
          const finalUrl = buildDeepLinkUrl(channel, targets[channel], url.searchParams);
          redirect(res, finalUrl);
          return;
        }
      }

      // Admin routes
      if (pathname === '/admin' || pathname.startsWith('/admin/')) {
        if (req.method === 'POST' && pathname === '/admin/setup') {
          if (isAdminConfigured(db)) {
            redirect(res, '/admin');
            return;
          }
          const form = await readFormBody(req);
          const username = form.username || 'admin';
          if (!form.password || form.password.length < 8) {
            sendHtml(res, 400, renderAdminSetup({ error: 'Пароль должен быть не короче 8 символов.', username }));
            return;
          }
          if (form.password !== form.password_confirm) {
            sendHtml(res, 400, renderAdminSetup({ error: 'Пароли не совпадают.', username }));
            return;
          }
          try {
            setAdminCredentials(db, username, form.password);
          } catch (err) {
            sendHtml(res, 400, renderAdminSetup({ error: err.message, username }));
            return;
          }
          redirect(res, '/admin?tab=dashboard&flash=ok', {
            'Set-Cookie': createSessionCookie(db, isSecure),
          });
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/login') {
          if (!isAdminConfigured(db)) {
            redirect(res, '/admin');
            return;
          }
          const form = await readFormBody(req);
          const username = form.username || '';
          if (!verifyAdminCredentials(db, username, form.password)) {
            sendHtml(res, 401, renderAdminLogin({ error: 'Неверный логин или пароль.', username }));
            return;
          }
          redirect(res, '/admin?tab=dashboard', {
            'Set-Cookie': createSessionCookie(db, isSecure),
          });
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/logout') {
          redirect(res, '/admin', { 'Set-Cookie': clearSessionCookie() });
          return;
        }

        if (!isAdminConfigured(db)) {
          sendHtml(res, 200, renderAdminSetup());
          return;
        }

        if (!isAuthenticatedRequest(db, req)) {
          if (req.method !== 'GET') {
            sendText(res, 401, 'Unauthorized');
            return;
          }
          sendHtml(res, 200, renderAdminLogin());
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/empty/hide') {
          const form = await readFormBody(req);
          hideEmptySearch(db, form.id);
          redirect(res, '/admin?tab=empty&flash=hidden');
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/words/save') {
          const form = await readFormBody(req);
          const examples = String(form.examples || '')
            .split(/\r?\n/)
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line) => {
              const parts = line.split('|').map((p) => p.trim());
              return { zh: parts[0] || '', py: parts[1] || '', ru: parts[2] || '' };
            })
            .filter((e) => e.zh);
          upsertWord(db, {
            id: form.id ? Number(form.id) : null,
            slug: form.slug || '',
            hanzi: form.hanzi,
            pinyin: form.pinyin,
            ru: form.ru,
            hsk: Number(form.hsk) || 1,
            pos: form.pos || 'слово',
            examples,
            notes: form.notes || '',
            verified: form.verified === '1' ? 1 : 0,
            published: form.published === '1' ? 1 : 0,
            publish_at: form.publish_at || '',
          });
          redirect(res, '/admin?tab=words&flash=word_saved');
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/daily/save') {
          const form = await readFormBody(req);
          updateDailyHanzi(db, {
            hanzi: form.hanzi,
            pinyin: form.pinyin,
            question: form.question,
            options: [form.opt0, form.opt1, form.opt2].filter(Boolean),
            correct_index: Number(form.correct_index) || 0,
            explanation: form.explanation,
          });
          redirect(res, '/admin?tab=content&flash=daily_saved');
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/articles/save') {
          const form = await readFormBody(req);
          upsertArticle(db, {
            id: form.id ? Number(form.id) : null,
            slug: form.slug || '',
            title: form.title,
            excerpt: form.excerpt || '',
            body: form.body,
            tag: form.tag || 'Журнал',
            read_minutes: Number(form.read_minutes) || 4,
            verified: form.verified === '1' ? 1 : 0,
            published: form.published === '1' ? 1 : 0,
            publish_at: form.publish_at || '',
          });
          redirect(res, '/admin?tab=content&flash=article_saved');
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/settings/save') {
          const form = await readFormBody(req);
          updateSettings(db, {
            hero_title: form.hero_title,
            hero_subtitle: form.hero_subtitle,
            app_web_url: form.app_web_url,
            app_tg_url: form.app_tg_url,
            app_max_url: form.app_max_url,
            tg_channel_url: form.tg_channel_url,
          });
          redirect(res, '/admin?tab=settings&flash=settings_saved');
          return;
        }

        if (req.method === 'POST' && pathname === '/admin/credentials') {
          const form = await readFormBody(req);
          if (form.new_password && form.new_password !== form.new_password_confirm) {
            redirect(res, '/admin?tab=settings&err=' + encodeURIComponent('Новые пароли не совпадают.'));
            return;
          }
          try {
            updateAdminCredentials(db, {
              currentPassword: form.current_password,
              newUsername: form.new_username,
              newPassword: form.new_password || '',
            });
            redirect(res, '/admin?tab=settings&flash=cred_saved');
          } catch (err) {
            redirect(res, '/admin?tab=settings&err=' + encodeURIComponent(err.message));
          }
          return;
        }

        // GET /admin
        const tab = url.searchParams.get('tab') || 'dashboard';
        const flashMap = {
          ok: 'Доступ администратора создан. Добро пожаловать!',
          hidden: 'Запрос скрыт из очереди.',
          word_saved: 'Слово сохранено и обновлено на сайте.',
          daily_saved: '«Иероглиф дня» обновлён на главной.',
          article_saved: 'Статья сохранена.',
          settings_saved: 'Настройки сайта сохранены.',
          cred_saved: 'Логин и пароль успешно обновлены.',
        };
        const flash = flashMap[url.searchParams.get('flash')] || '';
        const error = url.searchParams.get('err') || '';

        const dashboard = getAdminDashboard(db);
        const emptySearches = getEmptySearches(db);
        const wordSearch = url.searchParams.get('q') || '';
        let words = [];
        if (tab === 'words') {
          words = wordSearch
            ? searchPublicWords(db, wordSearch, { limit: 40 })
            : db.prepare('SELECT * FROM words ORDER BY updated_at DESC, id DESC LIMIT 40').all().map(hydrateWord);
        }
        let editWord = null;
        const editId = url.searchParams.get('edit');
        const prefill = url.searchParams.get('prefill');
        if (editId) {
          const row = db.prepare('SELECT * FROM words WHERE id = ?').get(Number(editId));
          if (row) editWord = hydrateWord(row);
        } else if (prefill) {
          const isHan = /\p{Script=Han}/u.test(prefill);
          editWord = {
            id: '',
            slug: '',
            hanzi: isHan ? prefill : '',
            pinyin: '',
            ru: isHan ? '' : prefill,
            hsk: 1,
            pos: 'слово',
            examples: [],
            notes: '',
            verified: 1,
            published: 1,
          };
        }

        const articles = getArticles(db, { onlyPublished: false });
        let editArticle = null;
        const editArtId = url.searchParams.get('editArticle');
        if (editArtId) {
          editArticle = articles.find((a) => a.id === Number(editArtId)) || null;
        }

        sendHtml(
          res,
          200,
          renderAdminPanel({
            tab,
            username: getAdminUsername(db),
            dashboard,
            emptySearches,
            words,
            wordSearch,
            editWord,
            articles,
            editArticle,
            daily: getDailyHanzi(db),
            settings: getSettings(db),
            flash,
            error,
          }),
        );
        return;
      }

      // Public SSR pages
      if (req.method === 'GET' && pathname === '/') {
        recordPageview(db, '/');
        const settings = getSettings(db);
        const stats = getPublicStats(db);
        const daily = getDailyHanzi(db);
        const articles = getArticles(db, { onlyPublished: true }).slice(0, 3);
        const { words: featuredWords } = getPublishedWords(db, { hsk: 1, limit: 12 });
        const popularWords = POPULAR_SLUGS.map((s) => getWordBySlug(db, s)).filter(Boolean);
        const resolvedDecks = PUBLIC_DECKS.map((d) => ({
          ...d,
          words: d.wordSlugs.map((s) => getWordBySlug(db, s)).filter(Boolean),
        }));
        sendHtml(res, 200, renderHomePage({ origin, settings, stats, daily, articles, featuredWords, popularWords, decks: resolvedDecks }));
        return;
      }

      if (req.method === 'GET' && pathname === '/search') {
        const q = (url.searchParams.get('q') || '').trim();
        recordPageview(db, '/search');
        const results = q ? searchPublicWords(db, q, { limit: 36, logEmpty: true }) : [];
        sendHtml(res, 200, renderSearchPage({ origin, query: q, results }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/dictionary' || pathname === '/dictionary/')) {
        const extra = url.searchParams.get('extra') === '1';
        const rawHsk = (url.searchParams.get('hsk') || '').trim();
        const hskParam = extra ? null : Number(rawHsk) || null;
        const q = (url.searchParams.get('q') || '').trim();
        const rawPage = url.searchParams.get('page');
        const page = rawPage === null ? 1 : (/^\d+$/.test(rawPage) ? Number(rawPage) : NaN);
        const notFound = () => sendHtml(res, 404, renderNotFoundPage({
          origin,
          title: 'Страница словаря не найдена',
          lead: 'Такой страницы нет. Выбери другую страницу или воспользуйся поиском по словарю.',
        }));
        if (!Number.isSafeInteger(page) || page < 1) {
          notFound();
          return;
        }
        if (!extra && [4, 5, 6].includes(hskParam)) {
          res.writeHead(301, { Location: dictionaryPageUrl({ extra: true, q, page }) });
          res.end();
          return;
        }

        let data;
        if (q) {
          const found = searchPublicWords(db, q, { limit: Number.MAX_SAFE_INTEGER, logEmpty: true, hsk: hskParam, extra });
          const baseData = getDictionaryPage(db, { hsk: hskParam, extra, page: 1, pageSize: DICTIONARY_PAGE_SIZE });
          data = {
            words: found.slice((page - 1) * DICTIONARY_PAGE_SIZE, page * DICTIONARY_PAGE_SIZE),
            total: found.length,
            totalPages: Math.max(1, Math.ceil(found.length / DICTIONARY_PAGE_SIZE)),
            page,
            pageSize: DICTIONARY_PAGE_SIZE,
            counts: baseData.counts,
          };
        } else {
          data = getDictionaryPage(db, { hsk: hskParam, extra, page, pageSize: DICTIONARY_PAGE_SIZE });
        }
        if (page > data.totalPages) {
          notFound();
          return;
        }
        recordPageview(db, '/dictionary/');
        const stats = { ...getPublicStats(db), ...data.counts, hsk12: data.counts.hsk1 + data.counts.hsk2 };
        sendHtml(res, 200, renderDictionaryIndex({
          origin, words: data.words, total: data.total, hsk: hskParam, extra, q, stats,
          page, totalPages: data.totalPages, pageSize: data.pageSize,
        }));
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/dictionary/')) {
        const slug = decodeURIComponent(pathname.slice('/dictionary/'.length)).replace(/\/$/, '');
        const word = getWordBySlug(db, slug);
        if (!word || !word.published) {
          sendHtml(res, 404, renderNotFoundPage({ origin, title: 'Слово не найдено', lead: 'Такой карточки нет в открытом словаре. Попробуй поиск или открой список слов.' }));
          return;
        }
        recordPageview(db, `/dictionary/${word.slug}`);
        const related = getPublishedWords(db, { hsk: word.hsk, limit: 80 }).words
          .filter((w) => w.id !== word.id)
          .slice(0, 6);
        const runtime = getRuntimeLexicon(db);
        sendHtml(res, 200, renderWordPage({
          origin,
          word,
          related,
          breakdown: characterBreakdown(word, runtime.graph),
          connected: relatedByCharacter(word, runtime.graph, { limit: 8 }),
        }));
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/shared/') && pathname.endsWith('.js')) {
        const name = pathname.slice('/shared/'.length);
        if (/^[a-z0-9._-]+\.js$/i.test(name)) {
          const sharedFile = path.resolve(__dirname, '../shared', name);
          if (sharedFile.startsWith(path.resolve(__dirname, '../shared')) && fs.existsSync(sharedFile)) {
            res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
            fs.createReadStream(sharedFile).pipe(res);
            return;
          }
        }
      }

      if (req.method === 'GET' && (pathname === '/marathon' || pathname === '/marathon/')) {
        recordPageview(db, '/marathon/');
        const rawLvl = Number(url.searchParams.get('level'));
        const challengeLevel = Number.isInteger(rawLvl) && rawLvl >= 1 && rawLvl <= 10 ? rawLvl : null;
        const rawScore = Number(url.searchParams.get('score'));
        const rawTotal = Number(url.searchParams.get('total'));
        const { words } = getPublishedWords(db, { limit: 10000 });
        sendHtml(res, 200, renderMarathonPage({
          origin,
          words,
          challengeLevel,
          challengeScore: Number.isFinite(rawScore) && rawScore > 0 ? Math.round(rawScore) : null,
          challengeTotal: Number.isFinite(rawTotal) && rawTotal > 0 ? Math.round(rawTotal) : null,
        }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/tools' || pathname === '/tools/')) {
        recordPageview(db, '/tools/');
        sendHtml(res, 200, renderToolsHub({ origin }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/tools/worksheets' || pathname === '/tools/worksheets/')) {
        recordPageview(db, '/tools/worksheets/');
        const initialWords = url.searchParams.get('words') || '你好 谢谢 茶';
        const settings = getSettings(db);
        const qrSvg = await getQrSvg(settings.app_tg_url || 'https://t.me/Laosha_cn_bot/app');
        sendHtml(res, 200, renderWorksheetsTool({ origin, initialWords, qrSvg }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/tools/pinyin' || pathname === '/tools/pinyin/')) {
        recordPageview(db, '/tools/pinyin/');
        const initialText = url.searchParams.get('text') || url.searchParams.get('q') || '';
        sendHtml(res, 200, renderPinyinTool({ origin, initialText }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/tools/level-test' || pathname === '/tools/level-test/')) {
        recordPageview(db, '/tools/level-test/');
        sendHtml(res, 200, renderLevelTestTool({ origin }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/hsk' || pathname === '/hsk/')) {
        recordPageview(db, '/hsk/');
        const stats = getPublicStats(db);
        const hsk1Sample = getPublishedWords(db, { hsk: 1, limit: 8 }).words;
        const hsk2Sample = getPublishedWords(db, { hsk: 2, limit: 8 }).words;
        const hsk3Sample = getPublishedWords(db, { hsk: 3, limit: 8 }).words;
        sendHtml(res, 200, renderHskPage({ origin, stats, hsk1Sample, hsk2Sample, hsk3Sample }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/decks' || pathname === '/decks/')) {
        recordPageview(db, '/decks/');
        const decks = PUBLIC_DECKS.map((d) => ({
          ...d,
          words: d.wordSlugs.map((s) => getWordBySlug(db, s)).filter(Boolean),
        }));
        sendHtml(res, 200, renderDecksPage({ origin, decks }));
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/decks/')) {
        const slug = decodeURIComponent(pathname.slice('/decks/'.length)).replace(/\/$/, '');
        const found = PUBLIC_DECKS.find((d) => d.slug === slug);
        if (!found) {
          sendHtml(res, 404, renderNotFoundPage({ origin, title: 'Набор не найден', lead: 'Такого набора нет. Открой список готовых колод и выбери другую тему.' }));
          return;
        }
        recordPageview(db, `/decks/${found.slug}/`);
        const deck = {
          ...found,
          words: found.wordSlugs.map((s) => getWordBySlug(db, s)).filter(Boolean),
        };
        const otherDecks = PUBLIC_DECKS.filter((d) => d.slug !== found.slug);
        sendHtml(res, 200, renderDeckDetailPage({ origin, deck, otherDecks }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/reading' || pathname === '/reading/')) {
        recordPageview(db, '/reading/');
        sendHtml(res, 200, renderReadingIndex({ origin }));
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/reading/')) {
        const slug = decodeURIComponent(pathname.slice('/reading/'.length)).replace(/\/$/, '');
        const story = readings.find((r) => r.slug === slug);
        if (!story) {
          sendHtml(res, 404, renderNotFoundPage({ origin, title: 'Текст не найден', lead: 'Такого текста нет в разделе чтения. Вернись к списку коротких историй.' }));
          return;
        }
        recordPageview(db, `/reading/${story.slug}/`);
        const runtime = getRuntimeLexicon(db);
        sendHtml(res, 200, renderReadingStory({
          origin,
          story,
          annotate: (text) => annotateHanziRuns(text, runtime.index),
        }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/journal' || pathname === '/journal/')) {
        recordPageview(db, '/journal/');
        const articles = getArticles(db, { onlyPublished: true });
        sendHtml(res, 200, renderJournalIndex({ origin, articles }));
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/journal/')) {
        const slug = decodeURIComponent(pathname.slice('/journal/'.length)).replace(/\/$/, '');
        const article = getArticleBySlug(db, slug);
        if (!article) {
          sendHtml(res, 404, renderNotFoundPage({ origin, title: 'Статья не найдена', lead: 'Такой статьи нет в журнале. Открой список разборов и выбери другую тему.' }));
          return;
        }
        recordPageview(db, `/journal/${article.slug}`);
        const otherArticles = getArticles(db, { onlyPublished: true }).filter((a) => a.slug !== article.slug);
        const runtime = getRuntimeLexicon(db);
        sendHtml(res, 200, renderArticlePage({
          origin,
          article,
          otherArticles,
          annotate: (text) => annotateHanziRuns(text, runtime.index),
        }));
        return;
      }

      if (req.method === 'GET' && (pathname === '/saved' || pathname === '/saved/')) {
        recordPageview(db, '/saved/');
        sendHtml(res, 200, renderSavedPage({ origin }));
        return;
      }

      sendHtml(res, 404, renderNotFoundPage({ origin, title: 'Страница не найдена', lead: 'Такой страницы нет. Проверь адрес или вернись на главную.' }));
    } catch (err) {
      console.error('Server error:', err);
      sendText(res, 500, 'Внутренняя ошибка сервера');
    }
  });

  return { server, db };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 3080;
  process.on('unhandledRejection', (reason) => {
    console.error('unhandledRejection:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('uncaughtException:', err);
    // State may be inconsistent: exit so the platform restarts a clean process.
    process.exit(1);
  });

  const bootStarted = Date.now();
  const { server } = createAppServer();
  // Drop clients that stall while sending headers/body, so sockets cannot pile up.
  server.headersTimeout = 15_000;
  server.requestTimeout = 30_000;
  server.keepAliveTimeout = 5_000;
  server.timeout = 30_000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Laosha Site listening on http://0.0.0.0:${port} (boot ${Date.now() - bootStarted}ms)`);
  });

  // Event-loop watchdog. A worker thread stays alive even if the main thread is
  // blocked by synchronous work or stalled disk I/O. If the main loop stops
  // beating for WATCHDOG_STALL_MS, exit so Amvera restarts the container.
  try {
    const { Worker } = await import('node:worker_threads');
    const stallMs = Number(process.env.WATCHDOG_STALL_MS) || 45_000;
    const sab = new SharedArrayBuffer(8);
    const beat = new BigInt64Array(sab);
    Atomics.store(beat, 0, BigInt(Date.now()));
    const timer = setInterval(() => {
      Atomics.store(beat, 0, BigInt(Date.now()));
    }, 1000);
    timer.unref();
    const worker = new Worker(
      `
      const { workerData } = require('node:worker_threads');
      const beat = new BigInt64Array(workerData.sab);
      setInterval(() => {
        const last = Number(Atomics.load(beat, 0));
        const lag = Date.now() - last;
        if (lag > workerData.stallMs) {
          console.error('watchdog: event loop blocked for ' + lag + 'ms, exiting for restart');
          // process.exit() inside a worker only stops the worker, so kill the whole process.
          process.kill(process.pid, 'SIGKILL');
        }
      }, 2000);
      `,
      { eval: true, workerData: { sab, stallMs } },
    );
    worker.unref();
  } catch (err) {
    console.error('watchdog failed to start:', err);
  }
}
