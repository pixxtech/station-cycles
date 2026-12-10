// Pages already opened in this visit are kept in memory, so going back to them shows them at once
// while a fresh copy is fetched in the background (admin changes still appear).
const cache = new Map();
const MAX_ENTRIES = 80;

export function storeKey(url, params) {
  return `${url}?${JSON.stringify(params || {})}`;
}

export function peekStore(key) {
  return cache.get(key);
}

export function rememberStore(key, response) {
  cache.delete(key);
  cache.set(key, response);
  if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value);
}
