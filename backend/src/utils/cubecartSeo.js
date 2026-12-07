/**
 * Ports of the CubeCart 4 SEO rules used by the old Station Bicycles PHP site
 * (includes/sef_urls.inc.php and includes/content/*.inc.php), taken from the
 * Camden Cycles migration. They rebuild the exact URL, title, description and
 * keywords of every old page from the SQL dump, because the old site is offline
 * and cannot be crawled.
 *
 * Old Station store settings: sef=1, sefserverconfig=0 (".html" extension, "cat_",
 * "prod_", "info_" prefixes), seftags=1 (combine page + store meta),
 * sefprodnamefirst=0.
 */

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
