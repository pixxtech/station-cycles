// Final migration test suite. Read-only: it only sends GET/HEAD requests.
// Usage (from backend/):
//   node src/scripts/finalTestSuite.mjs --site https://new.stationbicycles.co.uk \
//        --api https://staging-api.stationbicycles.co.uk --expect staging [--out <dir>] [--images 300]
//   node src/scripts/finalTestSuite.mjs --site https://www.stationbicycles.co.uk \
//        --api https://api.stationbicycles.co.uk --expect production --dist ../frontend/dist-production
// Expected results come from the built site (--dist, default ../frontend/dist), the URL inventory
// (docs/migration-audit/url-mapping.csv) and backend/src/data/legacyRedirects.json.
// Writes final-test-results.csv and final-test-summary.md; exits 1 if any check fails.
import fs from 'node:fs';
import path from 'node:path';

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const m = process.argv[i].match(/^--([a-z]+)$/);
  if (m) { const v = process.argv[i + 1]; if (v && !v.startsWith('--')) { args[m[1]] = v; i++; } else args[m[1]] = 'true'; }
}
const SITE = (args.site || '').replace(/\/$/, '');
const API = (args.api || '').replace(/\/$/, '');
const EXPECT = args.expect;
if (!SITE || !API || !['staging', 'production'].includes(EXPECT)) {
  console.error('Usage: finalTestSuite.mjs --site <url> --api <url> --expect staging|production [--dist dir] [--out dir] [--images N]');
  process.exit(2);
}
const DIST = path.resolve(args.dist || '../frontend/dist');
const OUT = path.resolve(args.out || '../docs/migration-audit/test-results');
const IMAGE_LIMIT = Number(args.images || 300);
const CANONICAL_HOST = 'https://www.stationbicycles.co.uk';
fs.mkdirSync(OUT, { recursive: true });

// ---------- helpers ----------
const csvParse = (text) => {
  const lines = text.replace(/\r/g, '').trim().split('\n');
  const split = (l) => { const o = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"' && l[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
  const head = split(lines.shift());
  return lines.map((l) => Object.fromEntries(split(l).map((v, i) => [head[i], v])));
};
const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
const pick = (h, re) => { const m = (h || '').match(re); return m ? norm(m[1]) : ''; };
const metaOf = (h) => ({ title: pick(h, /<title>([\s\S]*?)<\/title>/i), canonical: pick(h, /<link rel="canonical" href="([^"]*)"/i) });
const expectedPage = (type, id) => { const f = path.join(DIST, `${type}_${id}.html`); return fs.existsSync(f) ? metaOf(fs.readFileSync(f, 'utf8')) : null; };

async function get(url, method = 'GET') {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const r = await fetch(url, { method, redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0 (station-migration-test)' } });
      const type = r.headers.get('content-type') || '';
      const body = method === 'GET' && /html|text|javascript|json|xml/.test(type) ? await r.text() : (await r.arrayBuffer(), '');
      return { status: r.status, location: r.headers.get('location') || '', type, robots: r.headers.get('x-robots-tag') || '', body };
    } catch (e) {
      if (attempt === 3) return { status: 0, location: '', type: '', robots: '', body: '', error: e.cause?.code || e.message };
      await new Promise((r) => setTimeout(r, 3000 * (attempt + 1))); // the host throttles bursts
    }
  }
}
async function pool(items, n, fn) {
  const res = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; res[k] = await fn(items[k]); } }));
  return res;
}
const results = [];
const add = (group, item, expected, actual, pass, note = '') => results.push({ group, item, expected, actual, result: pass ? 'PASS' : 'FAIL', note });

