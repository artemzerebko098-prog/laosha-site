(() => {
  const STORE_KEY = 'laosha.savedWords.v1';

  function readSaved() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      const current = Array.isArray(raw) ? raw.filter((w) => w && w.hanzi) : [];
      if (current.length) return current;
      const legacy = JSON.parse(localStorage.getItem('laosha.reading.v1') || '[]');
      return Array.isArray(legacy) ? legacy.filter((w) => w && w.hanzi) : [];
    } catch {
      return [];
    }
  }

  function writeSaved(list) {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(list.slice(0, 200)));
    } catch {}
    try {
      window.dispatchEvent(new Event('laosha-saved-words'));
    } catch {}
  }

  function keepWord(word) {
    if (!word || !word.hanzi) return readSaved();
    const list = readSaved().filter((w) => w.hanzi !== word.hanzi);
    list.unshift({
      hanzi: word.hanzi,
      pinyin: word.pinyin || '',
      ru: word.ru || '',
      slug: word.slug || '',
    });
    writeSaved(list);
    return list;
  }

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  window.laoshaSavedWords = { read: readSaved, write: writeSaved, keep: keepWord };

  function closePop() {
    document.querySelectorAll('.zh-pop').forEach((el) => el.remove());
  }

  function openPopover(anchor, data) {
    closePop();
    const pop = document.createElement('div');
    pop.className = 'zh-pop';
    pop.setAttribute('role', 'dialog');
    const dict = data.slug
      ? `<a href="/dictionary/${encodeURIComponent(data.slug)}">Карточка слова</a>`
      : '';
    const app = `/go/web?startapp=${encodeURIComponent(data.slug ? 'word_' + data.slug : 'custom')}&word=${encodeURIComponent(data.hanzi)}&pinyin=${encodeURIComponent(data.pinyin || '')}&ru=${encodeURIComponent(data.ru || '')}&slug=${encodeURIComponent(data.slug || '')}&from=tap-word`;
    pop.innerHTML =
      '<div class="zh-pop-hanzi zh">' + esc(data.hanzi) + '</div>' +
      '<div class="zh-pop-py">' + esc(data.pinyin || '') + '</div>' +
      '<div class="zh-pop-ru">' + esc(data.ru || '') + '</div>' +
      '<div class="zh-pop-actions">' +
      '<button type="button" class="btn-audio" data-speak="' + esc(data.hanzi) + '">▶</button>' +
      dict +
      '<button type="button" data-keep-word data-zh="' + esc(data.hanzi) + '" data-py="' + esc(data.pinyin || '') + '" data-ru="' + esc(data.ru || '') + '" data-slug="' + esc(data.slug || '') + '">Сохранить</button>' +
      '<a href="' + app + '" target="_blank" rel="noopener">Учить</a>' +
      '</div>';
    document.body.appendChild(pop);
    const rect = anchor.getBoundingClientRect();
    const top = window.scrollY + rect.bottom + 8;
    let left = window.scrollX + rect.left;
    pop.style.top = top + 'px';
    pop.style.left = Math.max(8, Math.min(left, window.scrollX + document.documentElement.clientWidth - pop.offsetWidth - 8)) + 'px';
  }

  document.addEventListener('click', (e) => {
    const keepBtn = e.target.closest('[data-keep-word]');
    if (keepBtn) {
      e.preventDefault();
      keepWord({
        hanzi: keepBtn.getAttribute('data-zh'),
        pinyin: keepBtn.getAttribute('data-py'),
        ru: keepBtn.getAttribute('data-ru'),
        slug: keepBtn.getAttribute('data-slug'),
      });
      keepBtn.textContent = 'Сохранено';
      return;
    }

    const tap = e.target.closest('.zh-tap');
    if (tap) {
      e.preventDefault();
      openPopover(tap, {
        hanzi: tap.getAttribute('data-zh') || tap.textContent,
        pinyin: tap.getAttribute('data-py') || '',
        ru: tap.getAttribute('data-ru') || '',
        slug: tap.getAttribute('data-slug') || '',
      });
      return;
    }

    if (!e.target.closest('.zh-pop')) closePop();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closePop();
  });

  const QUIZ_PROGRESS_KEY = 'laosha.savedQuiz.v1';
  const QUIZ_LAST_SET_KEY = 'laosha.savedQuiz.lastSet.v1';
  const LEARNED_STREAK = 3;
  const LEARNED_RECENT_MS = 48 * 60 * 60 * 1000;

  function readQuizProgress() {
    try {
      const raw = JSON.parse(localStorage.getItem(QUIZ_PROGRESS_KEY) || '{}');
      return raw && typeof raw === 'object' ? raw : {};
    } catch {
      return {};
    }
  }

  function writeQuizProgress(progress) {
    try { localStorage.setItem(QUIZ_PROGRESS_KEY, JSON.stringify(progress || {})); } catch {}
  }

  function readLastQuizSet() {
    try {
      const raw = JSON.parse(localStorage.getItem(QUIZ_LAST_SET_KEY) || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function writeLastQuizSet(words) {
    try { localStorage.setItem(QUIZ_LAST_SET_KEY, JSON.stringify((words || []).map((w) => w.hanzi))); } catch {}
  }

  function shuffle(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function selectSpacedQuizWords(words, progress, previousSet) {
    const pool = (words || []).filter((w) => w && w.hanzi && w.ru);
    if (pool.length < 2) return [];
    const now = Date.now();
    const want = Math.min(5, pool.length);
    const scored = pool.map((word) => {
      const row = progress[word.hanzi] || {};
      const mistakes = Math.max(0, Number(row.mistakes) || 0);
      const lastReviewed = Math.max(0, Number(row.lastReviewed) || 0);
      const streak = Math.max(0, Number(row.streak) || 0);
      const learned = streak >= LEARNED_STREAK && lastReviewed > 0 && now - lastReviewed < LEARNED_RECENT_MS;
      const recency = !lastReviewed ? 8 : Math.min(10, Math.max(0, (now - lastReviewed) / 36e5) / 6);
      const recentBoost = lastReviewed && now - lastReviewed < 7 * 24 * 36e5 ? 2 : 1;
      const score = mistakes * 5 * recentBoost + recency + Math.random() * 0.35;
      return { word, learned, score };
    });
    const active = scored.filter((row) => !row.learned);
    const source = active.length >= Math.min(2, want) && active.length >= Math.min(want, pool.length) ? active : scored;
    source.sort((a, b) => b.score - a.score);
    let picked = source.slice(0, want).map((row) => row.word);
    const prev = (previousSet || []).map((item) => (typeof item === 'string' ? item : item.hanzi)).filter(Boolean).sort().join('\u0001');
    const nowSet = picked.map((w) => w.hanzi).slice().sort().join('\u0001');
    if (prev && prev === nowSet && pool.length > want) {
      const pickedKeys = new Set(picked.map((w) => w.hanzi));
      const replacement = source.find((row) => !pickedKeys.has(row.word.hanzi)) || scored.find((row) => !pickedKeys.has(row.word.hanzi));
      if (replacement) picked = picked.slice(0, -1).concat(replacement.word);
    }
    return shuffle(picked);
  }

  function applyQuizAnswer(progress, hanzi, correct) {
    const next = { ...(progress || {}) };
    const prev = next[hanzi] || { mistakes: 0, lastReviewed: 0, streak: 0 };
    next[hanzi] = {
      mistakes: correct ? (Number(prev.mistakes) || 0) : (Number(prev.mistakes) || 0) + 1,
      lastReviewed: Date.now(),
      streak: correct ? (Number(prev.streak) || 0) + 1 : 0,
    };
    return next;
  }

  function buildQuiz(words, box, forcedTargets) {
    const pool = (words || []).filter((w) => w.hanzi && w.ru);
    if (pool.length < 2) {
      box.hidden = false;
      box.innerHTML = '<p class="muted">Для квиза нужно хотя бы два слова с переводом.</p>';
      return;
    }
    const progress = readQuizProgress();
    const targets = forcedTargets && forcedTargets.length
      ? forcedTargets.filter((w) => w.hanzi && w.ru)
      : selectSpacedQuizWords(pool, progress, readLastQuizSet());
    writeLastQuizSet(targets);
    const questions = targets.map((target) => {
      const others = shuffle(pool.filter((w) => w.hanzi !== target.hanzi)).slice(0, 2);
      const options = shuffle([target, ...others]);
      return { target, options };
    });
    let idx = 0;
    let score = 0;
    const mistakes = [];
    const render = () => {
      if (idx >= questions.length) {
        const retry = mistakes.length
          ? '<button type="button" class="btn btn-outline btn-sm" data-quiz-retry>Повторить ошибки</button>'
          : '';
        box.innerHTML =
          '<p>Готово: ' + score + ' из ' + questions.length + '.</p>' +
          (mistakes.length ? '<p class="muted">Ошибки: ' + mistakes.map((w) => esc(w.hanzi)).join(', ') + '.</p>' : '<p class="muted">Все ответы верные.</p>') +
          '<div class="tool-actions">' + retry +
          '<button type="button" class="btn btn-primary btn-sm" data-quiz-again>Ещё квиз</button></div>';
        const retryBtn = box.querySelector('[data-quiz-retry]');
        if (retryBtn) retryBtn.addEventListener('click', () => buildQuiz(pool, box, mistakes));
        const againBtn = box.querySelector('[data-quiz-again]');
        if (againBtn) againBtn.addEventListener('click', () => buildQuiz(pool, box));
        return;
      }
      const q = questions[idx];
      box.innerHTML =
        '<p class="muted">Вопрос ' + (idx + 1) + ' из ' + questions.length + '</p>' +
        '<div class="zh quiz-big-zh">' + esc(q.target.hanzi) + '</div>' +
        '<div class="daily-options">' +
        q.options.map((opt, i) => '<button type="button" class="daily-opt" data-quiz-opt="' + i + '">' + esc(String(opt.ru).split(/[;,]/)[0]) + '</button>').join('') +
        '</div>';
      box.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chosen = q.options[Number(btn.getAttribute('data-quiz-opt'))];
          const correct = chosen.hanzi === q.target.hanzi;
          if (correct) score += 1;
          else mistakes.push(q.target);
          writeQuizProgress(applyQuizAnswer(readQuizProgress(), q.target.hanzi, correct));
          idx += 1;
          render();
        });
      });
    };
    box.hidden = false;
    render();
  }

  window.laoshaStartQuiz = buildQuiz;

  const quizBtn = document.querySelector('[data-article-quiz]');
  const quizBox = document.querySelector('[data-article-quiz-box]');
  const wordsEl = document.querySelector('[data-article-words]');
  if (quizBtn && quizBox && wordsEl) {
    quizBtn.addEventListener('click', () => {
      let words = [];
      try { words = JSON.parse(wordsEl.textContent || '[]'); } catch {}
      buildQuiz(words, quizBox);
    });
  }
})();
