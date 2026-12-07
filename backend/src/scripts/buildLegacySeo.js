/**
 * Builds src/seo/legacy-seo.json from the old CubeCart SQL dump (read-only).
 *
 * Edgware captured this file by crawling its live PHP site. The old Station site is
 * offline, so the same data is rebuilt here from the database with the CubeCart 4
 * rules in src/utils/cubecartSeo.js: the exact URL, title, description and keywords
 * of every category, product and information page, plus the homepage meta.
 *
 *   npm run seo:build -- [--sql <dump.sql>] [--sitemap <old sitemap.xml>]
 *
 * --sitemap checks every URL in the old site's sitemap against the generated paths.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTableInserts } from '../utils/sqlDump.js';
import {
  categoryMeta,
  combineLegacyMeta,
  docMeta,
  legacyCategoryPath,
  legacyDocPath,
  legacyProductPath,
  productMeta,
  sortCategoriesDesc
} from '../utils/cubecartSeo.js';
import { repairMojibake } from '../utils/legacySeo.js';

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

const LEGACY_ROOT = 'D:/Web development/stationbackup111026 (5)/secondhandbicycles';
const SQL_PATH = argValue('--sql') || process.env.SQL_BACKUP_PATH || 'D:/Web development/stationbackup111026 (5)/db385792817_db_1and1_com.sql';
const SITEMAP_PATH = argValue('--sitemap') || `${LEGACY_ROOT}/sitemap.xml`;
const OUT_FILE = fileURLToPath(new URL('../seo/legacy-seo.json', import.meta.url));

/** Minimal PHP unserialize() for the arrays/strings CubeCart stores. String lengths are in bytes. */
export function phpUnserialize(input) {
  const buf = Buffer.from(String(input), 'utf8');
  let pos = 0;
  const readUntil = (ch) => {
    const end = buf.indexOf(ch, pos);
    const out = buf.toString('utf8', pos, end);
    pos = end + 1;
    return out;
  };
  const parse = () => {
    const type = String.fromCharCode(buf[pos]);
    pos += 2; // type + ':' (or ';' for N)
    if (type === 'N') return null;
    if (type === 'i' || type === 'd') return Number(readUntil(';'));
    if (type === 'b') return readUntil(';') === '1';
    if (type === 's') {
      const len = Number(readUntil(':'));
      pos += 1; // opening quote
      const out = buf.toString('utf8', pos, pos + len);
      pos += len + 2; // closing quote + ';'
      return out;
    }
    if (type === 'a') {
      const count = Number(readUntil(':'));
      pos += 1; // '{'
      const obj = {};
      for (let i = 0; i < count; i++) {
        const key = parse();
        obj[key] = parse();
      }
      pos += 1; // '}'
      return obj;
    }
    throw new Error(`Unsupported serialized type "${type}" at byte ${pos}`);
  };
  return parse();
}

const clean = (value) => repairMojibake(String(value ?? '')).replace(/\s+/g, ' ').trim();
const cleanMeta = (meta) => ({ title: clean(meta.title), description: clean(meta.description), keywords: clean(meta.keywords) });

