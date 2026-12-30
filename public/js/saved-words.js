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

  render();
})();
