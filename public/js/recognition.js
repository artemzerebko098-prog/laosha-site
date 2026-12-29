// Each tool keeps its own choices. Do not silently pick a homophone.
window.laoshaReader = function (panel, refresh) {
  let previous, groups, controller;
  return async function read(text) {
    controller?.abort();
    controller = new AbortController();
    const {signal} = controller;
    async function query(endpoint, text) {
      const res = await fetch('/api/public/' + endpoint + '?text=' + encodeURIComponent(text), {signal});
      if (!res.ok) throw new Error('request');
      return res.json();
    }
    if (text !== previous) {
      panel.replaceChildren();
      previous = null;
      if (text.length > 600) {
        panel.textContent = 'Больше 600 символов. Раздели список на части.';
        return null;
      }
      const mixed = /[\p{Script=Latin}\p{Script=Cyrillic}]/u.test(text);
      const data = mixed ? await query('recognize', text) : {groups:[{hanzi:text}]};
      if (signal.aborted) return null;
      groups = data.groups;
      previous = text;
      for (const item of groups) {
        if (item.hanzi) continue;
        if (!item.options.length) {
          const note = document.createElement('p');
          note.textContent = 'Не найдено «' + item.raw + '». Замени это слово иероглифами или убери из списка.';
          panel.append(note);
        } else if (item.options.length === 1) {
          item.hanzi = item.options[0].hanzi;
        } else {
          const label = document.createElement('label');
          label.textContent = 'Уточни «' + item.raw + '» ';
          const select = document.createElement('select');
          select.add(new Option('Выбери значение',''));
          for (const w of item.options) select.add(new Option(w.hanzi+' · '+w.pinyin+' · '+w.ru,w.hanzi));
          select.onchange = () => { item.hanzi = select.value; refresh(); };
          label.append(select);
          panel.append(label);
        }
      }
    }
    if (!groups.length || groups.some(i=>!i.hanzi)) return null;
    const chinese = groups.map(i=>i.hanzi).join(' ');
    if (chinese.length>600) {
      panel.textContent='После перевода больше 600 символов. Раздели список на части.';
      previous=null;
      return null;
    }
    if (!/\p{Script=Han}/u.test(chinese)) return null;
    return {...await query('pinyin',chinese),chinese};
  };
};
