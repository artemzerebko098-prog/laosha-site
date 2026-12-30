(() => {
  const stage = document.getElementById('lt-stage');
  const progress = document.getElementById('lt-progress');
  const stepEl = document.getElementById('lt-step');
  const catEl = document.getElementById('lt-category');
  if (!stage) return;

  const QUESTIONS = [
    { cat: 'HSK 1 · Приветствия', prompt: 'Что означает фраза?', zh: '你好', py: 'nǐ hǎo', options: ['Привет / здравствуйте', 'До свидания', 'Спасибо'], correct: 0, explain: '你好 (nǐ hǎo) — базовое приветствие.' },
    { cat: 'HSK 1 · Тоны', prompt: 'Какое слово означает «лошадь»?', zh: 'mǎ (3-й тон)', py: '', options: ['妈 (mā)', '马 (mǎ)', '骂 (mà)'], correct: 1, explain: '马 (mǎ) с 3-м тоном — лошадь, 妈 (mā) — мама, 骂 (mà) — ругать.' },
    { cat: 'HSK 1 · Глаголы', prompt: 'Переведи предложение:', zh: '我喝茶。', py: 'Wǒ hē chá.', options: ['Я люблю кофе.', 'Я пью чай.', 'Я покупаю воду.'], correct: 1, explain: '我 (я) + 喝 (пить) + 茶 (чай).' },
    { cat: 'HSK 1 · Вопросы', prompt: 'Какая частица в конце превращает фразу в вопрос?', zh: '你是学生___？', py: 'Nǐ shì xuéshēng ___?', options: ['的 (de)', '吗 (ma)', '了 (le)'], correct: 1, explain: '吗 (ma) в конце предложения делает из утверждения вопрос «да/нет».' },
    { cat: 'HSK 1 · Кафе и покупки', prompt: 'Как спросить «сколько это стоит?»', zh: 'Сколько стоит?', py: '', options: ['多少钱？ (Duōshao qián?)', '几点了？ (Jǐ diǎn le?)', '在哪儿？ (Zài nǎr?)'], correct: 0, explain: '多少钱 (duōshao qián) — незаменимая фраза в магазине и кафе.' },
    { cat: 'HSK 2 · Повседневное', prompt: 'Что значит это слово?', zh: '火车站', py: 'huǒchēzhàn', options: ['Аэропорт', 'Железнодорожный вокзал', 'Остановка автобуса'], correct: 1, explain: '火 (огонь) + 车 (транспорт) + 站 (станция) = вокзал.' },
    { cat: 'HSK 2 · Разговорное', prompt: 'Как переводится фраза из живой речи?', zh: '没关系', py: 'méi guānxi', options: ['Ничего страшного / не за что', 'Очень вкусно', 'Я не понимаю'], correct: 0, explain: '没关系 (méi guānxi) отвечают на извинение 对不起.' },
    { cat: 'HSK 2 · Дорамы и эмоции', prompt: 'Что означает частица 上 в связке 喜欢上?', zh: '喜欢上', py: 'xǐhuan shàng', options: ['Перестать нравиться', 'Вдруг влюбиться / подсесть', 'Полюбить в прошлом'], correct: 1, explain: '喜欢 — нравиться, а 喜欢上 означает «незаметно для себя влюбиться».' },
  ];

  let idx = 0;
  let score = 0;
  let started = false;
  const goal = (name, params) => {
    try {
      if (typeof window.laoshaGoal === 'function') window.laoshaGoal(name, params);
    } catch {}
  };

  function renderQuestion() {
    const q = QUESTIONS[idx];
    if (progress) progress.style.width = ((idx + 1) / QUESTIONS.length) * 100 + '%';
    if (stepEl) stepEl.textContent = 'Вопрос ' + (idx + 1) + ' из ' + QUESTIONS.length;
    if (catEl) catEl.textContent = q.cat;

    stage.innerHTML =
      '<p class="quiz-prompt">' + q.prompt + '</p>' +
      '<div class="quiz-big-zh zh">' + q.zh + '</div>' +
      '<div class="daily-options">' +
      q.options.map((opt, i) => '<button type="button" class="daily-opt" data-ans="' + i + '">' + opt + '</button>').join('') +
      '</div>' +
      '<div class="daily-feedback" id="lt-fb" hidden><strong></strong><p>' + q.explain + '</p><div style="margin-top:0.8rem;"><button type="button" class="btn btn-primary btn-sm" id="lt-next">' +
      (idx === QUESTIONS.length - 1 ? 'Показать результат' : 'Дальше →') +
      '</button></div></div>';

    let answered = false;
    stage.querySelectorAll('[data-ans]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (answered) return;
        answered = true;
        if (!started) {
          started = true;
          goal('level_test_start');
        }
        const chosen = Number(btn.getAttribute('data-ans'));
        if (chosen === q.correct) score += 1;
        stage.querySelectorAll('[data-ans]').forEach((b, i) => {
          if (i === q.correct) b.classList.add('is-correct');
          else if (i === chosen) b.classList.add('is-wrong');
        });
        const fb = document.getElementById('lt-fb');
        fb.querySelector('strong').textContent = chosen === q.correct ? 'Верно!' : 'Не совсем так.';
        fb.hidden = false;
      });
    });

    document.getElementById('lt-next').addEventListener('click', () => {
      idx += 1;
      if (idx < QUESTIONS.length) renderQuestion();
      else renderResult();
    });
  }

  function renderResult() {
    if (progress) progress.style.width = '100%';
    if (stepEl) stepEl.textContent = 'Тест завершён';
    if (catEl) catEl.textContent = 'Результат';
    let level = 'Похоже, ты в начале пути';
    let advice = 'Начни с коротких слов, прописей и тонов на слух. Этот тест только ориентир, не экзамен.';
    if (score >= 7) {
      level = 'Базовая лексика тебе уже знакома';
      advice = 'Попробуй задания уровня HSK 2. Восемь вопросов не измеряют весь уровень, но подсказывают, куда смотреть дальше.';
    } else if (score >= 4) {
      level = 'Часть базовых слов ты уже узнаёшь';
      advice = 'Имеет смысл спокойно закрепить HSK 1 и добавить несколько слов HSK 2.';
    }
    started = false;
    const levelId = score >= 7 ? 'hsk2' : score >= 4 ? 'hsk1' : 'starter';
    goal('level_test_finish', { level: levelId, score });
    const shareText = 'Мой результат в тесте Лаоши: ' + score + ' из ' + QUESTIONS.length + ' (' + level + ').';

    stage.innerHTML =
      '<div class="eyebrow">Твой ориентир</div>' +
      '<h2 style="margin:0.2rem 0 0.5rem;">' + level + ' — ' + score + ' из ' + QUESTIONS.length + '</h2>' +
      '<p class="muted">' + advice + '</p>' +
      '<div class="tool-actions" style="margin-top:1.2rem;">' +
      '<a class="btn btn-primary" href="/go/web?startapp=quiz&level=' + encodeURIComponent(score >= 7 ? 'hsk2' : score >= 4 ? 'hsk1' : 'starter') + '&score=' + score + '&from=level-test" target="_blank" rel="noopener">Продолжить в тренажёре Лаоша</a>' +
      '<button type="button" class="btn btn-outline" id="lt-copy">Скопировать результат</button>' +
      '<button type="button" class="btn btn-outline" id="lt-restart">Пройти ещё раз</button>' +
      '</div>' +
      '<p class="channel-invite">После теста можно разобрать одну ловушку тона или вечерний квиз в <a href="https://max.ru/channel_Laosha_cn" target="_blank" rel="noopener" data-channel-place="level-test">канале в MAX</a>.</p>';

    document.getElementById('lt-copy').addEventListener('click', async (e) => {
      try {
        await navigator.clipboard.writeText(shareText);
        e.target.textContent = 'Скопировано ✓';
      } catch {}
    });
    document.getElementById('lt-restart').addEventListener('click', () => {
      idx = 0;
      score = 0;
      renderQuestion();
    });
  }

  renderQuestion();
})();
