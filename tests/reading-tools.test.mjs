import test, {before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createAppServer,segmentChineseText} from '../server/index.js';
import {resolveList} from '../server/recognition.js';
import {readings} from '../data/readings.js';
import {reader} from '../server/views/reading.js';

const {db,server} = createAppServer({dbPath:':memory:'});
let origin;
before(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  origin = 'http://127.0.0.1:'+server.address().port;
});
after(()=>{server.close();db.close();});
const resolve = q=>resolveList(db,q).map(g=>g.hanzi || g.options.map(w=>w.hanzi));

test('Mixed list preserves meaningful groups',()=>{
  assert.deepEqual(resolve('чай, ni3 hao3, 谢谢\nдомашнее задание'),[['茶'],['你好'],'谢谢',['作业']]);
  for (const q of ['ni3hao3','nǐ hǎo','nǐhǎo']) assert.deepEqual(resolve(q),[['你好']]);
  for (const q of ['lü4','lv4','lu:4']) assert.deepEqual(resolve(q),[['绿']]);
});
test('Tone selection and unresolved terms',()=>{
  assert.ok(resolve('ma')[0].length>=5);
  assert.deepEqual(resolve('mǎ, ma3, ma5, ыыы'),[['马'],['马'],['吗'],[]]);
});
test('Words retain their pronunciation in sentences',()=>{
  const {tokens}=segmentChineseText(db,'我去银行，听音乐。哪儿？');
  for (const [word,py] of [['银行','yín háng'],['音乐','yīn yuè'],['哪儿','nǎr']]) {
    assert.equal(tokens.find(t=>t.hanzi===word)?.pinyin,py);
  }
});
test('Recognition API bounds and grouping',async()=>{
  const api = q=>fetch(origin+'/api/public/recognize?text='+encodeURIComponent(q));
  assert.equal((await api('茶'.repeat(601))).status,400);
  assert.equal((await (await api('чай')).json()).groups[0].options[0].hanzi,'茶');
});
test('Library pages, quiz evidence, translation coverage and sitemap',async()=>{
  const sitemap=await (await fetch(origin+'/sitemap.xml')).text();
  const index=await (await fetch(origin+'/reading/')).text();
  assert.equal(new Set(readings.map(r=>r.slug)).size,6);
  for(const r of readings) {
    const path='/reading/'+r.slug+'/';
    assert.ok(index.includes(path) && sitemap.includes(path));
    const page=await (await fetch(origin+path)).text();
    assert.ok(page.includes('data-placement="reading"') && page.includes('/js/reading.js'));
    const {runs,questions}=JSON.parse(page.match(/id="read-data">(.+?)<\/script>/)[1]);
    for(const [part,tokens] of Object.entries(runs)) {
      assert.equal(tokens.map(t=>t.hanzi).join(''),part);
      for(const t of tokens) assert.ok(t.ru && t.pinyin!=='—',t.hanzi);
    }
    assert.equal(questions.length,2);
    for(const [,a,b,c,proof] of questions) {
      assert.equal(new Set([a,b,c]).size,3);
      assert.ok(r.text.includes(proof),proof);
    }
  }
  assert.equal((await fetch(origin+'/reading/missing/')).status,404);
});
test('Journal pages include practice and a contextual channel link',async()=>{
  const {slug}=db.prepare('SELECT slug FROM articles WHERE published = 1 LIMIT 1').get();
  const html=await (await fetch(origin+'/journal/'+slug)).text();
  for(const value of ['id="read-quiz"','data-placement="journal"','data-placement="footer"','/js/reading.js']) assert.ok(html.includes(value));
});
test('Dictionary values cannot escape the embedded reader data',()=>{
  const html=reader('茶',()=>({tokens:[{hanzi:'茶',ru:'</script><b>test</b>'}]}));
  assert.ok(!html.includes('<b>test</b>'));
});