// ---------- 1. Every old URL ----------
const mapping = csvParse(fs.readFileSync(new URL('../../../docs/migration-audit/url-mapping.csv', import.meta.url), 'utf8'));
const redirects = JSON.parse(fs.readFileSync(new URL('../data/legacyRedirects.json', import.meta.url), 'utf8'));
// .htaccess matches old addresses by type and ID (any folder path), so look them up the same way.
const redirectFor = new Map(redirects.map((r) => [`${r.type}_${r.id}`, r.to]));
const idOf = (p) => { const m = String(p).match(/(cat|prod|info)_(\d+)\.html/); return m ? `${m[1]}_${m[2]}` : p; };
console.log(`Checking ${mapping.length} old URLs...`);
const urlRows = await pool(mapping, 4, async (r) => {
  const exp = expectedPage(r.type, r.id);
  const to = redirectFor.get(`${r.type}_${r.id}`);
  const res = await get(SITE + r.old_path);
  let expected, actual = String(res.status || res.error), pass, destination = '', note = '';
  if (exp) {
    expected = '200 same page';
    const got = metaOf(res.body);
    destination = r.old_path;
    pass = res.status === 200 && got.canonical === exp.canonical && got.title === exp.title;
    if (res.status === 200 && !pass) note = `wrong content (canonical ${got.canonical})`;
  } else if (to) {
    expected = `301 -> ${to}`;
    destination = to;
    const loc = res.location ? new URL(res.location, SITE) : null;
    const t = loc ? await get(loc.href) : { status: 0 };
    actual = `${res.status} -> ${loc ? loc.pathname + loc.search : ''} (${t.status})`;
    pass = res.status === 301 && loc && decodeURI(loc.pathname + loc.search) === to && t.status === 200;
    if (to === '/') note = 'redirects to homepage';
  } else {
    expected = '404';
    pass = res.status === 404 || res.status === 410;
  }
  add('old-url', r.old_path, expected, actual, pass, note);
  return { old_url: r.old_path, type: r.type, legacy_id: r.id, destination: destination || '(none - 404)', expected, actual, result: pass ? 'PASS' : 'FAIL', note };
});
const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
fs.writeFileSync(path.join(OUT, 'final-url-mapping.csv'),
  [['old_url', 'type', 'legacy_id', 'destination', 'expected', 'actual', 'result', 'note'].join(','), ...urlRows.map((r) => Object.values(r).map(q).join(','))].join('\n') + '\n');

// ---------- 2. Redirect rules: one hop, no loops, nothing new to the homepage ----------
for (const r of redirects) if (redirectFor.get(idOf(r.to))) add('redirect-chain', r.from, 'target is not itself redirected', `target ${r.to} is redirected again`, false);
add('redirect-homepage', 'legacyRedirects.json', 'no redirect to /', `${redirects.filter((r) => r.to === '/').length} to /`, redirects.every((r) => r.to !== '/'));

