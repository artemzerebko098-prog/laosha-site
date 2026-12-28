import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Данные о порядке черт лежат в npm-пакете hanzi-writer-data (ставится через npm install на Amvera),
// поэтому в репозитории не нужно хранить тысячи JSON-файлов.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../node_modules/hanzi-writer-data');
const HANZI_ONE = /^\p{Script=Han}$/u;
const cache = new Map();

export function isSingleHanzi(value) {
  return typeof value === 'string' && HANZI_ONE.test(value);
}

/** Возвращает { strokes, medians } для одного иероглифа или null, если данных нет. */
export function loadStrokeData(char) {
  if (!isSingleHanzi(char)) return null;
  if (cache.has(char)) return cache.get(char);
  let data = null;
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(DATA_DIR, char + '.json'), 'utf8'));
    if (Array.isArray(raw.strokes) && raw.strokes.length) {
      data = { strokes: raw.strokes, medians: Array.isArray(raw.medians) ? raw.medians : [] };
    }
  } catch {
    data = null;
  }
  if (cache.size > 2000) cache.clear();
  cache.set(char, data);
  return data;
}

export function hanziWriterScriptPath() {
  return path.resolve(__dirname, '../node_modules/hanzi-writer/dist/hanzi-writer.min.js');
}
