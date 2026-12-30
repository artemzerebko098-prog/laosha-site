(() => {
  const input = document.getElementById('ws-input');
  const gridSelect = document.getElementById('ws-grid');
  const traceSelect = document.getElementById('ws-trace');
  const pinyinCheck = document.getElementById('ws-pinyin');
  const ruCheck = document.getElementById('ws-ru');
  const sheetsContainer = document.getElementById('ws-sheets');
  const firstSheet = document.getElementById('ws-sheet');
  const rowsEl = document.getElementById('ws-rows');
  const printBtn = document.getElementById('ws-print-btn');
  const statusEl = document.getElementById('ws-status');
  const recognizeEl = document.getElementById('ws-recognize');
  const noticeEl = document.getElementById('ws-notice');
  if (!input || !rowsEl) return;

  const appRoot = document.querySelector('[data-worksheets-app]');
  const ROWS_PER_PAGE = Number(appRoot && appRoot.getAttribute('data-rows-per-page')) || 12;
  const emptyHintEl = document.getElementById('ws-empty-hint');
  const headerTemplateHtml = firstSheet?.querySelector('.ws-sheet-header')?.outerHTML || '';
  let currentWords = [];

  function pluralRu(n, one, few, many) {
    const abs = Math.abs(Number(n) || 0);
    const mod10 = abs % 10;
    const mod100 = abs % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
    return many;
  }

  function escHtml(t) {
    return String(t || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }

  function cellSvg(char, mode, gridType) {
    const diag =
      gridType === 'mi'
        ? '<line x1="2" y1="2" x2="98" y2="98" stroke="#E5E0D6" stroke-width="1" stroke-dasharray="3 3" />' +
          '<line x1="98" y1="2" x2="2" y2="98" stroke="#E5E0D6" stroke-width="1" stroke-dasharray="3 3" />'
        : '';
    let textEl = '';
    if (mode === 'guide') {
      textEl = '<text x="50" y="72" text-anchor="middle" font-size="64" font-family="\'Noto Sans SC\', sans-serif" fill="#20232B">' + escHtml(char) + '</text>';
    } else if (mode === 'trace') {
      textEl = '<text x="50" y="72" text-anchor="middle" font-size="64" font-family="\'Noto Sans SC\', sans-serif" fill="#D4CFC5">' + escHtml(char) + '</text>';
    }
    return (
      '<svg viewBox="0 0 100 100">' +
      '<rect x="1.5" y="1.5" width="97" height="97" fill="#FFFFFF" stroke="#B8B2A6" stroke-width="1.8" />' +
      '<line x1="50" y1="1.5" x2="50" y2="98.5" stroke="#E5E0D6" stroke-width="1" stroke-dasharray="4 4" />' +
      '<line x1="1.5" y1="50" x2="98.5" y2="50" stroke="#E5E0D6" stroke-width="1" stroke-dasharray="4 4" />' +
      diag +
      textEl +
      '</svg>'
    );
  }

  function paginate(words) {
    const pages = [];
    let current = [];
    for (const word of words) {
      const chars = [...String(word.hanzi || '')].filter((ch) => /\p{Script=Han}/u.test(ch));
      if (!chars.length) continue;
      const rows = chars.map((ch, idx) => ({
        char: ch,
        py: idx === 0 ? word.pinyin || '' : '',
        ru: idx === 0 ? word.ru || '' : '',
      }));
      if (rows.length > ROWS_PER_PAGE) {
        if (current.length) {
          pages.push(current);
          current = [];
        }
        for (let i = 0; i < rows.length; i += ROWS_PER_PAGE) pages.push(rows.slice(i, i + ROWS_PER_PAGE));
        continue;
      }
      if (current.length && current.length + rows.length > ROWS_PER_PAGE) {
        pages.push(current);
        current = [];
      }
      current.push(...rows);
    }
    if (current.length) pages.push(current);
    return pages;
  }

  function setPrintEnabled(enabled, hint) {
    if (printBtn) {
      printBtn.disabled = !enabled;
      printBtn.setAttribute('aria-disabled', enabled ? 'false' : 'true');
    }
    if (emptyHintEl) {
      emptyHintEl.hidden = enabled;
      if (!enabled && hint) emptyHintEl.textContent = hint;
    }
  }

  function renderRowsHtml(entries, { gridType, traceCount, showPy, showRu }) {
    return entries
      .map((entry) => {
        const cells = [];
        for (let i = 0; i < 10; i += 1) {
          const mode = i === 0 ? 'guide' : i <= traceCount ? 'trace' : 'blank';
          cells.push('<div class="ws-cell">' + cellSvg(entry.char, mode, gridType) + '</div>');
        }
        const head =
          showPy || showRu
            ? '<div class="ws-row-head">' +
              (showPy && entry.py ? '<span class="ws-row-py">' + escHtml(entry.py) + '</span>' : '') +
              (showRu && entry.ru ? '<span class="ws-row-ru">' + escHtml(entry.ru) + '</span>' : '') +
              '</div>'
            : '';
        return '<div class="ws-row">' + head + '<div class="ws-cells">' + cells.join('') + '</div></div>';
      })
      .join('');
  }

  let timer = null;
  let renderToken = 0;
  const goal = (name, params) => {
    try {
      if (typeof window.laoshaGoal === 'function') window.laoshaGoal(name, params);
    } catch {}
  };

  function flattenCandidates(item) {
    if (!item || !item.candidates) return [];
    if (item.candidates[0] && item.candidates[0].hanzi) return item.candidates;
    return [].concat(...item.candidates);
  }

  function renderRecognize(ambiguous) {
    if (!recognizeEl) return;
    const choices = ambiguous || [];
    if (!currentWords.length && !choices.length) {
      recognizeEl.hidden = true;
      recognizeEl.innerHTML = '';
      return;
    }
    recognizeEl.hidden = false;
    recognizeEl.innerHTML =
      (currentWords.length
        ? '<h2>Распознанные слова</h2>' +
          '<p class="muted">Проверь список до печати. Можно убрать слово или поправить перевод и пиньинь.</p>' +
          currentWords
            .map(
              (w, i) =>
                '<div class="ws-word-edit" data-ws-word="' + i + '">' +
                '<span class="zh">' + escHtml(w.hanzi) + '</span>' +
                '<input data-edit-py="' + i + '" value="' + escHtml(w.pinyin || '') + '" aria-label="Пиньинь" />' +
                '<input data-edit-ru="' + i + '" value="' + escHtml(w.ru || '') + '" aria-label="Перевод" />' +
                '<button type="button" class="btn btn-outline btn-sm" data-drop-word="' + i + '">Убрать</button>' +
                '</div>',
            )
            .join('')
        : '') +
      choices
        .map((item) => {
          const flat = flattenCandidates(item);
          return (
            '<div class="ws-ambig"><p>Что имелось в виду в «' + escHtml(item.input) + '»?</p>' +
            flat
              .map(
                (c) =>
                  '<button type="button" class="chip-btn" data-pick-ambig="' + escHtml(c.hanzi) + '" data-py="' + escHtml(c.pinyin) + '" data-ru="' + escHtml(c.ru) + '">' +
                  escHtml(c.hanzi + ' · ' + c.pinyin + ' · ' + c.ru) +
                  '</button>',
              )
              .join('') +
            '</div>'
          );
        })
        .join('');
  }

  function paintSheets() {
    const gridType = gridSelect.value;
    const traceCount = Number(traceSelect.value) || 3;
    const showPy = pinyinCheck.checked;
    const showRu = ruCheck.checked;
    const pages = paginate(currentWords);
    const renderOpts = { gridType, traceCount, showPy, showRu };
    const rowEntries = pages.flat();

    if (!rowEntries.length) {
      if (sheetsContainer && firstSheet) {
        sheetsContainer.innerHTML = '';
        sheetsContainer.appendChild(firstSheet);
      }
      rowsEl.innerHTML = '<p class="muted">Введи слова иероглифами, пиньинем или по-русски.</p>';
      if (previewEl) previewEl.hidden = true;
      if (statusEl) statusEl.textContent = '0 знаков · 0 листов А4';
      setPrintEnabled(false, 'Нечего печатать: сначала распознай хотя бы один иероглиф. Если слова нет в словаре, впиши его иероглифами.');
      return;
    }

    if (sheetsContainer && firstSheet) {
      sheetsContainer.querySelectorAll('.worksheet-sheet[data-extra-sheet]').forEach((el) => el.remove());
      const firstSub = firstSheet.querySelector('.ws-sheet-sub');
      if (firstSub) {
        firstSub.textContent = pages.length > 1
          ? 'Лист 1 из ' + pages.length + ' · А4 · словарь и озвучка на laosha-cn.ru'
          : 'Лист А4 · словарь и озвучка на laosha-cn.ru';
      }
      rowsEl.innerHTML = renderRowsHtml(pages[0] || [], renderOpts);

      for (let p = 1; p < pages.length; p += 1) {
        const sheet = document.createElement('div');
        sheet.className = 'worksheet-sheet';
        sheet.setAttribute('data-extra-sheet', String(p + 1));
        sheet.setAttribute('aria-label', 'Лист прописей А4 №' + (p + 1));
        sheet.innerHTML =
          headerTemplateHtml +
          '<div class="ws-rows">' + renderRowsHtml(pages[p], renderOpts) + '</div>';
        const sub = sheet.querySelector('.ws-sheet-sub');
        if (sub) {
          sub.textContent = 'Лист ' + (p + 1) + ' из ' + pages.length + ' · А4 · словарь и озвучка на laosha-cn.ru';
        }
        sheetsContainer.appendChild(sheet);
      }
    } else {
      rowsEl.innerHTML = renderRowsHtml(rowEntries, renderOpts);
    }

    const totalChars = rowEntries.length;
    const totalPages = pages.length || 1;
    if (statusEl) {
      statusEl.textContent =
        totalChars + ' ' + pluralRu(totalChars, 'знак', 'знака', 'знаков') +
        ' · ' +
        totalPages + ' ' + pluralRu(totalPages, 'лист', 'листа', 'листов') + ' А4 · Готово к печати';
    }
    setPrintEnabled(true);
    renderStrokePreview(rowEntries);
  }

  async function render() {
    const token = ++renderToken;
    const raw = input.value.trim();
    if (!raw) {
      currentWords = [];
      renderRecognize();
      paintSheets();
      if (noticeEl) noticeEl.hidden = true;
      return;
    }

    if (statusEl) statusEl.textContent = 'Распознаём слова…';
    let data = null;
    try {
      const res = await fetch('/api/public/recognize?text=' + encodeURIComponent(raw));
      data = await res.json();
    } catch {
      data = null;
    }
    if (token !== renderToken) return;

    const words = [];
    const notes = [];
    if (data && Array.isArray(data.items)) {
      data.items.forEach((item, idx) => {
        if (item.status === 'ok' || item.status === 'partial') {
          (item.words || []).forEach((w) => words.push({ hanzi: w.hanzi, pinyin: w.pinyin, ru: w.ru || '' }));
          if (item.unknown && item.unknown.length) notes.push('Не разобрали: ' + item.unknown.join(', '));
        } else if (item.status === 'ambiguous' || item.status === 'choice') {
          notes.push('Для «' + item.input + '» есть несколько вариантов — выбери нужный.');
        } else if (item.input) {
          notes.push('Не распознали: ' + item.input);
        }
      });
      currentWords = words;
      renderRecognize(data.ambiguous || []);
    } else {
      const hanziChars = [...raw].filter((ch) => /\p{Script=Han}/u.test(ch));
      currentWords = hanziChars.map((ch) => ({ hanzi: ch, pinyin: '', ru: '' }));
      renderRecognize();
    }

    if (noticeEl) {
      const missing = currentWords.filter((w) => !w.ru).map((w) => w.hanzi);
      const allNotes = notes.concat(missing.length ? ['Нет надёжного перевода: ' + missing.join(', ') + '. Можно вписать свой.'] : []);
      if (allNotes.length) {
        noticeEl.hidden = false;
        noticeEl.textContent = allNotes.join(' ');
      } else {
        noticeEl.hidden = true;
      }
    }
    paintSheets();
  }

  const previewEl = document.getElementById('ws-stroke-preview');
  const previewChars = document.getElementById('ws-stroke-chars');
  const strokeCache = {};
  const GRID =
    '<rect x="6" y="6" width="1012" height="1012" rx="40" fill="#FFFFFF" stroke="#D8D2C5" stroke-width="12" />' +
    '<line x1="512" y1="6" x2="512" y2="1018" stroke="#E5E0D6" stroke-width="8" stroke-dasharray="36 36" />' +
    '<line x1="6" y1="512" x2="1018" y2="512" stroke="#E5E0D6" stroke-width="8" stroke-dasharray="36 36" />';
  let previewToken = 0;
  function loadStrokes(ch) {
    if (strokeCache[ch]) return strokeCache[ch];
    strokeCache[ch] = fetch('/api/strokes/' + encodeURIComponent(ch))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    return strokeCache[ch];
  }
  async function renderStrokePreview(entries) {
    if (!previewEl || !previewChars) return;
    const token = ++previewToken;
    const seen = new Set();
    const uniq = [];
    entries.forEach((e) => {
      if (!seen.has(e.char)) {
        seen.add(e.char);
        uniq.push(e);
      }
    });
    const loaded = await Promise.all(uniq.map((e) => loadStrokes(e.char)));
    if (token !== previewToken) return;
    const html = uniq
      .map((e, i) => {
        const d = loaded[i];
        if (!d || !d.strokes) return '';
        const tiles = d.strokes
          .map((_s, k) => {
            let paths = '';
            for (let j = 0; j <= k; j += 1) paths += '<path d="' + d.strokes[j] + '" class="' + (j === k ? 'st-current' : 'st-done') + '" />';
            return (
              '<span class="stroke-step">' +
              '<svg class="stroke-svg" viewBox="0 0 1024 1024" aria-hidden="true">' + GRID +
              '<g transform="translate(0, 900) scale(1, -1)">' + paths + '</g></svg>' +
              '<span class="stroke-step-num">' + (k + 1) + '</span></span>'
            );
          })
          .join('');
        const n = d.strokes.length;
        return (
          '<div class="ws-stroke-char"><div class="ws-stroke-char-label"><span class="zh">' + escHtml(e.char) + '</span>' +
          '<small>' + n + ' ' + pluralRu(n, 'черта', 'черты', 'черт') + '</small></div>' +
          '<div class="stroke-steps">' + tiles + '</div></div>'
        );
      })
      .join('');
    previewChars.innerHTML = html;
    previewEl.hidden = !html;
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(render, 150);
  }

  [input, gridSelect, traceSelect, pinyinCheck, ruCheck].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', schedule);
    if (el !== input) el.addEventListener('change', schedule);
  });

  if (recognizeEl) {
    recognizeEl.addEventListener('click', (e) => {
      const drop = e.target.closest('[data-drop-word]');
      if (drop) {
        currentWords.splice(Number(drop.getAttribute('data-drop-word')), 1);
        renderRecognize();
        paintSheets();
        return;
      }
      const pick = e.target.closest('[data-pick-ambig]');
      if (pick) {
        e.preventDefault();
        currentWords.push({
          hanzi: pick.getAttribute('data-pick-ambig'),
          pinyin: pick.getAttribute('data-py') || '',
          ru: pick.getAttribute('data-ru') || '',
        });
        const chosen = pick.getAttribute('data-pick-ambig') || '';
        if (chosen) input.value = (input.value.trim() + ' ' + chosen).trim();
        pick.parentElement.remove();
        const left = [...recognizeEl.querySelectorAll('.ws-ambig')].map((box) => ({
          input: (box.querySelector('p')?.textContent || '').replace(/^Что имелось в виду в «|»\?$/g, ''),
          candidates: [...box.querySelectorAll('[data-pick-ambig]')].map((btn) => ({
            hanzi: btn.getAttribute('data-pick-ambig'),
            pinyin: btn.getAttribute('data-py'),
            ru: btn.getAttribute('data-ru'),
          })),
        }));
        renderRecognize(left);
        if (noticeEl && !left.length) noticeEl.hidden = true;
        paintSheets();
      }
    });
    recognizeEl.addEventListener('input', (e) => {
      const py = e.target.getAttribute('data-edit-py');
      const ru = e.target.getAttribute('data-edit-ru');
      if (py != null && currentWords[py]) currentWords[py].pinyin = e.target.value;
      if (ru != null && currentWords[ru]) currentWords[ru].ru = e.target.value;
      paintSheets();
    });
  }

  document.querySelectorAll('[data-ws-preset], [data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = btn.getAttribute('data-ws-preset') || btn.getAttribute('data-preset') || '';
      input.value = val;
      clearTimeout(timer);
      render();
      goal('worksheet_preset', { name: (btn.textContent || '').trim() || val });
    });
  });

  if (printBtn) {
    printBtn.addEventListener('click', () => {
      if (printBtn.disabled) return;
      try {
        const chars = document.querySelectorAll('#ws-sheets .ws-row').length;
        const pages = chars ? document.querySelectorAll('#ws-sheets .worksheet-sheet').length : 0;
        goal('worksheet_print', { chars, pages });
      } catch {}
      window.print();
    });
  }
  render();
})();
