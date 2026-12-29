import { numberedToMarked, plainPinyin } from '../shared/pinyin.js';

// Extra readings for tools. No synthetic dictionary URLs or exam levels.
const extras = [
  ['绿','lǜ','зеленый'], ['绿色','lǜ sè','зеленый цвет'], ['女','nǚ','женщина; женский'],
  ['杯','bēi','чашка; стакан'], ['下面','xià miàn','внизу; под'], ['见','jiàn','видеться'],
  ['接','jiē','встречать'], ['外面','wài miàn','на улице; снаружи'], ['点儿','diǎnr','немного'],
  ['门口','mén kǒu','у входа'], ['买单','mǎi dān','оплатить счет'],
  ['银行','yín háng','банк'], ['音乐','yīn yuè','музыка'], ['重庆','chóng qìng','Чунцин'],
  ['世界','shì jiè','мир'], ['地铁','dì tiě','метро'], ['酒店','jiǔ diàn','отель'],
  ['公交车','gōng jiāo chē','автобус'], ['护照','hù zhào','загранпаспорт; паспорт'],
  ['车票','chē piào','билет на транспорт'], ['药店','yào diàn','аптека'], ['警察','jǐng chá','полицейский'],
  ['过敏','guò mǐn','аллергия'], ['付款','fù kuǎn','оплачивать'], ['微信','wēi xìn','WeChat'],
  ['支付宝','zhī fù bǎo','Alipay'], ['二维码','èr wéi mǎ','QR-код'], ['结账','jié zhàng','оплатить счёт'],
  ['作业','zuò yè','домашнее задание'], ['拼音','pīn yīn','пиньинь'], ['充电器','chōng diàn qì','зарядное устройство'],
  ['密码','mì mǎ','пароль'], ['网络','wǎng luò','интернет; сеть'], ['多少钱','duō shao qián','сколько стоит'],
  ['不要','bú yào','не надо'], ['行长','háng zhǎng','директор банка'], ['自行车','zì xíng chē','велосипед'],
  ['长大','zhǎng dà','вырасти'], ['长城','cháng chéng','Великая Китайская стена'],
  ['这儿','zhèr','здесь'], ['哪儿','nǎr','где'],
].map(([hanzi,pinyin,ru])=>({hanzi,pinyin,ru}));

export function lexicon(db) {
  const words = db.prepare('SELECT hanzi, pinyin, ru, slug, hsk FROM words WHERE published = 1').all();
  const map = new Map(extras.map(w=>[w.hanzi,w]));
  for (const w of words) if (!map.get(w.hanzi)?.slug) map.set(w.hanzi,w);
  return map;
}

export function toneKey(text) {
  const s = text.normalize('NFC').toLowerCase().replaceAll('u:', 'ü').replaceAll('v','ü');
  return (/[1-5]/.test(s) ? numberedToMarked(s) : s).replace(/[\s'’]/g,'');
}

const normal = s=>s.toLowerCase().replaceAll('ё','е').trim().replace(/\s+/g,' ');
export function resolveList(db, text) {
  const words = lexicon(db);
  const index = new Map();
  function add(key,w) {
    if (!key) return;
    if (!index.has(key)) index.set(key,[]);
    if (!index.get(key).includes(w)) index.get(key).push(w);
  }
  for (const w of words.values()) {
    add(plainPinyin(w.pinyin),w);
    for (const part of w.ru.split(/[;,]/)) {
      add(normal(part),w);
      add(normal(part.replace(/\([^)]*\)/g,'')),w);
    }
  }
  for (const [alias,h] of Object.entries({кот:'猫',кошка:'猫',мама:'妈妈',папа:'爸爸',вичат:'微信',алипей:'支付宝'})) {
    if (words.has(h)) add(alias,words.get(h));
  }
  const groups=[];
  for(const chunk of text.normalize('NFC').match(/[\p{Script=Han}]+|[\p{Script=Latin}1-5ü:’' -]+|[а-яёА-ЯЁ -]+|[^\s,;，。.!?！？、；:：—«»“”()（）]/gu)||[]) {
    if (!chunk.trim()) continue;
    if (/\p{Script=Han}/u.test(chunk)) { groups.push({hanzi:chunk}); continue; }
    const parts=chunk.trim().split(/\s+/);
    while(parts.length) {
      let count=Math.min(8,parts.length), options, raw;
      for(;count>0;count--) {
        raw=parts.slice(0,count).join(' ');
        const russian=/[а-яё]/i.test(raw);
        const key=russian ? normal(raw) : plainPinyin(raw.replaceAll('u:','v'));
        options=index.get(key)||[];
        if (!russian && /[1-5\u0300\u0301\u0304\u030c]/.test(raw.normalize('NFD'))) {
          options=options.filter(w=>toneKey(w.pinyin)===toneKey(raw));
        }
        if (options.length) break;
      }
      groups.push({raw,options});
      parts.splice(0,count||1);
    }
  }
  return groups;
}
