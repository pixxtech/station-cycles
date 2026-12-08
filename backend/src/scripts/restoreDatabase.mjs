// Restores a backup made by backupDatabase.mjs into a NEW, EMPTY database, after verifying every
// checksum. It never writes into a database that already has data.
// Usage (from backend/): node src/scripts/restoreDatabase.mjs <backupDir> <targetDbName>
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const [, , backupDir, targetName] = process.argv;
if (!backupDir || !targetName) throw new Error('Usage: restoreDatabase.mjs <backupDir> <targetDbName>');
const { EJSON } = mongoose.mongo.BSON;
const manifest = JSON.parse(fs.readFileSync(path.join(backupDir, 'manifest.json'), 'utf8'));

// 1. Verify the files before touching any database.
for (const c of manifest.collections) {
  const text = fs.readFileSync(path.join(backupDir, `${c.name}.ejson`), 'utf8');
  const sha = crypto.createHash('sha256').update(text).digest('hex');
  const lines = text ? text.split('\n').filter(Boolean).length : 0;
  if (sha !== c.sha256 || lines !== c.count) throw new Error(`Backup file ${c.name} is damaged (checksum or count mismatch).`);
}
console.log(`Backup verified: ${manifest.collections.length} collections from ${manifest.database} (${manifest.createdAt}).`);

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.getClient().db(targetName);
const existing = await db.listCollections().toArray();
if (existing.length) throw new Error(`${targetName} already contains ${existing.length} collections. Restore only into a new, empty database.`);

// 2. Restore documents and indexes, then compare counts.
for (const c of manifest.collections) {
  const docs = fs.readFileSync(path.join(backupDir, `${c.name}.ejson`), 'utf8').split('\n').filter(Boolean).map((l) => EJSON.parse(l, { relaxed: false }));
  if (docs.length) {
    for (let i = 0; i < docs.length; i += 1000) await db.collection(c.name).insertMany(docs.slice(i, i + 1000), { ordered: true });
  } else {
    await db.createCollection(c.name);
  }
  for (const { key, name, v, ns, ...options } of c.indexes) await db.collection(c.name).createIndex(key, { name, ...options });
  const restored = await db.collection(c.name).countDocuments();
  if (restored !== c.count) throw new Error(`${c.name}: restored ${restored}, expected ${c.count}`);
  console.log(`${c.name}: ${restored} restored`);
}
await mongoose.disconnect();
console.log(`Restore into ${targetName} complete and verified.`);
