(() => {
  const root = document.querySelector('[data-saved-app]');
  if (!root || !window.laoshaSavedWords) return;

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function render() {
    const words = window.laoshaSavedWords.read();
    if (!words.length) {
      root.innerHTML = '<p class="muted">Пока пусто. Сохрани слово из статьи или карточки словаря — оно появится здесь.</p>';
      return;
    }
    const hanzi = words.map((w) => w.hanzi).join(' ');
    root.innerHTML =
      '<ul class="article-word-list">' +
      words.map((w) =>
        '<li>' +
        '<button type="button" class="btn-audio" data-speak="' + esc(w.hanzi) + '">▶</button>' +
        '<span class="zh">' + esc(w.hanzi) + '</span>' +
        '<span>' + esc(w.pinyin) + '</span>' +
        '<span>' + esc(w.ru) + '</span>' +
        (w.slug ? '<a href="/dictionary/' + encodeURIComponent(w.slug) + '">карточка</a>' : '') +
        '<button type="button" class="btn btn-outline btn-sm" data-drop="' + esc(w.hanzi) + '">Убрать</button>' +
        '</li>'
      ).join('') +
      '</ul>' +
      '<div class="tool-actions">' +
      '<a class="btn btn-outline" href="/tools/worksheets/?words=' + encodeURIComponent(hanzi) + '">Прописи из списка</a>' +
      '<button type="button" class="btn btn-outline" id="saved-quiz-btn">Короткий квиз</button>' +
      '</div>' +
      '<div class="article-quiz" id="saved-quiz" hidden></div>' +
      '<p class="muted">В тренажёр сейчас можно отправить одно слово. Целый список приложение пока не принимает.</p>';

    root.querySelectorAll('[data-drop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = window.laoshaSavedWords.read().filter((w) => w.hanzi !== btn.getAttribute('data-drop'));
        window.laoshaSavedWords.write(next);
        render();
      });
    });
    const quizBtn = document.getElementById('saved-quiz-btn');
    const quizBox = document.getElementById('saved-quiz');
    if (quizBtn && quizBox && window.laoshaStartQuiz) {
      quizBtn.addEventListener('click', () => window.laoshaStartQuiz(words, quizBox));
    }
  }

  const addForm = document.querySelector('[data-saved-add]');
  const addInput = document.getElementById('saved-add-input');
  const addStatus = document.querySelector('[data-saved-add-status]');

  function showAddStatus(text) {
    if (!addStatus) return;
    addStatus.hidden = !text;
    addStatus.textContent = text || '';
  }

  if (addForm && addInput) {
    addForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const raw = addInput.value.trim();
      if (!raw) {
        showAddStatus('Введи иероглифы, пиньинь или русское слово.');
        return;
      }
      showAddStatus('Распознаём слова…');
      try {
        const res = await fetch('/api/public/recognize?text=' + encodeURIComponent(raw));
        const data = await res.json();
        const words = (data.words || []).filter((w) => w && w.hanzi);
        if (!words.length) {
          const unknown = (data.unrecognized || []).join(', ');
          showAddStatus(unknown
            ? 'Не распознали: ' + unknown + '. Попробуй иероглифы, пиньинь или русское слово.'
            : 'Не получилось разобрать этот ввод. Попробуй иероглифы, пиньинь или русское слово.');
          return;
        }
        words.forEach((w) => window.laoshaSavedWords.keep(w));
        addInput.value = '';
        const extra = [];
        if (data.unrecognized && data.unrecognized.length) extra.push('Не распознали: ' + data.unrecognized.join(', ') + '.');
        if (data.ambiguous && data.ambiguous.length) extra.push('Для части ввода есть несколько вариантов — уточни написание.');
        showAddStatus(extra.join(' ') || 'Добавили в список.');
        render();
      } catch {
        showAddStatus('Не удалось разобрать текст. Попробуй ещё раз.');
      }
    });
  }

  window.addEventListener('laosha-saved-words', render);
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === 'laosha.savedWords.v1' || e.key === 'laosha.reading.v1') render();
  });

  render();
})();
