/**
 * Public interactive «Марафон китайского воина» for laosha-cn.ru/marathon/
 */
import {
  MARATHON_LEVELS,
  buildMarathonQuestions,
  buildMarathonShareUrl,
  currentWarriorStage,
  getMarathonLevel,
  loadMarathonProgress,
  recordMarathonRun,
  saveMarathonProgress,
} from '/shared/marathon.js';

const root = document.getElementById('marathon-app');
const wordsEl = document.getElementById('marathon-words-data');
const acceptBtn = document.getElementById('marathon-accept-challenge');

if (root && wordsEl) {
  const words = JSON.parse(wordsEl.textContent || '[]');
  const origin = root.dataset.origin || window.location.origin;

  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const progress = loadMarathonProgress();
  const initialStage = currentWarriorStage(progress);

  const session = {
    screen: 'hub',
    progress,
    selectedLevel: initialStage,
    levelCfg: getMarathonLevel(initialStage),
    questions: [],
    qIndex: 0,
    lives: 3,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    missedWords: [],
    answered: false,
    chosenIdx: -1,
    timedOut: false,
    qDurationMs: 12000,
    remainingMs: 12000,
    qStartMs: 0,
    lockHint: '',
    shareNotice: '',
  };

  let rafId = null;
  let feedbackTimer = null;
  let wrongAnswers = 0;
  let answersReported = false;

  // Metrika goal; never throws and does nothing if analytics is unavailable.
  function goal(name, params) {
    try {
      if (typeof window.laoshaGoal === 'function') window.laoshaGoal(name, params);
    } catch {
      /* analytics must never break the game */
    }
  }

  function reportAnswers() {
    if (answersReported) return;
    answersReported = true;
    const level = session.levelCfg.level;
    if (session.correct > 0) goal('marathon_answer_correct', { level, count: session.correct });
    if (wrongAnswers > 0) goal('marathon_answer_wrong', { level, count: wrongAnswers });
  }

  function stopTimers() {
    if (rafId != null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (feedbackTimer != null) {
      clearTimeout(feedbackTimer);
      feedbackTimer = null;
    }
  }

  function startLevel(levelNum) {
    stopTimers();
    const lvl = getMarathonLevel(levelNum);
    const built = buildMarathonQuestions(words, lvl.level);
    session.selectedLevel = lvl.level;
    session.levelCfg = built.level;
    session.questions = built.questions;
    session.qIndex = 0;
    session.lives = built.level.lives;
    session.correct = 0;
    session.streak = 0;
    session.bestStreak = 0;
    session.missedWords = [];
    session.answered = false;
    session.chosenIdx = -1;
    session.timedOut = false;
    session.qDurationMs = built.level.timerSec * 1000;
    session.remainingMs = session.qDurationMs;
    session.qStartMs = performance.now();
    session.screen = 'playing';
    session.lockHint = '';
    session.shareNotice = '';
    wrongAnswers = 0;
    answersReported = false;
    goal('marathon_start', { level: lvl.level });
    render();
  }

  function finishQuestion() {
    const isLast = session.qIndex + 1 >= session.questions.length;
    if (session.lives <= 0) {
      session.screen = 'defeat';
      reportAnswers();
      goal('marathon_level_fail', { level: session.levelCfg.level, at: session.qIndex + 1 });
      session.progress = saveMarathonProgress(recordMarathonRun(session.progress, {
        level: session.levelCfg.level,
        cleared: false,
        correct: session.correct,
        total: session.questions.length,
        bestStreak: session.bestStreak,
      }));
      render();
      return;
    }
    if (isLast) {
      session.screen = 'victory';
      reportAnswers();
      goal('marathon_level_win', { level: session.levelCfg.level, score: session.correct, total: session.questions.length });
      session.progress = saveMarathonProgress(recordMarathonRun(session.progress, {
        level: session.levelCfg.level,
        cleared: true,
        correct: session.correct,
        total: session.questions.length,
        bestStreak: session.bestStreak,
      }));
      session.selectedLevel = Math.min(10, session.levelCfg.level + 1);
      render();
      return;
    }
    session.qIndex += 1;
    session.answered = false;
    session.chosenIdx = -1;
    session.timedOut = false;
    session.qDurationMs = session.levelCfg.timerSec * 1000;
    session.remainingMs = session.qDurationMs;
    session.qStartMs = performance.now();
    render();
  }

  function answerOption(idx) {
    if (session.screen !== 'playing' || session.answered) return;
    const q = session.questions[session.qIndex];
    if (!q) return;
    stopTimers();
    session.answered = true;
    session.chosenIdx = idx;
    session.timedOut = idx < 0;
    const ok = Boolean(idx >= 0 && q.options[idx]?.correct);
    if (ok) {
      session.correct += 1;
      session.streak += 1;
      if (session.streak > session.bestStreak) session.bestStreak = session.streak;
    } else {
      wrongAnswers += 1;
      session.lives = Math.max(0, session.lives - 1);
      session.streak = 0;
      session.missedWords.push(q.target);
    }
    render();
    feedbackTimer = setTimeout(() => {
      feedbackTimer = null;
      finishQuestion();
    }, ok ? 550 : 1200);
  }

  function startRafTimer() {
    if (session.screen !== 'playing' || session.answered) return;
    const tick = (now) => {
      if (session.screen !== 'playing' || session.answered) return;
      const rem = Math.max(0, session.qDurationMs - (now - session.qStartMs));
      session.remainingMs = rem;
      const pct = Math.max(0, Math.min(100, (rem / session.qDurationMs) * 100));
      const fill = document.getElementById('ms-timer-fill');
      const sec = document.getElementById('ms-timer-sec');
      if (fill) {
        fill.style.width = `${pct.toFixed(1)}%`;
        fill.classList.toggle('is-danger', pct < 25);
        fill.classList.toggle('is-warn', pct >= 25 && pct < 48);
      }
      if (sec) {
        sec.textContent = `${(rem / 1000).toFixed(1)} с`;
        sec.classList.toggle('is-danger', pct < 25);
        sec.classList.toggle('is-warn', pct >= 25 && pct < 48);
      }
      if (rem <= 0) {
        answerOption(-1);
        return;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
  }

  function renderScale() {
    const unlocked = session.progress.highestUnlocked || 1;
    const cleared = session.progress.highestCleared || 0;
    return `
      <div class="ms-scale-wrap">
        <div class="ms-scale-head">
          <span>Шкала прогрессии воина</span>
          <strong>${cleared} / 10 пройдено</strong>
        </div>
        <div class="ms-scale" role="tablist" aria-label="10 уровней марафона">
          ${MARATHON_LEVELS.map((lvl) => {
            const isCleared = lvl.level <= cleared;
            const isUnlocked = lvl.level <= unlocked;
            const isSelected = lvl.level === session.selectedLevel;
            const cls = [
              'ms-step',
              isCleared ? 'is-cleared' : '',
              isUnlocked ? 'is-unlocked' : 'is-locked',
              isSelected ? 'is-selected' : '',
            ].filter(Boolean).join(' ');
            return `
              <button class="${cls}" type="button" data-ms-level="${lvl.level}" title="Уровень ${lvl.level}: ${esc(lvl.rank)}">
                <span class="ms-step-icon">${isCleared ? '✓' : (isUnlocked ? lvl.level : '🔒')}</span>
                <span class="ms-step-lbl">Ур. ${lvl.level}</span>
              </button>`;
          }).join('')}
        </div>
      </div>`;
  }

  function renderMissed() {
    const unique = [];
    const seen = new Set();
    for (const w of session.missedWords) {
      if (!w?.hanzi || seen.has(w.hanzi)) continue;
      seen.add(w.hanzi);
      unique.push(w);
    }
    if (!unique.length) return '';
    const hanzi = unique.map((w) => w.hanzi).join(' ');
    return `
      <div class="ms-missed">
        <strong>Слова к повторению (${unique.length})</strong>
        <div class="ms-missed-grid">
          ${unique.map((w) => `
            <div class="ms-missed-item">
              <span class="ms-missed-hz">${esc(w.hanzi)}</span>
              <div>
                <strong>${esc(w.shortRu || w.ru)}</strong>
                <em>${esc(w.pinyin)}</em>
                ${w.slug ? `<a href="/go/web?startapp=word_${esc(w.slug)}&word=${encodeURIComponent(w.hanzi)}&pinyin=${encodeURIComponent(w.pinyin)}&ru=${encodeURIComponent(w.ru || '')}&slug=${encodeURIComponent(w.slug)}&from=marathon-miss" target="_blank" rel="noopener">Учить</a>` : ''}
              </div>
            </div>`).join('')}
        </div>
        <div class="ms-btn-row">
          <button class="btn btn-outline" type="button" data-ms-action="practice-missed">Повторить эти слова</button>
          <a class="btn btn-outline" href="/tools/worksheets/?words=${encodeURIComponent(hanzi)}">Прописи</a>
        </div>
        <div class="article-quiz" id="ms-missed-quiz" hidden></div>
      </div>`;
  }

  function practiceMissed() {
    const box = document.getElementById('ms-missed-quiz');
    if (!box) return;
    const unique = [];
    const seen = new Set();
    for (const w of session.missedWords) {
      if (!w?.hanzi || seen.has(w.hanzi)) continue;
      seen.add(w.hanzi);
      unique.push(w);
    }
    if (unique.length < 2) {
      box.hidden = false;
      box.innerHTML = '<p class="muted">Для короткого повторения нужно хотя бы два слова. Можно открыть карточку или прописи.</p>';
      return;
    }
    let idx = 0;
    let score = 0;
    const renderQ = () => {
      if (idx >= unique.length) {
        box.innerHTML = `<p>Повторение: ${score} из ${unique.length}.</p>`;
        return;
      }
      const target = unique[idx];
      const options = [target, ...unique.filter((w) => w.hanzi !== target.hanzi).slice(0, 2)]
        .sort(() => Math.random() - 0.5);
      box.hidden = false;
      box.innerHTML = `
        <p class="muted">Слово ${idx + 1} из ${unique.length}</p>
        <div class="zh" style="font-size:2rem">${esc(target.hanzi)}</div>
        <div class="daily-options">
          ${options.map((opt, i) => `<button type="button" class="daily-opt" data-ms-practice="${i}">${esc(opt.shortRu || opt.ru)}</button>`).join('')}
        </div>`;
      box.querySelectorAll('[data-ms-practice]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const chosen = options[Number(btn.getAttribute('data-ms-practice'))];
          if (chosen.hanzi === target.hanzi) score += 1;
          idx += 1;
          renderQ();
        });
      });
    };
    renderQ();
  }

  function render() {
    stopTimers();
    if (session.screen === 'hub') {
      const lvl = getMarathonLevel(session.selectedLevel);
      const cleared = session.progress.highestCleared || 0;
      const isCleared = lvl.level <= cleared;
      const stage = currentWarriorStage(session.progress);
      const best = session.progress.bestByLevel?.[lvl.level];
      const modeHint = lvl.level >= 6
        ? 'Чистые иероглифы без подсказки пиньиня'
        : lvl.level >= 3
          ? 'Иероглифы, пиньинь и перевод вперемешку'
          : 'Иероглиф с пиньинем и русский перевод';

      root.innerHTML = `
        <div class="ms-hub">
          ${renderScale()}
          ${session.lockHint ? `<p class="ms-notice">${esc(session.lockHint)}</p>` : ''}
          <div class="ms-stage-card">
            <div class="ms-portrait-box">
              <img class="ms-portrait" src="${lvl.img}" alt="Лаоша — ${esc(lvl.rank)}" width="480" height="480" />
              <span class="ms-level-pill">Уровень ${lvl.level} / 10</span>
            </div>
            <div class="ms-stage-info">
              <div class="ms-stage-kicker">Ступень ${lvl.level}</div>
              <h2>${esc(lvl.rank)}</h2>
              <p class="ms-subtitle">${esc(lvl.subtitle)}</p>
              <div class="ms-specs">
                <span>📝 ${lvl.questions} вопросов</span>
                <span>⏱ ${lvl.timerSec} сек на вопрос</span>
                <span>❤️ ${lvl.lives} жизни</span>
              </div>
              <p class="ms-mode-note">${esc(modeHint)}</p>
              ${best ? `<p class="ms-best-note">Твой рекорд на этом уровне: ${best.correct}/${best.total} (серия ${best.bestStreak})</p>` : ''}
              <div class="ms-btn-row">
                <button class="btn btn-primary" type="button" data-ms-action="start-level">
                  ${isCleared ? `Переиграть уровень ${lvl.level}` : `Начать уровень ${lvl.level}`}
                </button>
                <button class="btn btn-outline" type="button" data-ms-action="share" data-share-level="${stage}">
                  Поделиться результатом (ур. ${stage})
                </button>
              </div>
              ${session.shareNotice ? `<p class="ms-notice">${esc(session.shareNotice)}</p>` : ''}
            </div>
          </div>
        </div>`;
      return;
    }

    if (session.screen === 'playing') {
      const lvl = session.levelCfg;
      const q = session.questions[session.qIndex];
      if (!q) return;
      const total = session.questions.length;
      const qPct = Math.round((session.qIndex / total) * 100);
      const timerPct = Math.max(0, Math.min(100, (session.remainingMs / session.qDurationMs) * 100));
      const timerSec = Math.max(0, session.remainingMs / 1000).toFixed(1);
      const timerState = timerPct < 25 ? 'is-danger' : timerPct < 48 ? 'is-warn' : '';
      const hearts = Array.from({ length: lvl.lives }, (_, i) =>
        `<span class="ms-heart${i < session.lives ? '' : ' is-lost'}" aria-hidden="true">♥</span>`,
      ).join('');

      root.innerHTML = `
        <div class="ms-play-card">
          <div class="ms-hud">
            <button class="ms-exit-btn" type="button" data-ms-action="abort" aria-label="Выйти">✕</button>
            <div class="ms-hud-lvl">
              <img src="${lvl.img}" alt="" width="40" height="40" />
              <div>
                <strong>Уровень ${lvl.level} · ${esc(lvl.shortRank)}</strong>
                <span>Вопрос ${session.qIndex + 1} из ${total}</span>
              </div>
            </div>
            <div class="ms-hud-right">
              ${session.streak >= 2 ? `<span class="ms-streak">🔥 ×${session.streak}</span>` : ''}
              <div class="ms-hearts" aria-label="Осталось жизней: ${session.lives}">${hearts}</div>
            </div>
          </div>

          <div class="ms-qprogress"><div class="ms-qprogress-fill" style="width:${qPct}%"></div></div>

          <div class="ms-timer-wrap">
            <div class="ms-timer-bar">
              <div class="ms-timer-fill ${timerState}" id="ms-timer-fill" style="width:${timerPct.toFixed(1)}%"></div>
            </div>
            <span class="ms-timer-sec ${timerState}" id="ms-timer-sec">${timerSec} с</span>
          </div>

          <div class="ms-prompt">
            <div class="ms-prompt-label">${esc(q.prompt.label)}</div>
            <div class="ms-prompt-main kind-${q.prompt.mainKind}">${esc(q.prompt.main)}</div>
            ${q.prompt.sub ? `<div class="ms-prompt-sub">${esc(q.prompt.sub)}</div>` : ''}
          </div>

          <div class="ms-options count-${q.options.length}">
            ${q.options.map((opt, idx) => {
              let cls = '';
              if (session.answered) {
                if (opt.correct) cls = 'is-correct';
                else if (idx === session.chosenIdx) cls = 'is-wrong';
                else cls = 'is-dim';
              }
              return `
                <button class="ms-opt ${opt.isHanzi ? 'is-hanzi' : ''} ${cls}" type="button" data-ms-opt="${idx}" ${session.answered ? 'disabled' : ''}>
                  <span class="ms-opt-num">${idx + 1}</span>
                  <span class="ms-opt-text">
                    <strong>${esc(opt.primary)}</strong>
                    ${opt.secondary ? `<em>${esc(opt.secondary)}</em>` : ''}
                  </span>
                </button>`;
            }).join('')}
          </div>

          ${session.answered ? `
            <div class="ms-feedback ${session.timedOut ? 'is-wrong' : (q.options[session.chosenIdx]?.correct ? 'is-correct' : 'is-wrong')}">
              ${session.timedOut
                ? `Время вышло! Правильно: <strong>${esc(q.target.hanzi)}</strong> (${esc(q.target.pinyin)}) — ${esc(q.target.shortRu)}`
                : q.options[session.chosenIdx]?.correct
                  ? `Верно! <strong>${esc(q.target.hanzi)}</strong> · ${esc(q.target.pinyin)}`
                  : `Не совсем. Правильно: <strong>${esc(q.target.hanzi)}</strong> (${esc(q.target.pinyin)}) — ${esc(q.target.shortRu)}`}
            </div>` : ''}
        </div>`;
      startRafTimer();
      return;
    }

    if (session.screen === 'victory') {
      const clearedLvl = session.levelCfg;
      const nextNum = Math.min(10, clearedLvl.level + 1);
      const evolvedLvl = getMarathonLevel(nextNum);
      const isFinal = clearedLvl.level === 10;
      const shareStage = isFinal ? 10 : nextNum;

      root.innerHTML = `
        <div class="ms-result-card is-victory">
          <span class="ms-result-badge">${isFinal ? '🏆 МАРАФОН ПРОЙДЕН!' : '✨ ЛАОША ЭВОЛЮЦИОНИРОВАЛ!'}</span>
          <div class="ms-portrait-box is-evolved">
            <img class="ms-portrait" src="${evolvedLvl.img}" alt="Лаоша — ${esc(evolvedLvl.rank)}" width="480" height="480" />
            <span class="ms-level-pill">Уровень ${evolvedLvl.level} / 10</span>
          </div>
          <h2>${esc(evolvedLvl.rank)}</h2>
          <p class="ms-subtitle">${esc(clearedLvl.evolutionNote)}</p>
          <div class="ms-stats-row">
            <div><b>${session.correct} / ${session.questions.length}</b><span>верных ответов</span></div>
            <div><b>${session.bestStreak}</b><span>лучшая серия</span></div>
          </div>
          ${renderMissed()}
          <div class="ms-btn-row is-center">
            ${!isFinal
              ? `<button class="btn btn-primary" type="button" data-ms-action="next-level">Идти на уровень ${nextNum}: ${esc(evolvedLvl.shortRank)} →</button>`
              : `<button class="btn btn-primary" type="button" data-ms-action="retry-level">Переиграть финал</button>`}
            <button class="btn btn-outline" type="button" data-ms-action="share" data-share-level="${shareStage}">
              Поделиться результатом (ур. ${shareStage})
            </button>
            <button class="btn btn-outline" type="button" data-ms-action="back-hub">К карте уровней</button>
          </div>
          <p class="channel-invite">Если хочется ещё одну фразу на сегодня — она выходит в <a href="https://max.ru/channel_Laosha_cn" target="_blank" rel="noopener" data-channel-place="marathon">канале в MAX</a>.</p>
          ${session.shareNotice ? `<p class="ms-notice">${esc(session.shareNotice)}</p>` : ''}
        </div>`;
      return;
    }

    // defeat
    const lvl = session.levelCfg;
    const stage = currentWarriorStage(session.progress);
    root.innerHTML = `
      <div class="ms-result-card is-defeat">
        <span class="ms-result-badge is-defeat">Жизни закончились</span>
        <div class="ms-portrait-box">
          <img class="ms-portrait" src="${lvl.img}" alt="Лаоша — ${esc(lvl.rank)}" width="480" height="480" />
          <span class="ms-level-pill">Уровень ${lvl.level} / 10</span>
        </div>
        <h2>Уровень ${lvl.level} пока не взят</h2>
        <p class="ms-subtitle">Лаоша продержался ${session.qIndex + 1} из ${session.questions.length} вопросов. Разбери ошибки и попробуй снова!</p>
        <div class="ms-stats-row">
          <div><b>${session.correct}</b><span>верных ответов</span></div>
          <div><b>${session.bestStreak}</b><span>лучшая серия</span></div>
        </div>
        ${renderMissed()}
        <div class="ms-btn-row is-center">
          <button class="btn btn-primary" type="button" data-ms-action="retry-level">Попробовать снова</button>
          <button class="btn btn-outline" type="button" data-ms-action="share" data-share-level="${stage}">
            Поделиться результатом (ур. ${stage})
          </button>
          <button class="btn btn-outline" type="button" data-ms-action="back-hub">К карте уровней</button>
        </div>
        <p class="channel-invite">Разбор похожей ловушки часто появляется в <a href="https://max.ru/channel_Laosha_cn" target="_blank" rel="noopener" data-channel-place="marathon">канале в MAX</a>.</p>
        ${session.shareNotice ? `<p class="ms-notice">${esc(session.shareNotice)}</p>` : ''}
      </div>`;
  }

  root.addEventListener('click', async (event) => {
    const levelBtn = event.target.closest('[data-ms-level]');
    if (levelBtn) {
      const num = Number(levelBtn.dataset.msLevel);
      const unlocked = session.progress.highestUnlocked || 1;
      if (num > unlocked) {
        session.lockHint = `Уровень ${num} откроется после прохождения уровня ${num - 1}.`;
        render();
        return;
      }
      session.selectedLevel = num;
      session.levelCfg = getMarathonLevel(num);
      session.lockHint = '';
      session.shareNotice = '';
      render();
      return;
    }

    const optBtn = event.target.closest('[data-ms-opt]');
    if (optBtn) {
      answerOption(Number(optBtn.dataset.msOpt));
      return;
    }

    const actBtn = event.target.closest('[data-ms-action]');
    if (!actBtn) return;
    const action = actBtn.dataset.msAction;
    if (action === 'start-level') {
      startLevel(session.selectedLevel);
    } else if (action === 'retry-level') {
      startLevel(session.levelCfg.level);
    } else if (action === 'next-level') {
      startLevel(Math.min(10, session.levelCfg.level + 1));
    } else if (action === 'abort' || action === 'back-hub') {
      if (session.screen === 'playing' && (session.correct > 0 || wrongAnswers > 0)) reportAnswers();
      stopTimers();
      session.screen = 'hub';
      session.shareNotice = '';
      render();
    } else if (action === 'practice-missed') {
      practiceMissed();
    } else if (action === 'share') {
      goal('marathon_share', { level: Number(actBtn.dataset.shareLevel) || currentWarriorStage(session.progress) });
      const stage = Number(actBtn.dataset.shareLevel) || currentWarriorStage(session.progress);
      const lvl = getMarathonLevel(stage);
      const url = buildMarathonShareUrl({
        level: stage,
        score: session.correct || undefined,
        total: session.questions?.length || undefined,
        origin,
      });
      const text = `Мой Лаоша дошёл до ${stage} уровня («${lvl.rank}») в Марафоне китайского воина! Сможешь выше?`;
      const payload = `${text} ${url}`;
      const copyPayload = async () => {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(payload);
            return true;
          }
        } catch {
          /* clipboard can be blocked in embedded browsers */
        }
        try {
          const area = document.createElement('textarea');
          area.value = payload;
          area.setAttribute('readonly', '');
          area.style.position = 'fixed';
          area.style.left = '-9999px';
          document.body.appendChild(area);
          area.select();
          const ok = document.execCommand('copy');
          area.remove();
          return Boolean(ok);
        } catch {
          return false;
        }
      };
      let shared = false;
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title: 'Марафон китайского воина — Лаоша', text, url });
          session.shareNotice = 'Ссылка отправлена!';
          shared = true;
        } catch (error) {
          // Cancel or a WebView rejection: fall through to copying the link
          // so the tap always has a visible result.
          void error;
        }
      }
      if (!shared) {
        const copied = await copyPayload();
        session.shareNotice = copied
          ? 'Ссылка скопирована в буфер — отправь другу!'
          : `Ссылка: ${url}`;
      }
      render();
    }
  });

  window.addEventListener('keydown', (event) => {
    if (session.screen !== 'playing' || session.answered) return;
    const n = Number(event.key);
    const q = session.questions[session.qIndex];
    if (n >= 1 && n <= (q?.options?.length || 0)) {
      event.preventDefault();
      answerOption(n - 1);
    }
  });

  if (acceptBtn) {
    acceptBtn.addEventListener('click', () => {
      startLevel(1);
      root.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  if (root.dataset.challengeLevel) {
    const params = { level: Number(root.dataset.challengeLevel) };
    try {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('score')) params.score = Number(qs.get('score'));
    } catch {
      /* ignore */
    }
    goal('marathon_challenge_open', params);
  }

  render();
}
