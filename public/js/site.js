(() => {
  const STORE_KEY = 'laosha.savedWords.v1';

  function readSavedWords() {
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

  function updateSavedLinks() {
    const count = readSavedWords().length;
    document.querySelectorAll('[data-saved-link]').forEach((link) => {
      const countEl = link.querySelector('[data-saved-count]');
      const heart = link.querySelector('.saved-heart');
      if (heart) heart.textContent = count > 0 ? '♥' : '♡';
      if (!countEl) return;
      if (count > 0) {
        countEl.hidden = false;
        countEl.textContent = '· ' + count;
      } else {
        countEl.hidden = true;
        countEl.textContent = '';
      }
      link.setAttribute('aria-label', count > 0 ? 'Мои слова, сохранено: ' + count : 'Мои слова');
    });
  }

  updateSavedLinks();
  window.addEventListener('storage', (e) => {
    if (!e.key || e.key === STORE_KEY || e.key === 'laosha.reading.v1') updateSavedLinks();
  });
  window.addEventListener('laosha-saved-words', updateSavedLinks);

  // Mobile menu
  const toggle = document.querySelector('[data-menu-toggle]');
  const mobileNav = document.querySelector('#main-nav');
  function setMenuOpen(open) {
    if (!toggle || !mobileNav) return;
    mobileNav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  }
  function closeMenu() {
    setMenuOpen(false);
  }
  if (toggle && mobileNav) {
    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setMenuOpen(!mobileNav.classList.contains('is-open'));
    });
    mobileNav.addEventListener('click', (e) => {
      if (e.target.closest('a')) closeMenu();
    });
    document.addEventListener('click', (e) => {
      if (!mobileNav.classList.contains('is-open')) return;
      if (toggle.contains(e.target) || mobileNav.contains(e.target)) return;
      closeMenu();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMenu();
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

// Yandex Metrika goals (counter 115994115). Analytics must never break the page:
// every call is wrapped in try/catch and silently does nothing when ym is absent.
(() => {
  const COUNTER_ID = 115994115;

  function laoshaGoal(name, params, callback) {
    let called = false;
    const done = () => {
      if (called) return;
      called = true;
      if (typeof callback === 'function') {
        try { callback(); } catch {}
      }
    };
    try {
      if (typeof name !== 'string' || !name || typeof window.ym !== 'function') {
        done();
        return false;
      }
      if (params && typeof params === 'object') window.ym(COUNTER_ID, 'reachGoal', name, params, done);
      else window.ym(COUNTER_ID, 'reachGoal', name, done);
      return true;
    } catch {
      done();
      return false;
    }
  }
  try {
    window.laoshaGoal = laoshaGoal;
  } catch {}

  const safe = (fn) => {
    try { fn(); } catch {}
  };

  // Delegated clicks: audio, app handoff (/go/), channel subscribe links
  safe(() => {
    document.addEventListener('click', (e) => {
      safe(() => {
        const t = e.target;
        if (!t || typeof t.closest !== 'function') return;

        const speak = t.closest('[data-speak]');
        if (speak) laoshaGoal('word_audio_play', { page: location.pathname });

        const a = t.closest('a[href]');
        if (!a) return;
        const href = a.getAttribute('href') || '';

        if (/^\/go\/(web|telegram|max)(\?|$|\/)/.test(href)) {
          let channel = 'web';
          let from = '';
          try {
            const u = new URL(href, location.origin);
            channel = u.pathname.slice(4).replace(/\/$/, '') || 'web';
            from = u.searchParams.get('from') || '';
          } catch {}
          if (/^word/.test(from)) laoshaGoal('word_add_to_app', { channel, from });
          if (/^deck/.test(from)) laoshaGoal('deck_open_app', { channel, from });
          // Same-tab navigation would unload the page before Metrika sends the goal:
          // wait for ym's callback (max 400 ms), then continue to the link.
          const sameTab = !a.target || a.target === '_self';
          const plainClick = !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
          if (sameTab && plainClick && typeof window.ym === 'function' && a.href) {
            e.preventDefault();
            const dest = a.href;
            let navigated = false;
            const go = () => {
              if (navigated) return;
              navigated = true;
              window.location.href = dest;
            };
            laoshaGoal('app_click', { channel, from }, go);
            setTimeout(go, 400);
          }
          if (!sameTab || !plainClick || typeof window.ym !== 'function') laoshaGoal('app_click', { channel, from });
          return;
        }

        if (/^https?:\/\/(t\.me\/laosha_cn|max\.ru\/channel_Laosha_cn)/i.test(href)) {
          const placement = a.getAttribute('data-channel-place') || '';
          const payload = { channel: /t\.me/i.test(href) ? 'telegram' : 'max' };
          if (placement) payload.placement = placement;
          laoshaGoal('outbound_channel_click', payload);
        }
      });
    }, true);
  });

  // Dictionary search results (/search?q=... or /dictionary/?q=...)
  safe(() => {
    const path = location.pathname.replace(/\/+$/, '') || '/';
    if (path !== '/search' && path !== '/dictionary') return;
    const q = (new URLSearchParams(location.search).get('q') || '').trim();
    if (!q) return;
    let hasResults = false;
    if (path === '/search') {
      hasResults = Boolean(document.querySelector('.word-grid .word-card'));
    } else {
      hasResults = Boolean(document.querySelector('.word-grid .word-card'));
    }
    laoshaGoal('dict_search', { has_results: hasResults });
  });

  // Journal article scroll depth (relative to the article body)
  safe(() => {
    if (!/^\/journal\/[^/]+\/?$/.test(location.pathname)) return;
    const art = document.querySelector('.article-main');
    if (!art) return;
    let sent50 = false;
    let sent90 = false;
    let ticking = false;
    const check = () => {
      ticking = false;
      safe(() => {
        const rect = art.getBoundingClientRect();
        const vh = window.innerHeight || document.documentElement.clientHeight || 0;
        const height = rect.height || 1;
        const seen = Math.max(0, Math.min(height, vh - rect.top));
        const depth = seen / height;
        if (!sent50 && depth >= 0.5) {
          sent50 = true;
          laoshaGoal('article_read_50', { article: location.pathname });
        }
        if (!sent90 && depth >= 0.9) {
          sent90 = true;
          laoshaGoal('article_read_90', { article: location.pathname });
        }
        if (sent50 && sent90) {
          window.removeEventListener('scroll', onScroll);
          window.removeEventListener('resize', onScroll);
        }
      });
    };
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      (window.requestAnimationFrame || window.setTimeout)(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    check();
  });

  // engaged_15s: 15 seconds of visible time on the page (not counted while the tab is hidden)
  safe(() => {
    const NEED = 15000;
    let visibleMs = 0;
    let since = document.visibilityState === 'hidden' ? null : Date.now();
    let timer = null;
    let sent = false;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (sent || since == null) return;
      const left = NEED - (visibleMs + (Date.now() - since));
      timer = setTimeout(() => {
        timer = null;
        if (sent || since == null) return;
        visibleMs += Date.now() - since;
        since = Date.now();
        if (visibleMs >= NEED) {
          sent = true;
          laoshaGoal('engaged_15s', { page: location.pathname });
        } else {
          schedule();
        }
      }, Math.max(0, left));
    };
    document.addEventListener('visibilitychange', () => {
      safe(() => {
        if (sent) return;
        if (document.visibilityState === 'hidden') {
          if (since != null) visibleMs += Date.now() - since;
          since = null;
          if (timer) clearTimeout(timer);
          timer = null;
        } else if (since == null) {
          since = Date.now();
          schedule();
        }
      });
    });
    schedule();
  });
})();