// ---------- 3. Product images ----------
const imgs = [...new Set(fs.readdirSync(DIST).filter((f) => /^prod_\d+\.html$/.test(f))
  .map((f) => pick(fs.readFileSync(path.join(DIST, f), 'utf8'), /<meta property="og:image" content="([^"]*)"/i)).filter(Boolean))].slice(0, IMAGE_LIMIT)
  // Check them on the API given with --api (the build may have been made for another host).
  .map((u) => API + '/images/uploads/' + u.split('/images/uploads/')[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
console.log(`Checking ${imgs.length} product images...`);
await pool(imgs, 4, async (u) => {
  const r = await get(u, 'HEAD');
  add('image', u, '200 image/*', `${r.status} ${r.type}`, r.status === 200 && /^image\//.test(r.type));
});
// The old /images/uploads/... addresses must redirect to the API host.
const legacyImg = '/images/uploads/' + (imgs[0] || '').split('/images/uploads/')[1];
if (imgs[0]) {
  const r = await get(SITE + legacyImg, 'HEAD');
  add('image-legacy-path', legacyImg, `301 -> ${API}`, `${r.status} -> ${r.location}`, r.status === 301 && r.location.startsWith(API + '/'));
}

// ---------- 4. Security: no source code or config downloadable ----------
for (const p of ['/src/server.js', '/src/app.js', '/package.json', '/package-lock.json', '/loader.cjs', '/.env', '/tmp/restart.txt', '/.git/config', '/node_modules/express/package.json']) {
  const r = await get(API + p);
  add('security-api', API + p, 'not 200', String(r.status), r.status !== 200);
}
for (const p of ['/.htaccess', '/.git/config', '/.cpanel.yml', '/.env']) {
  const r = await get(SITE + p);
  add('security-site', SITE + p, 'not 200', String(r.status), r.status !== 200);
}

// ---------- 5. API, SSL and environment isolation ----------
const health = await get(API + '/api/health');
add('api', '/api/health', '200 (valid HTTPS certificate)', String(health.status || health.error), health.status === 200);
const home = await get(SITE + '/');
add('site', '/', '200 (valid HTTPS certificate)', String(home.status || home.error), home.status === 200);
const httpHome = await get(SITE.replace('https://', 'http://') + '/');
add('site', 'http -> https', '301 to https', `${httpHome.status} ${httpHome.location}`, [301, 308].includes(httpHome.status) && httpHome.location.startsWith('https://'));

const scripts = [...(home.body || '').matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) => new URL(m[1], SITE).href);
const bundle = (await Promise.all(scripts.map((s) => get(s)))).map((r) => r.body).join('\n');
const callsStaging = bundle.includes('staging-api.stationbicycles.co.uk');
const callsLive = bundle.includes('https://api.stationbicycles.co.uk');
const apiRobots = await get(API + '/robots.txt');
if (EXPECT === 'staging') {
  add('isolation', 'site bundle calls', 'staging-api only', `staging:${callsStaging} live:${callsLive}`, callsStaging && !callsLive);
  add('isolation', 'API X-Robots-Tag', 'noindex', health.robots, /noindex/.test(health.robots));
  add('isolation', 'API robots.txt', 'Disallow: /', norm(apiRobots.body), /Disallow:\s*\/\s*$/m.test(apiRobots.body));
  for (const id of ['AW-', 'G-', 'GTM-']) {
    // Staging must not send events to live tracking accounts.
    const found = (bundle + home.body).match(new RegExp(`['"](${id}[A-Z0-9-]{4,})['"]`));
    add('isolation', `tracking id ${id}*`, 'none in staging build', found ? found[1] : 'none', !found, 'check tracking-inventory.md if this fails');
  }
} else {
  add('isolation', 'site bundle calls', 'live API only', `staging:${callsStaging} live:${callsLive}`, callsLive && !callsStaging);
  add('isolation', 'API X-Robots-Tag', 'none', health.robots || 'none', !/noindex/.test(health.robots));
  const siteRobots = await get(SITE + '/robots.txt');
  add('seo', 'site robots.txt', 'allows crawling, lists sitemap', norm(siteRobots.body).slice(0, 120), siteRobots.status === 200 && !/Disallow:\s*\/\s*$/m.test(siteRobots.body) && /Sitemap:/i.test(siteRobots.body));
}
const sitemap = await get(SITE + '/sitemap.xml');
add('seo', '/sitemap.xml', '200 with URLs', `${sitemap.status} ${(sitemap.body.match(/<loc>/g) || []).length} URLs`, sitemap.status === 200 && /<loc>/.test(sitemap.body));
const missing = await get(SITE + '/this-page-does-not-exist-12345.html');
add('seo', 'unknown URL', '404 (not homepage)', String(missing.status), missing.status === 404);
add('seo', 'homepage canonical', CANONICAL_HOST + '/', metaOf(home.body).canonical, metaOf(home.body).canonical === CANONICAL_HOST + '/');

// ---------- report ----------
fs.writeFileSync(path.join(OUT, 'final-test-results.csv'),
  [['group', 'item', 'expected', 'actual', 'result', 'note'].join(','), ...results.map((r) => Object.values(r).map(q).join(','))].join('\n') + '\n');
const groups = {};
for (const r of results) { groups[r.group] ??= { PASS: 0, FAIL: 0 }; groups[r.group][r.result] += 1; }
const fails = results.filter((r) => r.result === 'FAIL');
const md = [
  `# Final test suite: ${EXPECT}`, '',
  `Run ${new Date().toISOString()} against ${SITE} and ${API}.`, '',
  '| Group | Pass | Fail |', '|---|---|---|',
  ...Object.entries(groups).map(([g, c]) => `| ${g} | ${c.PASS} | ${c.FAIL} |`), '',
  fails.length ? '## Failures' : '## No failures', '',
  ...fails.slice(0, 200).map((f) => `- **${f.group}** ${f.item}: expected ${f.expected}, got ${f.actual}${f.note ? ` (${f.note})` : ''}`),
  fails.length > 200 ? `- …and ${fails.length - 200} more in final-test-results.csv` : ''
].join('\n');
fs.writeFileSync(path.join(OUT, 'final-test-summary.md'), md + '\n');
console.log(md);
process.exit(fails.length ? 1 : 0);
