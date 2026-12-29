(() => {
  const lab = document.querySelector('[data-stroke-lab]');
  if (!lab) return;
  const dataEl = lab.querySelector('[data-stroke-data]');
  let items = [];
  try {
    items = JSON.parse(dataEl.textContent || '[]');
  } catch {
    return;
  }
  if (!items.length) return;

  const board = lab.querySelector('[data-stroke-board]');
  const staticBox = lab.querySelector('[data-stroke-static]');
  const quizBox = lab.querySelector('[data-stroke-quiz]');
  const stepsEl = lab.querySelector('[data-stroke-steps]');
  const charEl = lab.querySelector('[data-stroke-char]');
  const pyEl = lab.querySelector('[data-stroke-py]');
  const countEl = lab.querySelector('[data-stroke-count]');
  const indicatorEl = lab.querySelector('[data-stroke-indicator]');
  const hintEl = lab.querySelector('[data-stroke-hint]');
  const playBtn = lab.querySelector('[data-stroke-play]');
  const prevBtn = lab.querySelector('[data-stroke-prev]');
  const nextBtn = lab.querySelector('[data-stroke-next]');
  const replayBtn = lab.querySelector('[data-stroke-replay]');
  const traceBtn = lab.querySelector('[data-stroke-trace]');
  const tabs = Array.from(lab.querySelectorAll('[data-stroke-tab]'));

  const GRID =
    '<rect x="6" y="6" width="1012" height="1012" rx="40" fill="#FFFFFF" stroke="#D8D2C5" stroke-width="12" />' +
    '<line x1="512" y1="6" x2="512" y2="1018" stroke="#E5E0D6" stroke-width="8" stroke-dasharray="36 36" />' +
    '<line x1="6" y1="512" x2="1018" y2="512" stroke="#E5E0D6" stroke-width="8" stroke-dasharray="36 36" />' +
    '<line x1="6" y1="6" x2="1018" y2="1018" stroke="#EFECE4" stroke-width="7" stroke-dasharray="28 36" />' +
    '<line x1="1018" y1="6" x2="6" y2="1018" stroke="#EFECE4" stroke-width="7" stroke-dasharray="28 36" />';

  const goal = (name, params) => {
    try {
      if (typeof window.laoshaGoal === 'function') window.laoshaGoal(name, params);
    } catch {}
  };

  const state = {
    idx: 0,
    shown: items[0].strokes.length,
    highlight: items[0].strokes.length - 1,
    playing: false,
    timer: 0,
    tracing: false,
    writer: null,
    traceDone: 0,
  };

  function current() {
    return items[state.idx];
  }

  function countLabel(n) {
    const m10 = n % 10;
    const m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return n + ' черта';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return n + ' черты';
    return n + ' черт';
  }

  function svg(strokes, shown, highlight, ghost) {
    let paths = '';
    for (let i = 0; i < strokes.length; i += 1) {
      if (i >= shown) {
        if (ghost) paths += '<path d="' + strokes[i] + '" class="st-ghost" />';
      } else {
        paths += '<path d="' + strokes[i] + '" class="' + (i === highlight ? 'st-current' : 'st-done') + '" />';
      }
    }
    return (
      '<svg class="stroke-svg" viewBox="0 0 1024 1024" aria-hidden="true" focusable="false">' +
      GRID +
      '<g transform="translate(0, 900) scale(1, -1)">' + paths + '</g></svg>'
    );
  }

  function renderSteps() {
    const strokes = current().strokes;
    let html = '';
    for (let k = 0; k < strokes.length; k += 1) {
      html +=
        '<button type="button" class="stroke-step' + (k + 1 === state.shown && !state.tracing ? ' is-active' : '') +
        '" data-stroke-step="' + (k + 1) + '" aria-label="Показать ' + (k + 1) + '-ю черту">' +
        svg(strokes, k + 1, k, false) +
        '<span class="stroke-step-num">' + (k + 1) + '</span></button>';
    }
    stepsEl.innerHTML = html;
  }

  function renderBoard() {
    const it = current();
    const n = it.strokes.length;
    staticBox.innerHTML = svg(it.strokes, state.shown, state.highlight, true);
    charEl.textContent = it.char;
    pyEl.textContent = it.pinyin || '';
    countEl.textContent = countLabel(n);
    if (state.tracing) {
      indicatorEl.textContent = state.traceDone >= n ? 'Готово! Все черты на месте' : 'Обведите черту ' + (state.traceDone + 1) + ' из ' + n;
    } else if (state.shown === 0) {
      indicatorEl.textContent = 'Пока ни одной черты · всего ' + n;
    } else {
      indicatorEl.textContent = 'Черта ' + state.shown + ' из ' + n;
    }
    stepsEl.querySelectorAll('[data-stroke-step]').forEach((btn) => {
      const k = Number(btn.getAttribute('data-stroke-step'));
      btn.classList.toggle('is-active', !state.tracing && k === state.shown);
    });
    prevBtn.disabled = state.tracing || state.shown <= 0;
    nextBtn.disabled = state.tracing || state.shown >= n;
  }

  function stopPlay() {
    if (state.timer) clearTimeout(state.timer);
    state.timer = 0;
    state.playing = false;
    playBtn.textContent = '▶ Анимация';
    playBtn.classList.remove('is-on');
  }

  function tick() {
    const n = current().strokes.length;
    if (state.shown >= n) {
      stopPlay();
      return;
    }
    state.shown += 1;
    state.highlight = state.shown - 1;
    renderBoard();
    if (state.shown >= n) {
      stopPlay();
      return;
    }
    state.timer = setTimeout(tick, 850);
  }

  function play({ restart = false } = {}) {
    exitTrace();
    const n = current().strokes.length;
    if (restart || state.shown >= n) {
      state.shown = 0;
      state.highlight = -1;
      renderBoard();
    }
    state.playing = true;
    playBtn.textContent = '❚❚ Пауза';
    playBtn.classList.add('is-on');
    state.timer = setTimeout(tick, state.shown === 0 ? 450 : 700);
  }

  function goTo(k) {
    exitTrace();
    stopPlay();
    const n = current().strokes.length;
    state.shown = Math.max(0, Math.min(n, k));
    state.highlight = state.shown - 1;
    renderBoard();
  }

  function selectChar(i) {
    if (i < 0 || i >= items.length) return;
    exitTrace();
    stopPlay();
    state.idx = i;
    state.shown = items[i].strokes.length;
    state.highlight = state.shown - 1;
    tabs.forEach((t, j) => {
      t.classList.toggle('is-active', j === i);
      t.setAttribute('aria-selected', String(j === i));
    });
    renderSteps();
    renderBoard();
  }

  // --- Tracing («Обвести») with self-hosted Hanzi Writer ---
  let writerLoading = null;
  function loadWriterLib() {
    if (window.HanziWriter) return Promise.resolve(window.HanziWriter);
    if (writerLoading) return writerLoading;
    writerLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = '/vendor/hanzi-writer.min.js';
      s.onload = () => resolve(window.HanziWriter);
      s.onerror = () => {
        writerLoading = null;
        reject(new Error('load failed'));
      };
      document.head.appendChild(s);
    });
    return writerLoading;
  }

  function exitTrace() {
    if (!state.tracing) return;
    state.tracing = false;
    if (state.writer) {
      try {
        state.writer.cancelQuiz();
      } catch {}
      state.writer = null;
    }
    quizBox.innerHTML = '';
    quizBox.hidden = true;
    staticBox.hidden = false;
    board.classList.remove('is-tracing');
    traceBtn.textContent = '✎ Обвести';
    traceBtn.classList.remove('is-on');
    hintEl.textContent = 'Нажмите на любую клетку в раскадровке ниже, чтобы перейти к этой черте.';
    renderBoard();
  }

  async function enterTrace() {
    stopPlay();
    state.tracing = true;
    state.traceDone = 0;
    traceBtn.textContent = '✕ Закончить обводку';
    traceBtn.classList.add('is-on');
    hintEl.textContent = 'Ведите пальцем или мышкой по клетке, начиная каждую черту с её начала. Если не получается, правильная черта подсветится после пары попыток.';
    staticBox.hidden = true;
    quizBox.hidden = false;
    board.classList.add('is-tracing');
    quizBox.innerHTML = '<div class="stroke-quiz-grid" aria-hidden="true"><svg viewBox="0 0 1024 1024">' + GRID + '</svg></div><div class="stroke-quiz-target" data-stroke-quiz-target></div>';
    renderBoard();
    const it = current();
    try {
      const HanziWriter = await loadWriterLib();
      if (!state.tracing || current() !== it) return;
      const target = quizBox.querySelector('[data-stroke-quiz-target]');
      const size = Math.round(board.getBoundingClientRect().width) || 260;
      const writer = HanziWriter.create(target, it.char, {
        width: size,
        height: size,
        padding: Math.round(size * 0.06),
        showCharacter: false,
        showOutline: true,
        strokeColor: '#20232B',
        outlineColor: '#DDD7CB',
        drawingColor: '#EF604E',
        highlightColor: '#D8B16B',
        drawingWidth: 28,
        showHintAfterMisses: 2,
        highlightOnComplete: true,
        charDataLoader: (char, onComplete, onError) => {
          fetch('/api/strokes/' + encodeURIComponent(char))
            .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no data'))))
            .then((d) => onComplete({ strokes: d.strokes, medians: d.medians }))
            .catch(onError);
        },
      });
      state.writer = writer;
      writer.quiz({
        onCorrectStroke: (d) => {
          state.traceDone = (d && typeof d.strokeNum === 'number' ? d.strokeNum : state.traceDone) + 1;
          renderBoard();
        },
        onComplete: () => {
          state.traceDone = it.strokes.length;
          renderBoard();
        },
      });
    } catch {
      hintEl.textContent = 'Режим обводки сейчас не загрузился. Попробуйте обновить страницу.';
    }
  }

  playBtn.addEventListener('click', () => {
    if (!state.playing) goal('stroke_animate', { char: current().char });
    if (state.playing) {
      stopPlay();
      return;
    }
    play({ restart: state.tracing });
  });
  replayBtn.addEventListener('click', () => {
    goal('stroke_animate', { char: current().char });
    stopPlay();
    play({ restart: true });
  });
  prevBtn.addEventListener('click', () => goTo(state.shown - 1));
  nextBtn.addEventListener('click', () => goTo(state.shown + 1));
  traceBtn.addEventListener('click', () => {
    if (state.tracing) exitTrace();
    else {
      goal('stroke_trace', { char: current().char });
      enterTrace();
    }
  });
  tabs.forEach((t) => t.addEventListener('click', () => selectChar(Number(t.getAttribute('data-stroke-tab')))));
  stepsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-stroke-step]');
    if (!btn) return;
    goTo(Number(btn.getAttribute('data-stroke-step')));
  });

  document.querySelectorAll('[data-stroke-jump]').forEach((tile) => {
    tile.addEventListener('click', () => {
      const ch = tile.getAttribute('data-stroke-jump');
      const i = items.findIndex((it) => it.char === ch);
      if (i >= 0) selectChar(i);
      lab.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  lab.addEventListener('keydown', (e) => {
    if (state.tracing) return;
    if (e.target.closest('[data-stroke-steps]') || e.target === lab || e.target.closest('.stroke-controls')) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(state.shown - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goTo(state.shown + 1);
      }
    }
  });

  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    if (!state.tracing) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      exitTrace();
      enterTrace();
    }, 250);
  });

  renderBoard();
})();
