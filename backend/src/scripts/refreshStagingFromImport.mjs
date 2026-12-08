// Rebuilds the staging database from a test import of the latest CubeCart export, keeping
// named admin accounts and the shop settings. Source databases are only read.
// Usage (from backend/):
//   node src/scripts/refreshStagingFromImport.mjs <importDb> <admin1,admin2,...> [productionDbForMissingAdmins]
// The target is always station_bicycles_staging (back it up first with backupDatabase.mjs).
import { spawnSync } from 'node:child_process';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const TARGET = 'station_bicycles_staging';
const [, , importDb, adminList, fallbackDb] = process.argv;
if (!importDb || !adminList) throw new Error('Usage: refreshStagingFromImport.mjs <importDb> <admins,comma,separated> [fallbackDb]');
if (!/_staging$/.test(importDb)) throw new Error('The import database must be a *_staging test database.');
const wanted = adminList.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

await mongoose.connect(process.env.MONGODB_URI);
const client = mongoose.connection.getClient();
const target = client.db(TARGET);

// 1. Keep: the named admins (from staging, else read from the fallback database) and the settings.
const admins = [];
for (const username of wanted) {
  let doc = await target.collection('users').findOne({ role: 'admin', username });
  let from = TARGET;
  if (!doc && fallbackDb) { doc = await client.db(fallbackDb).collection('users').findOne({ role: 'admin', username }); from = fallbackDb; }
  if (!doc) throw new Error(`Admin "${username}" not found in ${TARGET}${fallbackDb ? ` or ${fallbackDb}` : ''}. Nothing changed.`);
  admins.push(doc);
  console.log(`keep admin ${username} (from ${from})`);
}
const settings = await target.collection('storesettings').find({}).toArray();
console.log(`keep ${settings.length} storesettings document(s)`);
await mongoose.disconnect();

// 2. Masked copy of the import into staging (replaces the staging database).
const copy = spawnSync(process.execPath, ['src/scripts/createStagingCopy.mjs', importDb, TARGET, '--replace'], { stdio: 'inherit' });
if (copy.status !== 0) throw new Error('Masked copy failed. Restore staging from the backup taken before this run.');

// 3. Replace the imported (old CubeCart) admins with the kept ones, and restore the settings.
await mongoose.connect(process.env.MONGODB_URI);
const t = mongoose.connection.getClient().db(TARGET);
const removed = await t.collection('users').deleteMany({ role: 'admin' });
await t.collection('users').insertMany(admins);
if (settings.length) {
  await t.collection('storesettings').deleteMany({});
  await t.collection('storesettings').insertMany(settings);
}
console.log(`replaced ${removed.deletedCount} imported admins with ${admins.length} kept admins`);

// 4. Checks.
const users = t.collection('users');
const checks = {
  admins: (await users.find({ role: 'admin' }).project({ username: 1 }).toArray()).map((a) => a.username).sort().join(', '),
  customers: await users.countDocuments({ role: { $ne: 'admin' } }),
  customersWithRealEmail: await users.countDocuments({ role: { $ne: 'admin' }, email: { $not: /@staging\.invalid$/ } }),
  customersWithRealName: await users.countDocuments({ role: { $ne: 'admin' }, firstName: { $ne: 'Customer' } }),
  customersWithPhoneOrAddress: await users.countDocuments({ role: { $ne: 'admin' }, $or: [{ phone: { $nin: ['', null] } }, { mobile: { $nin: ['', null] } }, { 'address.line1': { $nin: ['', null] } }, { 'address.postcode': { $nin: ['', null] } }] }),
  products: await t.collection('products').countDocuments(),
  categories: await t.collection('categories').countDocuments(),
  pages: await t.collection('documentpages').countDocuments(),
  storesettings: await t.collection('storesettings').countDocuments()
};
console.log(checks);
await mongoose.disconnect();
if (checks.customersWithRealEmail || checks.customersWithRealName || checks.customersWithPhoneOrAddress) process.exit(1);
