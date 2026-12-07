/**
 * Website origins allowed to call the API, from CORS_ORIGINS and/or CORS_ORIGIN
 * (comma-separated). A trailing "/" is tolerated ("https://example.com/" -> "https://example.com").
 *
 * In production only exact HTTPS origins are kept; anything else (for example a
 * http://localhost entry left over from local development) is reported in `ignored`
 * instead of stopping the server.
 */
export function parseCorsOrigins(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const entries = [env.CORS_ORIGINS, env.CORS_ORIGIN]
    .filter(Boolean)
    .flatMap((value) => String(value).split(','))
    .map((item) => item.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, ''))
    .filter(Boolean);

  const origins = [];
  const ignored = [];
  for (const entry of entries) {
    let url;
    try {
      url = new URL(entry);
    } catch {
      ignored.push(entry);
      continue;
    }
    const valid = url.origin === entry && (url.protocol === 'https:' || (!production && url.protocol === 'http:'));
    if (!valid) ignored.push(entry);
    else if (!origins.includes(entry)) origins.push(entry);
  }
  return { origins, ignored };
}
