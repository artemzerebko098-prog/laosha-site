/**
 * Short multiple-choice quiz builder.
 * Reused by journal articles, saved words, marathon review,
 * and later by a leveled reader. No DOM here.
 */

export const QUIZ_PROGRESS_KEY = 'laosha.savedQuiz.v1';
export const QUIZ_LAST_SET_KEY = 'laosha.savedQuiz.lastSet.v1';
export const LEARNED_STREAK = 3;
export const LEARNED_RECENT_MS = 48 * 60 * 60 * 1000;

function shuffle(list, rng = Math.random) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function shortRu(ru) {
  return String(ru || '').split(/[;,]/)[0].trim();
}

function wordKey(word) {
  return String(word && word.hanzi || '').trim();
}

function progressOf(progress, hanzi) {
  const row = progress && progress[hanzi];
  if (!row || typeof row !== 'object') {
    return { mistakes: 0, lastReviewed: 0, streak: 0 };
  }
  return {
    mistakes: Math.max(0, Number(row.mistakes) || 0),
    lastReviewed: Math.max(0, Number(row.lastReviewed) || 0),
    streak: Math.max(0, Number(row.streak) || 0),
  };
}

export function isLearnedWord(progressRow, now = Date.now()) {
  const row = progressRow || {};
  const streak = Math.max(0, Number(row.streak) || 0);
  const lastReviewed = Math.max(0, Number(row.lastReviewed) || 0);
  return streak >= LEARNED_STREAK && lastReviewed > 0 && now - lastReviewed < LEARNED_RECENT_MS;
}

function recencyWeight(lastReviewed, now) {
  if (!lastReviewed) return 8;
  const ageHours = Math.max(0, (now - lastReviewed) / 36e5);
  return Math.min(10, ageHours / 6);
}

function mistakeWeight(mistakes, lastReviewed, now) {
  if (!mistakes) return 0;
  const recentBoost = lastReviewed && now - lastReviewed < 7 * 24 * 36e5 ? 2 : 1;
  return mistakes * 5 * recentBoost;
}

function sameSet(a, b) {
  if (!a.length || a.length !== b.length) return false;
  const left = a.map(wordKey).slice().sort().join('\u0001');
  const right = b.map(wordKey).slice().sort().join('\u0001');
  return left === right;
}

export function selectSpacedQuizWords(words, progress = {}, {
  size = 5,
  now = Date.now(),
  rng = Math.random,
  previousSet = [],
} = {}) {
  const pool = (words || []).filter((w) => w && w.hanzi && w.ru);
  if (pool.length < 2) return [];

  const want = Math.min(size, pool.length);
  const scored = pool.map((word) => {
    const stats = progressOf(progress, word.hanzi);
    const learned = isLearnedWord(stats, now);
    const score =
      mistakeWeight(stats.mistakes, stats.lastReviewed, now) +
      recencyWeight(stats.lastReviewed, now) +
      rng() * 0.35;
    return { word, stats, learned, score };
  });

  const active = scored.filter((row) => !row.learned);
  const source = active.length >= Math.min(2, want) && active.length >= Math.min(want, pool.length)
    ? active
    : scored;
  const fallback = source.length >= 2 ? source : scored;

  fallback.sort((a, b) => b.score - a.score || a.word.hanzi.localeCompare(b.word.hanzi, 'zh'));
  let picked = fallback.slice(0, want).map((row) => row.word);

  if (sameSet(picked, previousSet) && pool.length > want) {
    const pickedKeys = new Set(picked.map(wordKey));
    const replacement = fallback.find((row) => !pickedKeys.has(wordKey(row.word)))
      || scored.find((row) => !pickedKeys.has(wordKey(row.word)));
    if (replacement) {
      picked = picked.slice(0, -1).concat(replacement.word);
    }
  }

  return shuffle(picked, rng);
}

export function applyQuizAnswer(progress, hanzi, correct, now = Date.now()) {
  const next = { ...(progress || {}) };
  const key = String(hanzi || '').trim();
  if (!key) return next;
  const prev = progressOf(next, key);
  next[key] = {
    mistakes: correct ? prev.mistakes : prev.mistakes + 1,
    lastReviewed: now,
    streak: correct ? prev.streak + 1 : 0,
  };
  return next;
}

export function buildShortQuiz(words, { size = 5, rng = Math.random, selected = null } = {}) {
  const pool = (words || [])
    .filter((w) => w && w.hanzi && w.ru)
    .map((w) => ({
      hanzi: w.hanzi,
      pinyin: w.pinyin || '',
      ru: w.ru,
      shortRu: shortRu(w.ru),
      slug: w.slug || '',
    }));
  if (pool.length < 2) return [];

  const targets = (selected && selected.length
    ? selected.filter((w) => w && w.hanzi && w.ru).map((w) => ({
        hanzi: w.hanzi,
        pinyin: w.pinyin || '',
        ru: w.ru,
        shortRu: shortRu(w.ru),
        slug: w.slug || '',
      }))
    : shuffle(pool, rng).slice(0, Math.min(size, pool.length)));

  return targets.map((target) => {
    const distractors = shuffle(
      pool.filter((w) => w.hanzi !== target.hanzi && w.shortRu !== target.shortRu),
      rng,
    ).slice(0, 2);
    const options = shuffle(
      [
        { text: target.shortRu, correct: true },
        ...distractors.map((d) => ({ text: d.shortRu, correct: false })),
      ],
      rng,
    );
    return {
      hanzi: target.hanzi,
      pinyin: target.pinyin,
      ru: target.ru,
      slug: target.slug,
      prompt: 'Что значит это слово?',
      options,
    };
  });
}

export { shuffle as shuffleQuizList };
