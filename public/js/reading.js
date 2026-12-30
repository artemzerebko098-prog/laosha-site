(() => {
  const dataEl = document.querySelector('[data-reading-data]');
  const box = document.querySelector('[data-reading-quiz-box]');
  if (!dataEl || !box) return;

  let data = { words: [], questions: [] };
  try {
    data = JSON.parse(dataEl.textContent || '{}');
  } catch {
    return;
  }

  const questions = Array.isArray(data.questions) ? data.questions : [];
  if (!questions.length) {
    if (window.laoshaStartQuiz) window.laoshaStartQuiz(data.words || [], box);
    return;
  }

  let idx = 0;
  let score = 0;

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function render() {
    if (idx >= questions.length) {
      box.innerHTML = '<p>Готово: ' + score + ' из ' + questions.length + '.</p>';
      return;
    }
    const [prompt, correct, b, c, proof] = questions[idx];
    const options = [correct, b, c].sort(() => Math.random() - 0.5);
    box.innerHTML =
      '<p class="muted">Вопрос ' + (idx + 1) + ' из ' + questions.length + '</p>' +
      '<p>' + esc(prompt) + '</p>' +
      '<div class="daily-options">' +
      options.map((opt) => '<button type="button" class="daily-opt" data-read-opt="' + esc(opt) + '">' + esc(opt) + '</button>').join('') +
      '</div>' +
      '<p class="muted" data-read-note hidden></p>';
    box.querySelectorAll('[data-read-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = btn.getAttribute('data-read-opt');
        if (chosen === correct) score += 1;
        const note = box.querySelector('[data-read-note]');
        note.hidden = false;
        note.textContent = (chosen === correct ? 'Верно. ' : 'Правильный ответ: ' + correct + '. ') + (proof || '');
        box.querySelectorAll('[data-read-opt]').forEach((b) => { b.disabled = true; });
        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'btn btn-primary btn-sm';
        next.textContent = idx + 1 === questions.length ? 'Результат' : 'Дальше';
        next.addEventListener('click', () => {
          idx += 1;
          render();
        });
        box.appendChild(next);
      });
    });
  }

  render();
})();
