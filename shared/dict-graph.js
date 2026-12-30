/**
 * Cheap connected-dictionary helpers: character breakdown + related cards.
 * Index is rebuilt only when the published-word stamp changes.
 */
import { pinyinPerCharacter, plainPinyin } from './pinyin.js';
import { glossForChar } from '../data/char-glosses.js';

const HAN_RE = /\p{Script=Han}/u;

export function buildDictGraph(words) {
  const byChar = new Map();
  const byHanzi = new Map();
  for (const word of words || []) {
    if (!word || !word.published || !word.hanzi) continue;
    byHanzi.set(word.hanzi, word);
    const chars = [...word.hanzi].filter((ch) => HAN_RE.test(ch));
    const seen = new Set();
    for (const ch of chars) {
      if (seen.has(ch)) continue;
      seen.add(ch);
      const list = byChar.get(ch) || [];
      list.push(word);
      byChar.set(ch, list);
    }
  }
  return { byChar, byHanzi };
}

function syllablePlain(py) {
  return plainPinyin(py);
}

export function characterBreakdown(word, graph) {
  const chars = [...String(word.hanzi || '')].filter((ch) => HAN_RE.test(ch));
  if (chars.length < 2) return [];
  const perChar = pinyinPerCharacter(word.hanzi, word.pinyin);
  return chars.map((ch, idx) => {
    const py = perChar ? perChar[idx] : '';
    const card = graph.byHanzi.get(ch);
    const gloss = glossForChar(ch, syllablePlain(py));
    let ru = '';
    let pinyin = py || '';
    let slug = '';
    if (card && card.verified !== false) {
      const cardPlain = plainPinyin(card.pinyin);
      const sylPlain = syllablePlain(py);
      if (!sylPlain || !cardPlain || cardPlain === sylPlain) {
        ru = card.ru;
        pinyin = py || card.pinyin;
        slug = card.slug;
      }
    }
    if (!ru && gloss && gloss.ru) {
      ru = gloss.ru;
      pinyin = py || gloss.py || pinyin;
    }
    return {
      char: ch,
      pinyin,
      ru,
      slug,
      trustworthy: Boolean(ru),
    };
  }).filter((row) => row.trustworthy);
}

export function relatedByCharacter(word, graph, { limit = 8 } = {}) {
  const chars = [...String(word.hanzi || '')].filter((ch) => HAN_RE.test(ch));
  const scored = [];
  const seen = new Set([word.hanzi]);
  for (const ch of chars) {
    for (const other of graph.byChar.get(ch) || []) {
      if (!other.slug || seen.has(other.hanzi) || !other.published) continue;
      seen.add(other.hanzi);
      const shared = chars.filter((c) => other.hanzi.includes(c)).length;
      scored.push({ word: other, shared, hsk: other.hsk || 9, len: other.hanzi.length });
    }
  }
  scored.sort((a, b) => b.shared - a.shared || a.hsk - b.hsk || a.len - b.len || a.word.hanzi.localeCompare(b.word.hanzi, 'zh'));
  return scored.slice(0, limit).map((row) => row.word);
}
