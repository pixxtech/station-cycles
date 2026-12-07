/**
 * Byte-for-byte ports of the CubeCart 4 SEO rules used by the old Station Bicycles
 * PHP site (includes/sef_urls.inc.php and includes/content/*.inc.php),
 * so the MERN site serves the same URLs, titles, descriptions and keywords
 * that Google has already indexed.
 *
 * Old store settings: sef=1, sefserverconfig=0 (".html" extension, "cat_",
 * "prod_", "info_" prefixes), seftags=1 (combine page + store meta),
 * sefprodnamefirst=0.
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const LEGACY_EXT = '.html';

// generateSafeUrls(): strtr() on raw bytes, then [^a-zA-Z0-9/] -> "-", then "--+" -> "-".
const STRTR_FROM = Buffer.from([
  0xA1, 0xAA, 0xBA, 0xBF, 0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC7, 0xC8, 0xC9, 0xCA, 0xCB, 0xCC, 0xCD,
  0xCE, 0xCF, 0xD0, 0xD1, 0xD2, 0xD3, 0xD4, 0xD5, 0xD8, 0xD9, 0xDA, 0xDB, 0xDD, 0xE0, 0xE1, 0xE2,
  0xE3, 0xE5, 0xE7, 0xE8, 0xE9, 0xEA, 0xEB, 0xEC, 0xED, 0xEE, 0xEF, 0xF0, 0xF1, 0xF2, 0xF3, 0xF4,
  0xF5, 0xF8, 0xF9, 0xFA, 0xFB, 0xFD, 0xFF
]);
const STRTR_TO = '_ao_AAAAACEEEEIIIIDNOOOOOUUUYaaaaaceeeeiiiidnooooouuuyy';
const STRTR_MULTI = {
  0xC4: 'Ae', 0xC6: 'AE', 0xD6: 'Oe', 0xDC: 'Ue', 0xDE: 'TH', 0xDF: 'ss',
  0xE4: 'ae', 0xE6: 'ae', 0xF6: 'oe', 0xFC: 'ue', 0xFE: 'th'
};

export function generateSafeUrl(input = '') {
  const bytes = Buffer.from(String(input ?? ''), 'utf8');
  let out = '';
  for (const byte of bytes) {
    // PHP strtr($str, $from, $to) only uses the first min(strlen) characters.
    const single = STRTR_FROM.indexOf(byte);
    const ch = single !== -1 && single < STRTR_TO.length
      ? STRTR_TO[single]
      : (STRTR_MULTI[byte] ?? String.fromCharCode(byte));
    out += ch;
  }
  return out.replace(/[^a-zA-Z0-9/]/g, '-').replace(/--+/g, '-');
}

/**
 * getCatDir(): a single pass over every category ordered by id DESC, appending
 * a parent only when it is reached after the current father id was set.
 * Returns names root-first.
 */
export function legacyCategoryNames(catId, categoriesDesc) {
  const byId = new Map(categoriesDesc.map((c) => [Number(c.id), c]));
  const cat = byId.get(Number(catId));
  if (!cat) return [];
  const names = [cat.name ?? ''];
  let father = Number(cat.fatherId || 0);
  for (const c of categoriesDesc) {
    if (Number(c.id) === father) {
      names.push(c.name ?? '');
      father = Number(c.fatherId || 0);
    }
  }
  return names.reverse();
}

export function sortCategoriesDesc(categories) {
  return [...categories].sort((a, b) => Number(b.id) - Number(a.id));
}

function customPath(customUrl) {
  return customUrl ? String(customUrl).replace(/\\/g, '/') : '';
}

export function legacyCategoryPath(cat, categoriesDesc) {
  const base = customPath(cat.seoCustomUrl) || legacyCategoryNames(cat.id, categoriesDesc).join('/');
  return `/${generateSafeUrl(base).toLowerCase()}/cat_${cat.id}${LEGACY_EXT}`;
}

export function legacyProductPath(prod, categoriesDesc) {
  let base = customPath(prod.seoCustomUrl);
  if (!base) {
    base = `${legacyCategoryNames(prod.catId, categoriesDesc).join('/')}/${prod.name ?? ''}`;
  }
  return `/${`${generateSafeUrl(base)}/prod_${prod.id}${LEGACY_EXT}`.toLowerCase()}`;
}

export function legacyDocPath(doc) {
  return `/${generateSafeUrl(doc.name).toLowerCase()}/info_${doc.id}${LEGACY_EXT}`;
}

/** sefMetaTitle() / sefMetaDesc() / sefMetaKeywords() with seftags = 1 (combine). */
export function combineLegacyMeta(site, { metaTitle = '', pageTitle = '', metaDesc = '', metaKeywords = '' }) {
  const title = [metaTitle, pageTitle, site.title].filter((part) => part).join(' - ');
  const description = metaDesc && site.description
    ? `${metaDesc} - ${site.description}`
    : (metaDesc || site.description || '');
  const keywords = metaKeywords && site.keywords
    ? `${metaKeywords},${site.keywords}`
    : (metaKeywords || site.keywords || '');
  return { title, description, keywords };
}

