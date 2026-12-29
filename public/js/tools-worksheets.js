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
  if (!input || !rowsEl) return;

  const ROWS_PER_PAGE = 12;
  const headerTemplateHtml = firstSheet?.querySelector('.ws-sheet-header')?.outerHTML || '';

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

  const read = window.laoshaReader(document.getElementById('ws-choices'), render);
  async function render() {
    const token = ++renderToken;
    const raw = input.value.trim();
    const gridType = gridSelect.value;
    const traceCount = Number(traceSelect.value) || 3;
    const showPy = pinyinCheck.checked;
    const showRu = ruCheck.checked;

    printBtn.disabled = true;
    statusEl.textContent = 'Обновляем листы…';
    let data;
    let failed = false;
    try { data = await read(raw); } catch { failed = true; }
    if (token !== renderToken) return;
    const tokens = (data?.tokens || []).filter(t=>t.hanzi);
    if (!tokens.length) {
      sheetsContainer.querySelectorAll('[data-extra-sheet]').forEach(el=>el.remove());
      rowsEl.textContent = failed ? 'Не удалось загрузить слова. Проверь соединение и повтори ввод.' :
        raw ? 'Проверь список слов выше.' : 'Добавь слова для прописи.';
      previewToken++;
      if (previewEl) previewEl.hidden = true;
      statusEl.textContent = 'Нет готовых листов';
      return;
    }
    const pages = [[]];
    for (const tok of tokens) {
      const chars = [...tok.hanzi];
      let page = pages.at(-1);
      if (page.length && page.length + chars.length > ROWS_PER_PAGE) {
        page = [];
        pages.push(page);
      }
      const parts = tok.pinyin.split(/\s+/);
      const erhua = tok.hanzi.endsWith('儿') && parts.length < chars.length;
      for (const [idx, char] of chars.entries()) {
        if (page.length === ROWS_PER_PAGE) {
          page = [];
          pages.push(page);
        }
        page.push({char, py: erhua ? (idx ? '' : tok.pinyin.replace(/\s/g,'')) : parts[idx] || '',
          ru: idx === 0 ? tok.ru : ''});
      }
    }
    const rowEntries = pages.flat();
    printBtn.disabled = false;
    const renderOpts = { gridType, traceCount, showPy, showRu };

    if (sheetsContainer && firstSheet) {
      // Remove any extra sheets from previous render while keeping firstSheet & #ws-rows intact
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
    const totalPages = pages.length;
    if (statusEl) {
      statusEl.textContent =
        totalChars + ' ' + pluralRu(totalChars, 'знак', 'знака', 'знаков') +
        ' · ' +
        totalPages + ' ' + pluralRu(totalPages, 'лист', 'листа', 'листов') + ' А4 · Готово к печати';
    }
    if (showRu && tokens.some(t=>!t.ru)) statusEl.textContent += ' · Для части знаков нет перевода';
    renderStrokePreview(rowEntries);
  }

  // Экранный предпросмотр порядка черт (в печать А4 не попадает)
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
    renderToken++;
    printBtn.disabled = true;
    clearTimeout(timer);
    timer = setTimeout(render, 150);
  }

  [input, gridSelect, traceSelect, pinyinCheck, ruCheck].forEach((el) => {
    if (!el) return;
    el.addEventListener('input', schedule);
    el.addEventListener('change', schedule);
  });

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
