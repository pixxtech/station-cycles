import dotenv from 'dotenv';
import path from 'node:path';
import app from './app.js';
import { connectDB } from './config/db.js';
import { parseCorsOrigins } from './utils/corsOrigins.js';
import mongoose from 'mongoose';
import { assertDatabaseMatchesEnv } from './config/appEnv.js';
import { startOutboxWorker } from './services/notifications.js';
import { startWhatsAppWorker } from './services/whatsapp.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const PORT = process.env.PORT || 5001;
if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET, 'utf8') < 32) {
  throw new Error('JWT_SECRET must be configured with a unique value of at least 32 bytes.');
}
{
  const { origins, ignored } = parseCorsOrigins();
  if (ignored.length) {
    console.warn(`CORS: ignoring origins that are not allowed here: ${ignored.join(', ')}`);
  }
  if (process.env.NODE_ENV === 'production' && origins.length === 0) {
    throw new Error('Production CORS_ORIGINS must contain at least one exact HTTPS website origin, e.g. https://stationbicycles.co.uk');
  }
  console.log(`CORS: allowing ${origins.join(', ') || '(none)'}`);
}

await connectDB();
const appEnv = assertDatabaseMatchesEnv(mongoose.connection.name);
console.log(`APP_ENV: ${appEnv} (database ${mongoose.connection.name})`);
startOutboxWorker();
startWhatsAppWorker();

app.listen(PORT, () => {
  console.log(`Station Bicycles API running on port ${PORT}`);
});
