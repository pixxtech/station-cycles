// Creates a privacy-masked copy of the main database for staging.
// The source database is only read. The target must be a new database whose name ends in "_staging".
//
// Usage (from backend/): node src/scripts/createStagingCopy.mjs <sourceDb> <targetDb> [--replace]
//   e.g. node src/scripts/createStagingCopy.mjs station_bicycles station_bicycles_staging
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
dotenv.config();

const [, , sourceName, targetName, flag] = process.argv;
if (!sourceName || !targetName) throw new Error('Usage: createStagingCopy.mjs <sourceDb> <targetDb> [--replace]');
if (!/_staging$/.test(targetName)) throw new Error('Target database name must end in "_staging".');
if (sourceName === targetName) throw new Error('Source and target must differ.');

// Staging copies keep the catalogue but never real customer contact details.
const maskEmail = (kind, id) => `${kind}-${id}@staging.invalid`;
const unusablePassword = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), 10);

const MASKS = {
  // Customers lose username and any reset token entirely (setting them to undefined would store null).
  users: ({ username, resetPasswordTokenHash, resetPasswordExpiresAt, ...d }) => (d.role === 'admin'
    ? { ...d, ...(username !== undefined ? { username } : {}), ...(resetPasswordTokenHash !== undefined ? { resetPasswordTokenHash, resetPasswordExpiresAt } : {}) }
    : {
    ...d,
    title: '',
    firstName: 'Customer',
    lastName: String(d.legacyCustomerId ?? d._id),
    email: maskEmail('customer', d._id),
    password: unusablePassword,
    passwordScheme: 'bcrypt',
    legacyPasswordSalt: '',
    phone: '',
    mobile: '',
    companyName: '',
    notes: '',
    address: { line1: '', line2: '', town: '', county: '', postcode: '', country: d.address?.country || 'United Kingdom' },
  }),
  reviews: (d) => ({ ...d, email: d.email ? maskEmail('reviewer', d._id) : '' }),
  orders: (d) => ({ ...d, customer: { ...d.customer, firstName: 'Customer', lastName: 'Masked', email: maskEmail('order', d._id), phone: '00000000000', addressLine1: 'Masked', addressLine2: '', postcode: 'E17 0AA' } }),
  contactmessages: (d) => ({ ...d, name: 'Masked contact', email: maskEmail('contact', d._id), phone: '' }),
  servicebookings: (d) => ({ ...d, name: 'Masked booking', email: maskEmail('booking', d._id), phone: '00000000000' }),
  newslettersubscribers: (d) => ({ ...d, email: maskEmail('newsletter', d._id) })
};

await mongoose.connect(process.env.MONGODB_URI);
const client = mongoose.connection.getClient();
const source = client.db(sourceName);
const target = client.db(targetName);

const existing = await target.listCollections().toArray();
if (existing.length && flag !== '--replace') {
  throw new Error(`${targetName} already has ${existing.length} collections. Re-run with --replace to rebuild it.`);
}
if (existing.length) await target.dropDatabase();

const report = [];
for (const { name, type } of await source.listCollections().toArray()) {
  if (type !== 'collection' || name.startsWith('system.')) continue;
  const docs = await source.collection(name).find({}).toArray();
  const mask = MASKS[name];
  const out = mask ? docs.map(mask) : docs;
  if (out.length) await target.collection(name).insertMany(out, { ordered: true });
  else await target.createCollection(name);
  const indexes = (await source.collection(name).indexes()).filter((i) => i.name !== '_id_');
  for (const { key, name: indexName, v, ns, ...options } of indexes) {
    await target.collection(name).createIndex(key, { name: indexName, ...options });
  }
  const copied = await target.collection(name).countDocuments();
  report.push({ collection: name, source: docs.length, staging: copied, masked: Boolean(mask), indexes: indexes.length });
  if (copied !== docs.length) throw new Error(`Count mismatch in ${name}: ${docs.length} vs ${copied}`);
}

console.table(report);
const leaked = await target.collection('users').countDocuments({ role: { $ne: 'admin' }, email: { $not: /@staging\.invalid$/ } });
console.log(`Non-admin users with a real email address in ${targetName}: ${leaked}`);
await mongoose.disconnect();
if (leaked) process.exit(1);
