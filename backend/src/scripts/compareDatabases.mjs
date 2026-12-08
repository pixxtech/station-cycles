// Read-only comparison of two MongoDB databases by CubeCart legacy IDs, e.g. the current data
// (station_bicycles) against a fresh import of the latest IONOS export (station_bicycles_import_YYYYMMDD).
// Usage (from backend/): node src/scripts/compareDatabases.mjs <currentDb> <newDb> <outputDir>
// Writes database-comparison.md and one CSV per entity type to <outputDir>.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const [, , currentName, newName, outDir] = process.argv;
if (!currentName || !newName || !outDir) throw new Error('Usage: compareDatabases.mjs <currentDb> <newDb> <outputDir>');
fs.mkdirSync(outDir, { recursive: true });

await mongoose.connect(process.env.MONGODB_URI);
const client = mongoose.connection.getClient();
const A = client.db(currentName);
const B = client.db(newName);

const hash = (v) => crypto.createHash('sha1').update(String(v ?? '')).digest('hex').slice(0, 10);
const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

const ENTITIES = [
  {
    name: 'products', collection: 'products', key: 'legacyProductId',
    fields: {
      name: (d) => d.name,
      price: (d) => Number(d.price || 0).toFixed(2),
      salePrice: (d) => Number(d.salePrice || 0).toFixed(2),
      stock: (d) => (d.useStockLevel ? String(d.stockLevel) : 'not tracked'),
      disabled: (d) => String(Boolean(d.disabled)),
      image: (d) => d.image || '',
      categories: (d) => (d.legacyCatIds || []).slice().sort((x, y) => x - y).join(' '),
      productCode: (d) => d.productCode || '',
      description: (d) => hash(d.description)
    }
  },
  {
    name: 'categories', collection: 'categories', key: 'legacyCatId',
    fields: {
      name: (d) => d.name,
      parent: (d) => String(d.parentLegacyId ?? 0),
      hidden: (d) => String(Boolean(d.hide)),
      image: (d) => d.image || '',
      description: (d) => hash(d.description)
    }
  },
  {
    name: 'info pages', collection: 'documentpages', key: 'legacyDocId',
    fields: { title: (d) => d.title, content: (d) => hash(d.content), image: (d) => d.image || '' }
  }
];

const summary = [];
for (const e of ENTITIES) {
  const [a, b] = await Promise.all([A.collection(e.collection).find({}).toArray(), B.collection(e.collection).find({}).toArray()]);
  const mapA = new Map(a.filter((d) => d[e.key] != null).map((d) => [d[e.key], d]));
  const mapB = new Map(b.filter((d) => d[e.key] != null).map((d) => [d[e.key], d]));
  const rows = [['change', 'legacy_id', 'name', 'field', 'current', 'latest']];
  const counts = { added: 0, removed: 0, changed: 0, unchanged: 0 };
  const fieldCounts = {};
  for (const [id, d] of mapB) {
    if (!mapA.has(id)) { counts.added += 1; rows.push(['ADDED', id, d.name || d.title, '', '', '']); }
  }
  for (const [id, d] of mapA) {
    const n = mapB.get(id);
    if (!n) { counts.removed += 1; rows.push(['REMOVED', id, d.name || d.title, '', '', '']); continue; }
    let diff = false;
    for (const [f, get] of Object.entries(e.fields)) {
      const va = String(get(d) ?? '');
      const vb = String(get(n) ?? '');
      if (va !== vb) { diff = true; fieldCounts[f] = (fieldCounts[f] || 0) + 1; rows.push(['CHANGED', id, n.name || n.title, f, va, vb]); }
    }
    counts[diff ? 'changed' : 'unchanged'] += 1;
  }
  fs.writeFileSync(path.join(outDir, `compare-${e.collection}.csv`), rows.map((r) => r.map(q).join(',')).join('\n') + '\n');
  summary.push({ entity: e.name, current: a.length, latest: b.length, ...counts, fieldCounts });
}

// Accounts and orders: counts only (no personal data in the report).
const people = {};
for (const [label, filter] of [['customers', { role: { $ne: 'admin' } }], ['admins', { role: 'admin' }]]) {
  people[label] = { current: await A.collection('users').countDocuments(filter), latest: await B.collection('users').countDocuments(filter) };
}
people.reviews = { current: await A.collection('reviews').countDocuments(), latest: await B.collection('reviews').countDocuments() };
await mongoose.disconnect();

const md = [
  `# Database comparison: ${currentName} → ${newName}`,
  '',
  `Generated ${new Date().toISOString()}. Read-only; nothing was changed.`,
  '',
  '| Entity | Current | Latest | Added | Removed | Changed | Unchanged | Changed fields |',
  '|---|---|---|---|---|---|---|---|',
  ...summary.map((s) => `| ${s.entity} | ${s.current} | ${s.latest} | ${s.added} | ${s.removed} | ${s.changed} | ${s.unchanged} | ${Object.entries(s.fieldCounts).map(([k, v]) => `${k} ${v}`).join(', ') || '—'} |`),
  '',
  '| Records | Current | Latest |',
  '|---|---|---|',
  ...Object.entries(people).map(([k, v]) => `| ${k} | ${v.current} | ${v.latest} |`),
  '',
  'Details per record: `compare-products.csv`, `compare-categories.csv`, `compare-documentpages.csv`.'
].join('\n');
fs.writeFileSync(path.join(outDir, 'database-comparison.md'), md + '\n');
console.log(md);
