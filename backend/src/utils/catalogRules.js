export const LEGACY_CATEGORY_ALIASES = Object.freeze({
  'used-bikes': 210,
  'second-hand-bicycles': 210
});

export function isPlaceholderProductName(name) {
  return !String(name || '').trim() || /^product$/i.test(String(name).trim());
}

export function parsePagination(pageValue, limitValue, defaultLimit = 24) {
  const parsedPage = Number.parseInt(pageValue, 10);
  const parsedLimit = Number.parseInt(limitValue, 10);
  return {
    page: Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1,
    limit: Number.isInteger(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, 100)
      : defaultLimit
  };
}
