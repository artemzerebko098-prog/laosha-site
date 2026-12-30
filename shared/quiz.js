/**
 * Short multiple-choice quiz builder.
 * Reused by journal articles, saved words, marathon review,
 * and later by a leveled reader. No DOM here.
 */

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

export function buildShortQuiz(words, { size = 5, rng = Math.random } = {}) {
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

  const targets = shuffle(pool, rng).slice(0, Math.min(size, pool.length));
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
