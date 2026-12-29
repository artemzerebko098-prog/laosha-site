(() => {
  const el = id => document.getElementById('read-'+id);
  if (!el('data')) return;
  const {runs, questions} = JSON.parse(el('data').textContent);
  const dialog = document.getElementById('word-dialog');
  const key = 'laosha.reading.v1';
  function saved() {
    const list = JSON.parse(localStorage.getItem(key) || '[]');
    return list.filter(w=>typeof w?.hanzi==='string');
  }
  function button(label, action, style='btn btn-outline') {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = style;
    b.textContent = label;
    b.onclick = action;
    return b;
  }
  function showSaved() {
    const box = el('saved');
    try {
      const list = saved();
      box.hidden = !list.length;
      box.querySelector('div').replaceChildren(...list.map(w=>wordButton(w)));
      const link = box.querySelector('a');
      const recent = list.slice(-40).map(w=>w.hanzi).join(' ');
      link.href = '/tools/worksheets/?words='+encodeURIComponent(recent);
      link.textContent = list.length>40 ? 'Последние 40 слов в прописи →' : 'В прописи →';
    } catch { box.hidden = true; }
  }
  function openWord(w) {
    el('word').textContent = w.hanzi;
    el('meaning').textContent = w.pinyin+' · '+(w.ru || 'Перевода пока нет');
    el('audio').hidden = !('speechSynthesis' in window);
    el('audio').onclick = () => window.laoshaSpeak(w.hanzi);
    const save = el('save');
    function update(toggle) {
      try {
        const list = saved();
        let present = list.some(v=>v.hanzi===w.hanzi);
        if (toggle) {
          localStorage.setItem(key,JSON.stringify(present ? list.filter(v=>v.hanzi!==w.hanzi) : [...list,w]));
          present = !present;
          showSaved();
        }
        save.disabled = false;
        save.textContent = present ? 'Убрать из моих слов' : 'Сохранить слово';
        el('status').textContent = present ? 'Сохранено в этом браузере' : '';
      } catch {
        save.disabled = true;
        save.textContent = 'Сохранить слово';
        el('status').textContent = 'Хранилище браузера недоступно';
      }
    }
    update(false);
    save.onclick = () => update(true);
    dialog.showModal();
  }
  el('close').onclick = () => dialog.close();
  window.addEventListener('storage', showSaved);
  showSaved();
  function wordButton(w) {
    const b = button(w.hanzi,()=>openWord(w),'read-token');
    b.lang = 'zh-CN';
    return b;
  }

  const prose = document.querySelector('.prose');
  const walker = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT);
  const nodes = [], vocab = new Map();
  while (walker.nextNode()) {
    if (!walker.currentNode.parentElement.closest('a,button,code,script,style')) nodes.push(walker.currentNode);
  }
  for (const node of nodes) {
    const parts = node.data.split(/(\p{Script=Han}+)/gu);
    if (parts.length===1) continue;
    node.replaceWith(...parts.flatMap(part=>{
      if (!runs[part]) return [part];
      return runs[part].map(w=>{
        if (w.ru) vocab.set(w.hanzi,w);
        return wordButton(w);
      });
    }));
  }
  if (prose.querySelector('.read-token')) {
    const hint = document.createElement('p');
    hint.className = 'muted';
    hint.textContent = 'Нажмите на подчеркнутое слово, чтобы узнать произношение, перевод и сохранить его.';
    prose.before(hint);
  }
  const words = [...vocab.values()].sort((a,b)=>b.hanzi.length-a.hanzi.length);
  const quiz = questions || words.slice(0,3).map(w=>{
    const other = [...new Set(words.map(v=>v.ru))].filter(ru=>ru!==w.ru);
    return ['Что значит '+w.hanzi+'?',w.ru,other[0],other[1],w.hanzi+' · '+w.pinyin];
  }).filter(q=>q[3]);
  if (!quiz.length) return;
  const box = el('quiz');
  let score;
  function ask(i) {
    if (!i) score=0;
    const title = document.createElement('h3');
    const actions = document.createElement('div');
    actions.className = 'tool-actions';
    const note = document.createElement('p');
    note.setAttribute('role','status');
    box.replaceChildren(title,actions,note);
    if (i===quiz.length) {
      title.textContent = 'Правильных ответов '+score+' из '+quiz.length;
      actions.append(button('Повторить',()=>ask(0)));
    } else {
      const [prompt,correct,b,c,proof] = quiz[i];
      title.textContent = (i+1)+'/'+quiz.length+' · '+prompt;
      const options = [b,c];
      options.splice(Math.floor(Math.random()*3),0,correct);
      for (const option of options) actions.append(button(option,()=>{
        if (option===correct) score++;
        note.textContent = (option===correct?'Верно. ':'Правильный ответ — '+correct+'. ')+proof;
        const next = button(i+1===quiz.length?'Результат':'Дальше',()=>ask(i+1),'btn btn-primary');
        actions.replaceChildren(next);
        next.focus({preventScroll:true});
      }));
    }
    if (i) actions.firstChild.focus({preventScroll:true});
  }
  ask(0);
})();
