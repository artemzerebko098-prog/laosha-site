/**
 * Shared word recognition for Laosha.
 * Understands hanzi, pinyin (marks or numbers) and Russian.
 * Safe to reuse later for a leveled reader: segment + lookup, no DOM.
 */
import { numberedToMarked, plainPinyin, splitPinyinSyllables, toneOfSyllable } from './pinyin.js';
import { RECOGNIZE_LEXICON } from '../data/recognize-lexicon.js';
import { WORKSHEET_LAYOUT } from './worksheet-layout.js';

const HAN_RE = /\p{Script=Han}/u;
const CYR_RE = /[а-яё]/i;
const LATIN_RE = /[a-züvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i;

export const RU_ALIASES = {
  кот: 'кошка',
  кота: 'кошка',
  коту: 'кошка',
  котом: 'кошка',
  коте: 'кошка',
  коты: 'кошка',
  котов: 'кошка',
  кошка: 'кошка',
  кошки: 'кошка',
  кошке: 'кошка',
  кошку: 'кошка',
  кошкой: 'кошка',
  кошек: 'кошка',
  мама: 'мама',
  мамы: 'мама',
  маме: 'мама',
  маму: 'мама',
  мамой: 'мама',
  папа: 'папа',
  папы: 'папа',
  чай: 'чай',
  чая: 'чай',
  чаю: 'чай',
  чаем: 'чай',
  вода: 'вода',
  воды: 'вода',
  воду: 'вода',
  водой: 'вода',
  кофе: 'кофе',
  привет: 'привет',
  банк: 'банк',
  банка: 'банк',
  банке: 'банк',
  музыку: 'музыка',
  музыки: 'музыка',
  мир: 'мир',
  мира: 'мир',
};

function hanLen(text) {
  return [...String(text || '')].filter((ch) => HAN_RE.test(ch)).length;
}

function firstGloss(ru) {
  return String(ru || '').split(/[;,]/)[0].trim();
}

function normalizeRu(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»"'?!.,;:()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function ruKeysOf(ru) {
  return String(ru || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .split(/[;,/()]+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

function toneSignature(pinyin) {
  return String(pinyin || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((syl) => toneOfSyllable(syl) || 0)
    .join('-');
}

function queryHasTone(raw) {
  const s = String(raw || '');
  if (/[1-5]/.test(s)) return true;
  return /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜńňǹ]/i.test(s);
}

function normalizeEntry(raw, source) {
  const hanzi = String(raw.hanzi || '').trim();
  const pinyin = String(raw.pinyin || '').trim();
  const ru = String(raw.ru || '').trim();
  if (!hanzi || !pinyin) return null;
  return {
    hanzi,
    pinyin,
    ru,
    slug: raw.slug || '',
    hsk: raw.hsk == null ? null : Number(raw.hsk),
    verified: raw.verified !== false && raw.verified !== 0,
    published: raw.published !== false && raw.published !== 0,
    source,
    plain: raw.plain || plainPinyin(pinyin),
    tones: toneSignature(pinyin),
  };
}

export function buildRecognizeIndex(dictionaryWords = [], lexicon = RECOGNIZE_LEXICON) {
  const byHanzi = new Map();
  const byPlain = new Map();
  const byRu = new Map();
  let maxHanziLen = 1;

  const add = (entry) => {
    if (!entry) return;
    const prev = byHanzi.get(entry.hanzi);
    if (!prev || (entry.source === 'dict' && prev.source !== 'dict')) {
      byHanzi.set(entry.hanzi, entry);
    }
    const list = byPlain.get(entry.plain) || [];
    if (!list.some((x) => x.hanzi === entry.hanzi && x.pinyin === entry.pinyin)) list.push(entry);
    byPlain.set(entry.plain, list);
    for (const key of ruKeysOf(entry.ru)) {
      const bucket = byRu.get(key) || [];
      if (!bucket.some((x) => x.hanzi === entry.hanzi)) bucket.push(entry);
      byRu.set(key, bucket);
    }
    const len = hanLen(entry.hanzi);
    if (len > maxHanziLen) maxHanziLen = len;
  };

  for (const row of lexicon) {
    const [hanzi, pinyin, ru] = row;
    add(normalizeEntry({ hanzi, pinyin, ru, verified: true, published: false }, 'lexicon'));
  }
  for (const word of dictionaryWords) {
    add(normalizeEntry(word, 'dict'));
  }

  const ruNeedles = [...byRu.keys()].sort((a, b) => b.length - a.length);
  const plainNeedles = [...byPlain.keys()].sort((a, b) => b.length - a.length);

  return { byHanzi, byPlain, byRu, ruNeedles, plainNeedles, maxHanziLen };
}

export function detectInputKind(text) {
  const s = String(text || '').trim();
  if (!s) return 'empty';
  const han = (s.match(/\p{Script=Han}/gu) || []).length;
  const cyr = (s.match(/[а-яё]/gi) || []).length;
  const lat = (s.match(/[a-z]/gi) || []).length;
  if (han && !cyr && lat < han) return 'zh';
  if (cyr && !han && !lat) return 'ru';
  if ((lat || /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/i.test(s)) && !han && !cyr) return 'pinyin';
  if (han || cyr || lat) return 'mixed';
  return 'unknown';
}

function tokenizeMixed(text) {
  const src = String(text || '');
  const tokens = [];
  let i = 0;
  const chars = [...src];
  while (i < chars.length) {
    const ch = chars[i];
    if (/[\s]+/u.test(ch) || ch === '\n' || ch === '\r' || ch === '\t') {
      i += 1;
      continue;
    }
    if (/[,，、;；|/]/u.test(ch)) {
      tokens.push({ kind: 'sep', text: ch });
      i += 1;
      continue;
    }
    if (HAN_RE.test(ch)) {
      let j = i + 1;
      while (j < chars.length && HAN_RE.test(chars[j])) j += 1;
      tokens.push({ kind: 'zh', text: chars.slice(i, j).join('') });
      i = j;
      continue;
    }
    if (CYR_RE.test(ch)) {
      let j = i + 1;
      while (j < chars.length && (CYR_RE.test(chars[j]) || chars[j] === '-')) j += 1;
      tokens.push({ kind: 'ru', text: chars.slice(i, j).join('') });
      i = j;
      continue;
    }
    if (LATIN_RE.test(ch) || /[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < chars.length && (LATIN_RE.test(chars[j]) || /[0-9üÜ:']/.test(chars[j]))) j += 1;
      tokens.push({ kind: 'pinyin', text: chars.slice(i, j).join('') });
      i = j;
      continue;
    }
    tokens.push({ kind: 'punct', text: ch });
    i += 1;
  }
  return tokens;
}

function mergePinyinPieces(tokens, index) {
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    if (tokens[i].kind !== 'pinyin') {
      out.push(tokens[i]);
      i += 1;
      continue;
    }
    const parts = [];
    let j = i;
    while (j < tokens.length && tokens[j].kind === 'pinyin') {
      parts.push(tokens[j].text);
      j += 1;
    }
    let k = 0;
    while (k < parts.length) {
      let best = 1;
      for (let len = parts.length - k; len >= 2; len -= 1) {
        const slice = parts.slice(k, k + len);
        const spaced = lookupPinyin(index, slice.join(' '));
        const joined = lookupPinyin(index, slice.join(''));
        if ((spaced.matches && spaced.matches.length) || (joined.matches && joined.matches.length)) {
          best = len;
          break;
        }
      }
      out.push({ kind: 'pinyin', text: parts.slice(k, k + best).join(' ') });
      k += best;
    }
    i = j;
  }
  return out;
}

function publicWord(entry, extra = {}) {
  if (!entry) return null;
  return {
    hanzi: entry.hanzi,
    pinyin: entry.pinyin,
    ru: entry.ru || '',
    slug: entry.source === 'dict' ? entry.slug : '',
    hsk: entry.source === 'dict' ? entry.hsk : null,
    source: entry.source,
    trustworthy: Boolean(entry.ru),
    ...extra,
  };
}

function lookupPinyin(index, raw) {
  const marked = numberedToMarked(raw) || raw;
  const plain = plainPinyin(marked);
  if (!plain) return { matches: [], ambiguous: false };
  const pool = index.byPlain.get(plain) || [];
  if (!pool.length) {
    // concatenated pinyin like nihao
    const greedy = greedyPinyin(index, plain);
    return greedy;
  }
  const toned = queryHasTone(raw) || queryHasTone(marked);
  if (toned) {
    const want = toneSignature(marked.includes(' ') ? marked : numberedToMarked(raw) || marked);
    const exact = pool.filter((e) => e.tones === want || toneSignature(e.pinyin) === want);
    if (exact.length === 1) return { matches: exact, ambiguous: false };
    if (exact.length > 1) return { matches: exact, ambiguous: true };
  }
  const uniqueHanzi = [];
  const seen = new Set();
  for (const e of pool) {
    if (seen.has(e.hanzi)) continue;
    seen.add(e.hanzi);
    uniqueHanzi.push(e);
  }
  return { matches: uniqueHanzi, ambiguous: uniqueHanzi.length > 1 };
}

function greedyPinyin(index, plain) {
  const parts = [];
  let i = 0;
  while (i < plain.length) {
    let hit = null;
    for (const needle of index.plainNeedles) {
      if (needle && plain.startsWith(needle, i)) {
        hit = needle;
        break;
      }
    }
    if (!hit) return { matches: [], ambiguous: false, leftover: plain.slice(i) };
    const pool = index.byPlain.get(hit) || [];
    parts.push(pool);
    i += hit.length;
  }
  if (parts.length === 1) {
    const unique = [];
    const seen = new Set();
    for (const e of parts[0]) {
      if (seen.has(e.hanzi)) continue;
      seen.add(e.hanzi);
      unique.push(e);
    }
    return { matches: unique, ambiguous: unique.length > 1 };
  }
  // multi-word concatenated pinyin: pick first candidate of each chunk if unique
  const words = [];
  let ambiguous = false;
  const candidates = [];
  for (const pool of parts) {
    const uniq = [];
    const seen = new Set();
    for (const e of pool) {
      if (seen.has(e.hanzi)) continue;
      seen.add(e.hanzi);
      uniq.push(e);
    }
    if (uniq.length !== 1) ambiguous = true;
    candidates.push(uniq);
    if (uniq[0]) words.push(uniq[0]);
  }
  return { matches: words, ambiguous, chunks: candidates };
}

function lookupRussian(index, raw) {
  const norm = normalizeRu(raw);
  if (!norm) return { matches: [], ambiguous: false };
  const alias = RU_ALIASES[norm] || RU_ALIASES[norm.replace(/ё/g, 'е')];
  const keys = [norm];
  if (alias && alias !== norm) keys.push(alias);
  const matches = [];
  const seen = new Set();
  for (const key of keys) {
    for (const entry of index.byRu.get(key) || []) {
      if (seen.has(entry.hanzi)) continue;
      seen.add(entry.hanzi);
      matches.push(entry);
    }
  }
  if (matches.length) return { matches, ambiguous: matches.length > 1 };
  // whole-phrase contains
  for (const needle of index.ruNeedles) {
    if (needle.length >= 3 && (norm === needle || norm.startsWith(needle + ' ') || norm.endsWith(' ' + needle))) {
      for (const entry of index.byRu.get(needle) || []) {
        if (seen.has(entry.hanzi)) continue;
        seen.add(entry.hanzi);
        matches.push(entry);
      }
    }
  }
  return { matches, ambiguous: matches.length > 1 };
}

export function segmentHanzi(text, index) {
  const chars = [...String(text || '')];
  const tokens = [];
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];
    if (!HAN_RE.test(ch)) {
      tokens.push({ type: 'punct', text: ch });
      i += 1;
      continue;
    }
    let matched = null;
    const limit = Math.min(index.maxHanziLen, chars.length - i);
    for (const source of ['dict', 'lexicon']) {
      for (let len = limit; len >= 1; len -= 1) {
        const slice = chars.slice(i, i + len).join('');
        const hit = index.byHanzi.get(slice);
        if (hit && hit.source === source && [...slice].every((c) => HAN_RE.test(c))) {
          matched = hit;
          break;
        }
      }
      if (matched) break;
    }
    if (matched) {
      tokens.push({
        type: 'word',
        ...publicWord(matched),
        unknown: false,
      });
      i += hanLen(matched.hanzi);
      continue;
    }
    tokens.push({
      type: 'unknown',
      hanzi: ch,
      pinyin: '',
      ru: '',
      slug: '',
      unknown: true,
      trustworthy: false,
    });
    i += 1;
  }
  return tokens;
}

function resolvePinyinToken(index, raw) {
  const found = lookupPinyin(index, raw);
  if (found.ambiguous && found.chunks) {
    return {
      input: raw,
      status: 'ambiguous',
      candidates: found.chunks.map((chunk) => chunk.map((e) => publicWord(e))),
      words: [],
    };
  }
  if (found.ambiguous) {
    return {
      input: raw,
      status: 'ambiguous',
      candidates: found.matches.map((e) => publicWord(e)),
      words: [],
    };
  }
  if (found.matches.length === 1) {
    return { input: raw, status: 'ok', words: [publicWord(found.matches[0])], candidates: [] };
  }
  if (found.matches.length > 1 && found.chunks) {
    return {
      input: raw,
      status: found.ambiguous ? 'ambiguous' : 'ok',
      words: found.ambiguous ? [] : found.matches.map((e) => publicWord(e)),
      candidates: found.chunks.map((chunk) => chunk.map((e) => publicWord(e))),
    };
  }
  return { input: raw, status: 'unknown', words: [], candidates: [] };
}

function resolveRussianToken(index, raw) {
  const found = lookupRussian(index, raw);
  if (!found.matches.length) return { input: raw, status: 'unknown', words: [], candidates: [] };
  if (found.matches.length > 1) {
    return {
      input: raw,
      status: 'choice',
      words: [],
      candidates: found.matches.map((e) => publicWord(e)),
    };
  }
  return { input: raw, status: 'ok', words: [publicWord(found.matches[0])], candidates: [] };
}

function resolveHanziToken(index, raw) {
  const tokens = segmentHanzi(raw, index).filter((t) => t.type !== 'punct');
  const words = [];
  const unknown = [];
  for (const tok of tokens) {
    if (tok.type === 'word') words.push(tok);
    else unknown.push(tok.hanzi);
  }
  return {
    input: raw,
    status: unknown.length && !words.length ? 'unknown' : unknown.length ? 'partial' : 'ok',
    words,
    unknown,
    candidates: [],
  };
}

export function recognizeText(text, index) {
  const raw = String(text || '').trim();
  const kind = detectInputKind(raw);
  if (!raw) {
    return { kind: 'empty', items: [], words: [], unrecognized: [], ambiguous: [], missingTranslation: [] };
  }

  if (kind === 'pinyin') {
    const whole = resolvePinyinToken(index, raw);
    if (whole.status === 'ok' && whole.words.length) {
      return {
        kind,
        items: [whole],
        words: whole.words,
        unrecognized: [],
        ambiguous: [],
        missingTranslation: whole.words.filter((w) => !w.ru).map((w) => w.hanzi),
      };
    }
  }

  const pieces = kind === 'zh' ? [{ kind: 'zh', text: raw }] : mergePinyinPieces(tokenizeMixed(raw), index);
  const items = [];
  const words = [];
  const unrecognized = [];
  const ambiguous = [];
  const missingTranslation = [];

  for (const piece of pieces) {
    if (piece.kind === 'punct' || piece.kind === 'sep') continue;
    let resolved;
    if (piece.kind === 'zh') resolved = resolveHanziToken(index, piece.text);
    else if (piece.kind === 'ru') resolved = resolveRussianToken(index, piece.text);
    else if (piece.kind === 'pinyin') resolved = resolvePinyinToken(index, piece.text);
    else resolved = { input: piece.text, status: 'unknown', words: [], candidates: [] };

    items.push(resolved);
    if (resolved.status === 'ambiguous' || resolved.status === 'choice') {
      ambiguous.push(resolved);
    } else if (resolved.status === 'unknown') {
      unrecognized.push(resolved.input);
    } else {
      for (const w of resolved.words || []) {
        words.push(w);
        if (!w.ru) missingTranslation.push(w.hanzi);
      }
      if (resolved.unknown && resolved.unknown.length) unrecognized.push(...resolved.unknown);
    }
  }

  return { kind, items, words, unrecognized, ambiguous, missingTranslation };
}

export function paginateWorksheetWords(words, rowsPerPage = WORKSHEET_LAYOUT.rowsPerPage) {
  const pages = [];
  let current = [];
  for (const word of words || []) {
    const chars = [...String(word.hanzi || '')].filter((ch) => HAN_RE.test(ch));
    if (!chars.length) continue;
    const rows = chars.map((ch, idx) => ({
      char: ch,
      py: idx === 0 ? word.pinyin || '' : '',
      ru: idx === 0 ? word.ru || '' : '',
      hanzi: word.hanzi,
    }));
    if (rows.length > rowsPerPage) {
      if (current.length) {
        pages.push(current);
        current = [];
      }
      for (let i = 0; i < rows.length; i += rowsPerPage) pages.push(rows.slice(i, i + rowsPerPage));
      continue;
    }
    if (current.length && current.length + rows.length > rowsPerPage) {
      pages.push(current);
      current = [];
    }
    current.push(...rows);
  }
  if (current.length) pages.push(current);
  return pages;
}

export function annotateHanziRuns(text, index) {
  const src = String(text || '');
  const chars = [...src];
  const out = [];
  let i = 0;
  while (i < chars.length) {
    if (!HAN_RE.test(chars[i])) {
      out.push({ type: 'text', text: chars[i] });
      i += 1;
      continue;
    }
    let j = i;
    while (j < chars.length && HAN_RE.test(chars[j])) j += 1;
    const run = chars.slice(i, j).join('');
    const tokens = segmentHanzi(run, index);
    for (const tok of tokens) {
      if (tok.type === 'word' && tok.trustworthy && tok.ru) {
        out.push({ type: 'word', ...tok });
      } else {
        out.push({ type: 'text', text: tok.hanzi || tok.text || '' });
      }
    }
    i = j;
  }
  return out;
}

export function firstGlossOf(ru) {
  return firstGloss(ru);
}

export function recognitionUserMessages(rec) {
  const notes = [];
  if (!rec || rec.kind === 'empty') return notes;
  for (const item of rec.items || []) {
    if (item.status === 'ambiguous' || item.status === 'choice') {
      notes.push('Для «' + item.input + '» есть несколько вариантов — выбери нужный.');
    }
  }
  if (rec.unrecognized && rec.unrecognized.length) {
    notes.push('Не распознали: ' + rec.unrecognized.join(', ') + '.');
  }
  if (rec.missingTranslation && rec.missingTranslation.length) {
    notes.push('Нет надёжного перевода: ' + rec.missingTranslation.join(', ') + '. Можно вписать свой.');
  }
  if (!notes.length && !(rec.words && rec.words.length) && rec.kind !== 'empty') {
    notes.push('Не получилось разобрать этот ввод. Попробуй иероглифы, пиньинь или русское слово.');
  }
  return notes;
}

export { queryHasTone, toneSignature, lookupPinyin, lookupRussian };
