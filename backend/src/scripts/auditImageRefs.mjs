// Read-only audit: for each missing legacy image path, find which DB records reference it.
// Usage (from backend/): node src/scripts/auditImageRefs.mjs <final.json> <out.csv>
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const [, , resultsFile, outFile] = process.argv;
const results = JSON.parse(fs.readFileSync(resultsFile, 'utf8'));
const missing = results.imgRes.filter((r) => r.verdict === 'FILE_MISSING_ON_API');

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.db;
const [products, categories, docs, banners] = await Promise.all([
  db.collection('products').find({}, { projection: { legacyProductId: 1, name: 1, image: 1, galleryImages: 1, description: 1, disabled: 1 } }).toArray(),
  db.collection('categories').find({}, { projection: { legacyCatId: 1, name: 1, image: 1, imageTwo: 1, description: 1, hide: 1 } }).toArray(),
  db.collection('documentpages').find({}, { projection: { legacyDocId: 1, title: 1, image: 1, imageTwo: 1, content: 1 } }).toArray(),
  db.collection('banners').find({}).toArray()
]);
await mongoose.disconnect();

const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const rows = [['old_url', 'filename', 'folder', 'db_references', 'status', 'recovery_source', 'replacement']];
const dec = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

for (const r of missing) {
  const p = dec(r.path);
  const file = path.posix.basename(p);
  const folder = path.posix.dirname(p).replace(/^\/(images\/)?uploads\/?/, '') || '(root)';
  const lower = file.toLowerCase();
  const has = (s) => typeof s === 'string' && s.toLowerCase().includes(lower);
  const refs = [];
  for (const x of products) {
    const where = [has(x.image) && 'image', (x.galleryImages || []).some(has) && 'gallery', has(x.description) && 'description'].filter(Boolean);
    if (where.length) refs.push(`product ${x.legacyProductId ?? x._id} "${x.name}"${x.disabled ? ' [disabled]' : ''} (${where.join('+')})`);
  }
  for (const x of categories) {
    const where = [has(x.image) && 'image', has(x.imageTwo) && 'imageTwo', has(x.description) && 'description'].filter(Boolean);
    if (where.length) refs.push(`category ${x.legacyCatId ?? x._id} "${x.name}"${x.hide ? ' [hidden]' : ''} (${where.join('+')})`);
  }
  for (const x of docs) {
    const where = [has(x.image) && 'image', has(x.imageTwo) && 'imageTwo', has(x.content) && 'content'].filter(Boolean);
    if (where.length) refs.push(`info ${x.legacyDocId ?? x._id} "${x.title}" (${where.join('+')})`);
  }
  for (const x of banners) if (has(x.image)) refs.push(`banner ${x._id} "${x.title || x.name || ''}"${x.active === false ? ' [inactive]' : ''}`);

  const status = refs.length ? 'MISSING_REFERENCED_IN_DB' : 'MISSING_UNREFERENCED (old URL only)';
  const source = p.startsWith('/images/uploads/')
    ? `IONOS webspace: <CubeCart root>${p}  (or IONOS backup / Wayback)`
    : `IONOS webspace: <CubeCart root>${p} or <CubeCart root>/images${p}  (or IONOS backup)`;
  rows.push([r.path, file, folder, refs.join(' | ') || '(none)', status, source, 'NONE - do not substitute']);
}

fs.writeFileSync(outFile, rows.map((r) => r.map(q).join(',')).join('\n') + '\n', 'utf8');
const ref = rows.slice(1).filter((r) => r[4].startsWith('MISSING_REF')).length;
console.log(`missing ${missing.length}; referenced in DB ${ref}; unreferenced ${missing.length - ref}`);
