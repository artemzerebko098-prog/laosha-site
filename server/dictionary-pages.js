export const DICTIONARY_PAGE_SIZE = 100;

export function dictionaryPageUrl({ hsk = null, extra = false, q = '', page = 1 } = {}) {
  const params = new URLSearchParams();
  if (extra) params.set('extra', '1');
  else if (hsk) params.set('hsk', String(hsk));
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  const query = params.toString();
  return '/dictionary/' + (query ? '?' + query : '');
}
