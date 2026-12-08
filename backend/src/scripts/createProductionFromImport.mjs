// Creates a NEW production database from a test import of the live CubeCart export, keeping the
// current production admins and shop settings. Source databases are only read; an existing
// database is never overwritten.
// Usage (from backend/):
//   node src/scripts/createProductionFromImport.mjs <importDb> <newDb station_live_YYYYMMDD> <currentProductionDb>
//   e.g. node src/scripts/createProductionFromImport.mjs station_import_20261207_staging station_live_20261207 station_bicycles
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const [, , importName, targetName, currentName] = process.argv;
if (!importName || !targetName || !currentName) throw new Error('Usage: createProductionFromImport.mjs <importDb> <newDb> <currentProductionDb>');
if (!/^station_live_\d{8}$/.test(targetName)) throw new Error('New database name must look like station_live_YYYYMMDD.');
if (new Set([importName, targetName, currentName]).size !== 3) throw new Error('The three databases must differ.');

// Image paths in the export that do not match the files on the server.
const PATH_FIXES = [
  ['/images/uploads/Bike services /BULK Alloy 170mm L', '/images/uploads/Bike services/BULK Alloy 170mm L']
];

await mongoose.connect(process.env.MONGODB_URI);
const client = mongoose.connection.getClient();
const source = client.db(importName);
const current = client.db(currentName);
const target = client.db(targetName);

if ((await target.listCollections().toArray()).length) throw new Error(`${targetName} already exists. Nothing changed.`);
const admins = await current.collection('users').find({ role: 'admin' }).toArray();
const settings = await current.collection('storesettings').find({}).toArray();
if (!admins.length || !settings.length) throw new Error(`${currentName} has no admins or no settings. Nothing changed.`);

const report = [];
for (const { name, type } of await source.listCollections().toArray()) {
  if (type !== 'collection' || name.startsWith('system.')) continue;
  const docs = await source.collection(name).find({}).toArray();
  if (docs.length) await target.collection(name).insertMany(docs, { ordered: true });
  else await target.createCollection(name);
  const copied = await target.collection(name).countDocuments();
  if (copied !== docs.length) throw new Error(`Count mismatch in ${name}: ${docs.length} vs ${copied}`);
  report.push({ collection: name, import: docs.length, copied });
}

// Indexes: those of the import plus any the current production database has (e.g. order idempotency).
for (const db of [source, current]) {
  for (const { name, type } of await db.listCollections().toArray()) {
    if (type !== 'collection' || name.startsWith('system.')) continue;
    for (const { key, name: indexName, v, ns, ...options } of (await db.collection(name).indexes()).filter((i) => i.name !== '_id_')) {
      try { await target.collection(name).createIndex(key, { name: indexName, ...options }); }
      catch (e) { if (e.codeName !== 'IndexOptionsConflict' && e.codeName !== 'IndexKeySpecsConflict') throw e; }
    }
  }
}

// Admins and settings come from the current production database.
const removed = await target.collection('users').deleteMany({ role: 'admin' });
await target.collection('users').insertMany(admins);
await target.collection('storesettings').deleteMany({});
await target.collection('storesettings').insertMany(settings);

let fixed = 0;
for (const [from, to] of PATH_FIXES) {
  for (const d of await target.collection('products').find({ $or: [{ image: { $regex: `^${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` } }, { galleryImages: { $elemMatch: { $regex: from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') } } }] }).toArray()) {
    const swap = (s) => (typeof s === 'string' ? s.replace(from, to) : s);
    await target.collection('products').updateOne({ _id: d._id }, { $set: { image: swap(d.image), galleryImages: (d.galleryImages || []).map(swap) } });
    fixed += 1;
  }
}

console.table(report);
console.log({
  replacedImportedAdmins: removed.deletedCount,
  admins: (await target.collection('users').find({ role: 'admin' }).project({ username: 1 }).toArray()).map((a) => a.username).sort().join(', '),
  customers: await target.collection('users').countDocuments({ role: { $ne: 'admin' } }),
  products: await target.collection('products').countDocuments(),
  categories: await target.collection('categories').countDocuments(),
  pages: await target.collection('documentpages').countDocuments(),
  storesettings: await target.collection('storesettings').countDocuments(),
  imagePathFixes: fixed
});
await mongoose.disconnect();
