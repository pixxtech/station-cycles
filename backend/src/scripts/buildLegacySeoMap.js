/**
 * Builds src/data/legacySeo.json from the old CubeCart SQL dump (read-only):
 * the exact URL of every category, product and document page on the old PHP
 * site, plus the store-wide title/description/keywords and homepage meta.
 *
 *   node src/scripts/buildLegacySeoMap.js [--sql <dump.sql>] [--verify-out <file.json>]
 *
 * --verify-out also writes the exact old title/description/keywords per page,
 * computed from the SQL dump, for comparing against the live database.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseTableInserts, repairMojibake } from '../utils/sqlDump.js';
import {
  categoryMeta,
  combineLegacyMeta,
  docMeta,
  legacyCategoryPath,
  legacyDocPath,
  legacyProductPath,
  productMeta,
  sortCategoriesDesc
} from '../utils/legacySeo.js';

const args = process.argv.slice(2);
const argValue = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

const SQL_PATH = argValue('--sql') || process.env.SQL_BACKUP_PATH || 'D:/Web development/stationbackup111026 (5)/db385792817_db_1and1_com.sql';
const VERIFY_OUT = argValue('--verify-out');
const RAW = { repair: false }; // the old site built its URLs from the stored bytes
/** Meta text as shown on the old pages (double-encoded characters repaired). */
const fixMeta = (m) => ({ title: repairMojibake(m.title), description: repairMojibake(m.description), keywords: repairMojibake(m.keywords) });
const OUT_FILE = fileURLToPath(new URL('../data/legacySeo.json', import.meta.url));

/** Minimal PHP unserialize() for the arrays/strings CubeCart stores. Lengths are in bytes. */
export function phpUnserialize(input) {
  const buf = Buffer.from(input, 'utf8');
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

function main() {
  const sql = fs.readFileSync(SQL_PATH, 'utf8');

  const configRows = parseTableInserts(sql, 'CubeCart_config', true);
  const config = phpUnserialize(configRows.find((r) => r.name === 'config').array);
  if (String(config.sefserverconfig) !== '0' || String(config.seftags) !== '1' || String(config.sefprodnamefirst) !== '0') {
    throw new Error('Old store SEO settings differ from what src/utils/legacySeo.js implements.');
  }
  const site = {
    title: config.siteTitle || '',
    description: config.metaDescription || '',
    keywords: config.metaKeyWords || ''
  };

  const langRows = parseTableInserts(sql, 'CubeCart_lang', true);
  const homeRow = langRows.find((r) => /[\\/]en[\\/]home\.inc\.php$/.test(String(r.identifier)));
  const home = homeRow ? phpUnserialize(homeRow.langArray) : {};
  const homeMeta = fixMeta(combineLegacyMeta(site, {
    metaTitle: home.doc_metatitle || '',
    metaDesc: home.doc_metadesc || '',
    metaKeywords: home.doc_metakeywords || ''
  }));

  const categories = sortCategoriesDesc(parseTableInserts(sql, 'CubeCart_category', true, RAW).map((r) => ({
    id: Number(r.cat_id),
    name: r.cat_name ?? '',
    fatherId: Number(r.cat_father_id || 0),
    seoCustomUrl: r.seo_custom_url || '',
    metaTitle: r.cat_metatitle || '',
    metaDesc: r.cat_metadesc || '',
    metaKeywords: r.cat_metakeywords || ''
  })));
  const catIds = new Set(categories.map((c) => c.id));

  const products = parseTableInserts(sql, 'CubeCart_inventory', true, RAW).map((r) => ({
    id: Number(r.productId),
    name: r.name ?? '',
    catId: Number(r.cat_id || 0),
    seoCustomUrl: r.seo_custom_url || '',
    description: r.description || '',
    metaTitle: r.prod_metatitle || '',
    metaDesc: r.prod_metadesc || '',
    metaKeywords: r.prod_metakeywords || ''
  }));

  const docs = parseTableInserts(sql, 'CubeCart_docs', true, RAW).map((r) => ({
    id: Number(r.doc_id),
    name: r.doc_name ?? '',
    metaTitle: r.doc_metatitle || '',
    metaDesc: r.doc_metadesc || '',
    metaKeywords: r.doc_metakeywords || ''
  }));

  const paths = { cat: {}, prod: {}, info: {} };
  const verify = { home: homeMeta, cat: {}, prod: {}, info: {} };
  let orphanProducts = 0;

  for (const c of categories) {
    paths.cat[c.id] = legacyCategoryPath(c, categories);
    verify.cat[c.id] = { path: paths.cat[c.id], ...fixMeta(categoryMeta(site, c, categories)) };
  }
  for (const p of products) {
    // The old generateProductUrl() INNER JOINs the category: no category, no SEO URL.
    if (!p.seoCustomUrl && !catIds.has(p.catId)) {
      orphanProducts++;
      continue;
    }
    paths.prod[p.id] = legacyProductPath(p, categories);
    verify.prod[p.id] = { path: paths.prod[p.id], ...fixMeta(productMeta(site, p, categories)) };
  }
  for (const d of docs) {
    paths.info[d.id] = legacyDocPath(d);
    verify.info[d.id] = { path: paths.info[d.id], ...fixMeta(docMeta(site, d)) };
  }

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  // The importer stored blank category names as "Category"; the old site printed nothing.
  const blankNameCategoryIds = categories.filter((c) => !String(c.name).trim()).map((c) => c.id);
  fs.writeFileSync(OUT_FILE, `${JSON.stringify({ site, home: homeMeta, blankNameCategoryIds, paths }, null, 1)}\n`, 'utf8');
  if (VERIFY_OUT) fs.writeFileSync(VERIFY_OUT, JSON.stringify(verify, null, 1), 'utf8');

  console.log(`Wrote ${OUT_FILE}: ${categories.length} categories, ${Object.keys(paths.prod).length} products `
    + `(${orphanProducts} without a category skipped), ${docs.length} pages.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