function main() {
  const sql = fs.readFileSync(SQL_PATH, 'utf8');

  const configRows = parseTableInserts(sql, 'CubeCart_config', true);
  const config = phpUnserialize(configRows.find((r) => r.name === 'config').array);
  if (String(config.sefserverconfig) !== '0' || String(config.seftags) !== '1' || String(config.sefprodnamefirst) !== '0') {
    throw new Error('Old store SEO settings differ from what src/utils/cubecartSeo.js implements.');
  }
  const site = {
    title: config.siteTitle || '',
    description: config.metaDescription || '',
    keywords: config.metaKeyWords || ''
  };

  const langRows = parseTableInserts(sql, 'CubeCart_lang', true);
  const homeRow = langRows.find((r) => /[\\/]en[\\/]home\.inc\.php$/.test(String(r.identifier)));
  const home = homeRow ? phpUnserialize(homeRow.langArray) : {};
  const homeMeta = combineLegacyMeta(site, {
    metaTitle: home.doc_metatitle || '',
    metaDesc: home.doc_metadesc || '',
    metaKeywords: home.doc_metakeywords || ''
  });

  const categories = sortCategoriesDesc(parseTableInserts(sql, 'CubeCart_category', true).map((r) => ({
    id: Number(r.cat_id),
    name: r.cat_name ?? '',
    fatherId: Number(r.cat_father_id || 0),
    seoCustomUrl: r.seo_custom_url || '',
    metaTitle: r.cat_metatitle || '',
    metaDesc: r.cat_metadesc || '',
    metaKeywords: r.cat_metakeywords || ''
  })));
  const catIds = new Set(categories.map((c) => c.id));

  const products = parseTableInserts(sql, 'CubeCart_inventory', true).map((r) => ({
    id: Number(r.productId),
    name: r.name ?? '',
    catId: Number(r.cat_id || 0),
    seoCustomUrl: r.seo_custom_url || '',
    description: r.description || '',
    metaTitle: r.prod_metatitle || '',
    metaDesc: r.prod_metadesc || '',
    metaKeywords: r.prod_metakeywords || ''
  }));

  const docs = parseTableInserts(sql, 'CubeCart_docs', true).map((r) => ({
    id: Number(r.doc_id),
    name: r.doc_name ?? '',
    metaTitle: r.doc_metatitle || '',
    metaDesc: r.doc_metadesc || '',
    metaKeywords: r.doc_metakeywords || ''
  }));

  const items = {};
  let orphanProducts = 0;
  for (const c of categories) {
    items[`cat:${c.id}`] = { path: legacyCategoryPath(c, categories), ...cleanMeta(categoryMeta(site, c, categories)) };
  }
  for (const p of products) {
    // The old generateProductUrl() INNER JOINs the category: no category, no SEO URL.
    if (!p.seoCustomUrl && !catIds.has(p.catId)) {
      orphanProducts++;
      continue;
    }
    items[`prod:${p.id}`] = { path: legacyProductPath(p, categories), ...cleanMeta(productMeta(site, p, categories)) };
  }
  for (const d of docs) {
    items[`info:${d.id}`] = { path: legacyDocPath(d), ...cleanMeta(docMeta(site, d)) };
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  const out = { source: path.basename(SQL_PATH), generatedAt: new Date().toISOString(), home: cleanMeta(homeMeta), items };
  fs.writeFileSync(OUT_FILE, `${JSON.stringify(out, null, 1)}\n`, 'utf8');
  console.log(`Wrote ${OUT_FILE}: ${categories.length} categories, ${products.length - orphanProducts} products `
    + `(${orphanProducts} without a category skipped), ${docs.length} pages.`);

  if (fs.existsSync(SITEMAP_PATH)) checkSitemap(items, fs.readFileSync(SITEMAP_PATH, 'utf8'));
}

/** Compare the old sitemap's URLs (ignoring host and query string) with the generated paths. */
function checkSitemap(items, xml) {
  const generated = new Map(Object.entries(items).map(([key, item]) => [key, item.path]));
  let checked = 0;
  const mismatches = [];
  for (const [, loc] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const url = loc.replace(/&amp;/g, '&').replace(/^https?:\/\/[^/]+/i, '').split('?')[0];
    const m = url.match(/\/(cat|prod|info)_(\d+)\.html$/);
    if (!m) continue;
    checked++;
    const expected = generated.get(`${m[1]}:${m[2]}`);
    if (expected !== url) mismatches.push(`${url}  ->  ${expected || '(missing)'}`);
  }
  console.log(`Old sitemap check: ${checked - mismatches.length}/${checked} page URLs match exactly.`);
  for (const line of mismatches.slice(0, 20)) console.log(`  differs: ${line}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
