import { getPublishedWords, publishedWordStamp } from './db.js';
import { buildRecognizeIndex } from '../shared/recognize.js';
import { buildDictGraph } from '../shared/dict-graph.js';

let cache = { stamp: '', index: null, graph: null, words: [] };

export function getRuntimeLexicon(db) {
  const stamp = publishedWordStamp(db);
  if (cache.stamp === stamp && cache.index) return cache;
  const { words } = getPublishedWords(db, { limit: 10000 });
  cache = {
    stamp,
    words,
    index: buildRecognizeIndex(words),
    graph: buildDictGraph(words),
  };
  return cache;
}
