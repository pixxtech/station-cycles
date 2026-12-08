// Read-only review of the prepared legacy redirects.
// Usage (from backend/): node src/scripts/auditRedirects.mjs <final.json> <out.csv>
import fs from 'fs';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const [, , resultsFile, outFile] = process.argv;
const { redir } = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const cats = await db.collection('categories').find({}, { projection: { legacyCatId: 1, name: 1, hide: 1, parentLegacyCatId: 1 } }).toArray();
const prods = await db.collection('products').countDocuments();
const srcIds = redir.map((r) => Number(r.id));
const srcProd = await db.collection('products').find({ legacyProductId: { $in: srcIds } }, { projection: { legacyProductId: 1 } }).toArray();
const srcCat = await db.collection('categories').find({ legacyCatId: { $in: srcIds } }, { projection: { legacyCatId: 1 } }).toArray();
await mongoose.disconnect();

// Manual review (8 Dec 2026), checked against the current category list and staging pages.
const PARENT = 'PASS (parent category)';
const PARENT_NOTE = 'No dedicated category exists in the current DB; the parent is the closest relevant page. Re-check after the latest DB import.';
const MANUAL = {
  cat_245: [PARENT, `${PARENT_NOTE} (no gravel category)`],
  cat_262: ['PASS (provisional)', 'Luggage maps to Pannier Bags, the closest luggage category.'],
  cat_263: ['PASS (provisional)', 'Bicycle racks map to Carriers and Parts.'],
  cat_267: [PARENT, `${PARENT_NOTE} (no hydration category)`],
  cat_268: [PARENT, `${PARENT_NOTE} (no bottle-cage category)`],
  cat_269: [PARENT, `${PARENT_NOTE} (no water-bottle category)`],
  cat_271: [PARENT, `${PARENT_NOTE} (no rider-protection category)`],
  cat_272: [PARENT, PARENT_NOTE],
  cat_273: [PARENT, PARENT_NOTE],
  cat_274: [PARENT, PARENT_NOTE],
  cat_275: ['REVIEW', 'Bar tape is not a grip. No bar-tape category exists; owner to confirm Grips or Accessories.'],
  cat_278: ['CHANGE', 'Better target exists: /parts/disc-brake-pads/cat_222.html (Disc Brake Pads). Use the canonical URL from cat_222.html.'],
  cat_290: ['REJECT', 'Target /index.php?_a=giftCert shows a search for "gift voucher" with 0 results (soft 404). The new site has no gift vouchers: leave as 404 unless the owner adds vouchers.'],
  cat_317: [PARENT, `${PARENT_NOTE} (no EMU brand category)`],
  cat_318: [PARENT, `${PARENT_NOTE} (no Ezego brand category)`],
  prod_1800: ['PASS (provisional)', 'New electric MTB maps to Electric Bikes (E Bikes Range). Not cat_218, which is used e-bikes.'],
  prod_1803: ['PASS (provisional)', 'As prod_1800.'],
  prod_1819: ['PASS (provisional)', 'Electric hybrid maps to Electric Bikes (E Bikes Range).'],
  prod_1820: ['PASS (provisional)', 'As prod_1800.'],
  prod_1821: ['REVIEW', 'Bar tape maps to Grips; same question as cat_275.'],
  prod_1823: ['PASS (provisional)', 'Electric hybrid maps to Electric Bikes (E Bikes Range).'],
  prod_1847: ['PASS (provisional)', 'Phone holder maps to the Phone Holder category.'],
  prod_1848: ['PASS (provisional)', 'Phone holder maps to the Phone Holder category.'],
  prod_1908: ['CHANGE', 'Carrier plate is not a car rack. Use /accessories/carriers-and-parts/cat_100.html (Carriers and Parts).']
};

const byId = new Map(cats.map((c) => [c.legacyCatId, c]));
const words = (s) => new Set(String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(' ').filter((w) => w.length > 2 && !['and', 'the', 'bikes', 'bicycles', 'cat'].includes(w)));
const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const rows = [['type', 'old_id', 'old_url', 'redirect_to', 'target_category', 'target_hidden', 'staging_http', 'target_status', 'source_exists_in_current_db', 'topic_match', 'verdict', 'action']];

for (const r of redir) {
  const tid = Number((r.to.match(/cat_(\d+)\.html$/) || [])[1]);
  const tc = byId.get(tid);
  const srcFolder = r.from.split('/').slice(1, r.type === 'prod' ? -2 : -1).join(' ');
  const srcLeaf = r.from.split('/').slice(-(r.type === 'prod' ? 3 : 2), -(r.type === 'prod' ? 2 : 1))[0] || srcFolder;
  const tw = words(`${r.to} ${tc?.name || ''}`);
  const overlap = [...words(srcLeaf)].some((w) => tw.has(w) || tw.has(w.replace(/s$/, '')) || tw.has(`${w}s`));
  const exists = (r.type === 'prod' ? srcProd : srcCat).some((x) => (x.legacyProductId ?? x.legacyCatId) === Number(r.id));
  let verdict;
  let action;
  if (r.to === '/' || r.toHome) { verdict = 'REJECT'; action = 'Homepage redirect not allowed. Find the real page in the latest IONOS DB, otherwise leave as 404.'; }
  else if (r.targetStatus !== 200) { verdict = 'FAIL'; action = `Target ${r.to} does not return a page${tc?.hide ? ' (category hidden)' : ''}. Choose a visible equivalent once the latest DB is imported, or unhide the category.`; }
  else if (!overlap) { verdict = 'REVIEW'; action = `Old folder "${srcLeaf}" does not obviously match target "${tc?.name || r.to}". Confirm manually.`; }
  else { verdict = 'PASS (provisional)'; action = 'Correct one-hop 301 to a related live page. Re-check after the latest DB import: if this ID now exists, drop the redirect.'; }
  const manual = MANUAL[`${r.type}_${r.id}`];
  if (manual && verdict !== 'FAIL' && verdict !== 'REJECT') [verdict, action] = manual;
  if (manual && r.id === '290') [verdict, action] = manual;
  rows.push([r.type, r.id, r.from, r.to, tc?.name || (r.to === '/' ? 'Home' : ''), tc ? (tc.hide ? 'yes' : 'no') : '', r.http, r.targetStatus, exists ? 'yes' : 'no', overlap ? 'yes' : 'no', verdict, action]);
}

fs.writeFileSync(outFile, rows.map((r) => r.map(q).join(',')).join('\n') + '\n', 'utf8');
const count = {};
rows.slice(1).forEach((r) => { count[r[10]] = (count[r[10]] || 0) + 1; });
console.log('products in DB', prods, count);
rows.slice(1).filter((r) => r[10] !== 'PASS (provisional)').forEach((r) => console.log(r[1], r[2], '->', r[3], r[4], r[10]));
