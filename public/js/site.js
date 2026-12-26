(() => {
  // Mobile menu
  const toggle = document.querySelector('[data-menu-toggle]');
  const mobileNav = document.querySelector('[data-mobile-nav]');
  if (toggle && mobileNav) {
    toggle.addEventListener('click', () => {
      const open = mobileNav.hidden;
      mobileNav.hidden = !open;
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

  // Web Speech zh-CN audio playback
  function speakZh(text) {
    if (!text || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'zh-CN';
    utter.rate = 0.88;
    window.speechSynthesis.speak(utter);
  }
  window.laoshaSpeak = speakZh;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-speak]');
    if (!btn) return;
    speakZh(btn.getAttribute('data-speak'));
  });

  // Live search dropdown
  const form = document.querySelector('[data-live-search]');
  if (form) {
    const input = form.querySelector('input[name="q"]');
    const dd = form.querySelector('[data-search-dropdown]');
    let timer = null;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      const q = input.value.trim();
      if (q.length < 1) {
        dd.hidden = true;
        dd.innerHTML = '';
        return;
      }
      timer = setTimeout(async () => {
        try {
          const res = await fetch('/api/public/search?limit=6&q=' + encodeURIComponent(q));
          const data = await res.json();
          if (!data.results || data.results.length === 0) {
            dd.innerHTML = '<a class="search-dd-item" href="/search?q=' + encodeURIComponent(q) + '"><span>Ничего не найдено — нажать «Найти», чтобы отправить запрос редакции</span></a>';
            dd.hidden = false;
            return;
          }
          dd.innerHTML = data.results
            .map(
              (w) =>
                '<a class="search-dd-item" href="' + w.url + '">' +
                '<span class="search-dd-left"><span class="search-dd-hanzi zh">' + w.hanzi + '</span><span class="search-dd-py">' + w.pinyin + '</span></span>' +
                '<span class="search-dd-ru">' + w.ru + '</span>' +
                '</a>',
            )
            .join('');
          dd.hidden = false;
        } catch {
          dd.hidden = true;
        }
      }, 180);
    });
    document.addEventListener('click', (e) => {
      if (!form.contains(e.target)) dd.hidden = true;
    });
  }

  // Daily hanzi quiz
  const dailyQuiz = document.querySelector('[data-daily-quiz]');
  if (dailyQuiz) {
    const correctIdx = Number(dailyQuiz.getAttribute('data-correct'));
    const opts = dailyQuiz.querySelectorAll('[data-quiz-opt]');
    const feedback = dailyQuiz.querySelector('[data-quiz-feedback]');
    const fbTitle = feedback.querySelector('strong');
    opts.forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = Number(btn.getAttribute('data-quiz-opt'));
        opts.forEach((b, idx) => {
          b.classList.remove('is-correct', 'is-wrong');
          if (idx === correctIdx) b.classList.add('is-correct');
          else if (idx === chosen) b.classList.add('is-wrong');
        });
        fbTitle.textContent = chosen === correctIdx ? 'Верно! Отличное чутьё.' : 'Почти! Правильный ответ отмечен зелёным.';
        feedback.hidden = false;
      });
    });
  }
})();