/** PHP substr(strip_tags($html), 0, $length): byte based, no whitespace collapsing. */
export function phpStripTagsSubstr(html, length) {
  const stripped = String(html || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, '');
  return Buffer.from(stripped, 'utf8').subarray(0, length).toString('utf8').replace(/�+$/, '');
}

export function categoryMeta(site, cat, categoriesDesc) {
  return combineLegacyMeta(site, {
    metaTitle: cat.metaTitle,
    pageTitle: legacyCategoryNames(cat.id, categoriesDesc).join(' - '),
    metaDesc: cat.metaDesc,
    metaKeywords: cat.metaKeywords
  });
}

export function productMeta(site, prod, categoriesDesc) {
  const catNames = legacyCategoryNames(prod.catId, categoriesDesc);
  return combineLegacyMeta(site, {
    metaTitle: prod.metaTitle,
    pageTitle: `${catNames.join(' - ')} - ${prod.name ?? ''}`,
    metaDesc: prod.metaDesc || phpStripTagsSubstr(prod.description, 35),
    metaKeywords: prod.metaKeywords
  });
}

export function docMeta(site, doc) {
  return combineLegacyMeta(site, {
    metaTitle: doc.metaTitle,
    pageTitle: doc.name,
    metaDesc: doc.metaDesc,
    metaKeywords: doc.metaKeywords
  });
}

let cachedData = null;

/** Paths and store meta generated from the old SQL dump by scripts/buildLegacySeoMap.js. */
export function loadLegacySeoData() {
  if (!cachedData) {
    const file = fileURLToPath(new URL('../data/legacySeo.json', import.meta.url));
    cachedData = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  return cachedData;
}

/** Public URL path of a Mongo category/product/page: the old indexed URL where one exists. */
export function categorySeoPath(cat) {
  if (!cat) return '';
  if (cat.legacyCatId) return loadLegacySeoData().paths.cat[cat.legacyCatId] || `/cat_${cat.legacyCatId}.html`;
  return `/category/${cat.slug || cat._id}`;
}

export function productSeoPath(prod) {
  if (!prod) return '';
  if (prod.legacyProductId) return loadLegacySeoData().paths.prod[prod.legacyProductId] || `/prod_${prod.legacyProductId}.html`;
  return `/product/${prod.slug || prod._id}`;
}

export function docSeoPath(doc) {
  if (!doc) return '';
  if (doc.legacyDocId) return loadLegacySeoData().paths.info[doc.legacyDocId] || `/info_${doc.legacyDocId}.html`;
  return `/page/${doc.slug}`;
}

/** Old-site title/description/keywords for Mongo documents (admin edits to meta fields still apply). */
export function categorySeoMeta(cat, legacyCategories) {
  const { site } = loadLegacySeoData();
  if (!cat.legacyCatId) {
    return combineLegacyMeta(site, { metaTitle: cat.metaTitle, pageTitle: cat.name, metaDesc: cat.metaDesc, metaKeywords: cat.metaKeywords });
  }
  return categoryMeta(site, { ...cat, id: cat.legacyCatId }, legacyCategories);
}

export function productSeoMeta(prod, legacyCategories) {
  const { site } = loadLegacySeoData();
  const catId = prod.primaryLegacyCatId || prod.legacyCatIds?.[0] || 0;
  if (!catId || !legacyCategories.some((c) => Number(c.id) === Number(catId))) {
    return combineLegacyMeta(site, {
      metaTitle: prod.metaTitle,
      pageTitle: prod.name,
      metaDesc: prod.metaDesc || phpStripTagsSubstr(prod.description, 35),
      metaKeywords: prod.metaKeywords
    });
  }
  return productMeta(site, { ...prod, id: prod.legacyProductId, catId }, legacyCategories);
}

export function docSeoMeta(doc) {
  return docMeta(loadLegacySeoData().site, { ...doc, name: doc.title });
}

export function homeSeoMeta() {
  return loadLegacySeoData().home;
}

/** Adapt Mongo Category documents to the shape the legacy helpers expect. */
export function toLegacyCategories(categories, blankNameCategoryIds = loadLegacySeoData().blankNameCategoryIds || []) {
  const blank = new Set(blankNameCategoryIds.map(Number));
  return sortCategoriesDesc(categories
    .filter((c) => c.legacyCatId)
    .map((c) => ({
      id: c.legacyCatId,
      name: blank.has(Number(c.legacyCatId)) && c.name === 'Category' ? '' : c.name,
      fatherId: c.parentLegacyId || 0
    })));
}
