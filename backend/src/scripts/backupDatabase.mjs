// Read-only backup of a MongoDB database: one EJSON file per collection (types such as ObjectId and
// Date are preserved), its indexes, and a manifest with document counts and SHA-256 checksums.
// Usage (from backend/): node src/scripts/backupDatabase.mjs <dbName> <outputParentDir>
// The output may contain customer data: keep it outside the Git repository.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
dotenv.config();

const [, , dbName, parentDir] = process.argv;
if (!dbName || !parentDir) throw new Error('Usage: backupDatabase.mjs <dbName> <outputParentDir>');
const repoRoot = path.resolve(process.cwd(), '..');
const rel = path.relative(repoRoot, path.resolve(parentDir));
if (!rel || (!rel.startsWith('..') && !path.isAbsolute(rel))) {
  throw new Error('Refusing to write a backup inside the Git repository.');
}
const { EJSON } = mongoose.mongo.BSON;
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const outDir = path.resolve(parentDir, `${dbName}-${stamp}`);
fs.mkdirSync(outDir, { recursive: true });

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.getClient().db(dbName);
const manifest = { database: dbName, createdAt: new Date().toISOString(), collections: [] };

for (const { name, type } of await db.listCollections().toArray()) {
  if (type !== 'collection' || name.startsWith('system.')) continue;
  const file = path.join(outDir, `${name}.ejson`);
  const out = fs.createWriteStream(file, 'utf8');
  const hash = crypto.createHash('sha256');
  let count = 0;
  for await (const doc of db.collection(name).find({}).sort({ _id: 1 })) {
    const line = `${EJSON.stringify(doc, { relaxed: false })}\n`;
    out.write(line);
    hash.update(line);
    count += 1;
  }
  await new Promise((resolve) => out.end(resolve));
  const indexes = (await db.collection(name).indexes()).filter((i) => i.name !== '_id_');
  manifest.collections.push({ name, count, sha256: hash.digest('hex'), indexes });
  console.log(`${name}: ${count} documents`);
}
await mongoose.disconnect();
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`Backup written to ${outDir}`);
