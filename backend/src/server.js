import dotenv from 'dotenv';
import path from 'node:path';
import app from './app.js';
import { connectDB } from './config/db.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const PORT = process.env.PORT || 5001;
if (!process.env.JWT_SECRET || Buffer.byteLength(process.env.JWT_SECRET, 'utf8') < 32) {
  throw new Error('JWT_SECRET must be configured with a unique value of at least 32 bytes.');
}
if (process.env.NODE_ENV === 'production') {
  const allowedOrigins = [process.env.CORS_ORIGINS, process.env.CORS_ORIGIN]
    .filter(Boolean)
    .flatMap((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean));
  const hasInvalidOrigin = allowedOrigins.some((origin) => {
    try {
      const url = new URL(origin);
      return url.protocol !== 'https:' || url.origin !== origin;
    } catch {
      return true;
    }
  });
  if (allowedOrigins.length === 0 || hasInvalidOrigin) {
    throw new Error('Production CORS_ORIGINS must contain exact HTTPS website origins.');
  }
}

await connectDB();

app.listen(PORT, () => {
  console.log(`Station Bicycles API running on port ${PORT}`);
});
