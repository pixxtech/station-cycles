import test from 'node:test';
import assert from 'node:assert/strict';
import {
  categoryMeta,
  categorySeoPath,
  combineLegacyMeta,
  docSeoPath,
  generateSafeUrl,
  legacyCategoryNames,
  legacyCategoryPath,
  legacyDocPath,
  legacyProductPath,
  loadLegacySeoData,
  phpStripTagsSubstr,
  productMeta,
  productSeoPath,
  sortCategoriesDesc,
  toLegacyCategories
} from './legacySeo.js';

const cats = sortCategoriesDesc([
  { id: 108, name: 'Accessories', fatherId: 0 },
  { id: 92, name: 'Helmets', fatherId: 108 },
  { id: 59, name: 'Bells & Horns', fatherId: 108 }
]);
const site = { title: 'Station Bicycles', description: 'Store description', keywords: 'cycle shop' };

test('generateSafeUrl matches CubeCart: non-alphanumerics become single dashes, slashes kept', () => {
  assert.equal(generateSafeUrl('Bells & Horns'), 'Bells-Horns');
  assert.equal(generateSafeUrl('Repair / Services'), 'Repair-/-Services');
  assert.equal(generateSafeUrl('Computers (Speed-o-meter)'), 'Computers-Speed-o-meter-');
});

test('generateSafeUrl works on UTF-8 bytes like PHP strtr()', () => {
  // "é" is C3 A9: C3 -> "A", A9 is not mapped -> "-"
  assert.equal(generateSafeUrl('Café'), 'CafA-');
});

test('category, product and document URLs match the old site', () => {
  assert.equal(legacyCategoryPath({ id: 92 }, cats), '/accessories/helmets/cat_92.html');
  assert.equal(legacyCategoryPath({ id: 59 }, cats), '/accessories/bells-horns/cat_59.html');
  assert.equal(
    legacyProductPath({ id: 2323, name: 'Weldtite Dirt Wash Chain', catId: 92 }, cats),
    '/accessories/helmets/weldtite-dirt-wash-chain/prod_2323.html'
  );
  assert.equal(legacyDocPath({ id: 9, name: 'Repair / Services' }), '/repair-/-services/info_9.html');
  assert.equal(
    legacyCategoryPath({ id: 92, seoCustomUrl: 'Custom\\Path Name' }, cats),
    '/custom/path-name/cat_92.html'
  );
});

test('getCatDir single pass only finds parents with a lower id than the child chain', () => {
  const odd = sortCategoriesDesc([
    { id: 5, name: 'Child', fatherId: 9 },
    { id: 9, name: 'Parent', fatherId: 0 }
  ]);
  assert.deepEqual(legacyCategoryNames(5, odd), ['Parent', 'Child']);
  const missed = sortCategoriesDesc([
    { id: 9, name: 'Child', fatherId: 3 },
    { id: 3, name: 'Parent', fatherId: 7 },
    { id: 7, name: 'Grandparent', fatherId: 0 }
  ]);
  // id 7 is visited before father becomes 7, exactly as in the PHP loop.
  assert.deepEqual(legacyCategoryNames(9, missed), ['Parent', 'Child']);
});

test('meta combines page and store values like sefMetaTitle/Desc/Keywords (seftags=1)', () => {
  assert.deepEqual(combineLegacyMeta(site, { pageTitle: 'About Us' }), {
    title: 'About Us - Station Bicycles',
    description: 'Store description',
    keywords: 'cycle shop'
  });
  assert.deepEqual(categoryMeta(site, { id: 59, metaTitle: 'Bicycle Bells', metaDesc: 'Bells', metaKeywords: 'bells' }, cats), {
    title: 'Bicycle Bells - Accessories - Bells & Horns - Station Bicycles',
    description: 'Bells - Store description',
    keywords: 'bells,cycle shop'
  });
  const prod = productMeta(site, { id: 1, catId: 92, name: 'MET Helmet', description: '<p>A very light helmet for road and city riding</p>' }, cats);
  assert.equal(prod.title, 'Accessories - Helmets - MET Helmet - Station Bicycles');
  assert.equal(prod.description, 'A very light helmet for road and ci - Store description');
});

test('phpStripTagsSubstr counts bytes and does not collapse whitespace', () => {
  assert.equal(phpStripTagsSubstr('<b>ab</b>  cd', 4), 'ab  ');
  assert.equal(phpStripTagsSubstr('£5', 1), '');
});

test('generated map holds the old URLs and blank-named categories are restored', () => {
  const data = loadLegacySeoData();
  assert.equal(data.paths.cat[2], '/parts/chainsets/cat_2.html');
  assert.equal(data.paths.info[1], '/contact-us/info_1.html');
  assert.equal(categorySeoPath({ legacyCatId: 2 }), '/parts/chainsets/cat_2.html');
  assert.equal(productSeoPath({ legacyProductId: 999999 }), '/prod_999999.html');
  assert.equal(productSeoPath({ slug: 'new-bike' }), '/product/new-bike');
  assert.equal(docSeoPath({ slug: 'new-page' }), '/page/new-page');
  // Station has no blank-named categories; the restore still works for any listed id.
  const mapped = toLegacyCategories([{ legacyCatId: 4242, name: 'Category', parentLegacyId: 0 }], [4242]);
  assert.equal(mapped[0].name, '');
});
