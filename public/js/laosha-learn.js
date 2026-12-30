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

  function buildQuiz(words, box) {
    const pool = (words || []).filter((w) => w.hanzi && w.ru);
    if (pool.length < 2) {
      box.hidden = false;
      box.innerHTML = '<p class="muted">Для квиза нужно хотя бы два слова с переводом.</p>';
      return;
    }
    const questions = pool.slice(0, Math.min(5, pool.length)).map((target) => {
      const others = pool.filter((w) => w.hanzi !== target.hanzi).slice(0, 2);
      const options = [target, ...others].sort(() => Math.random() - 0.5);
      return { target, options };
    });
    let idx = 0;
    let score = 0;
    const render = () => {
      if (idx >= questions.length) {
        box.innerHTML = '<p>Готово: ' + score + ' из ' + questions.length + '.</p>';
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
          if (chosen.hanzi === q.target.hanzi) score += 1;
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
