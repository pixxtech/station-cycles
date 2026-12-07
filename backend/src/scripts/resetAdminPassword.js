import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import { isValidPassword } from '../utils/password.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.ADMIN_NEW_PASSWORD || '';

if (!email || !isValidPassword(password, 20)) {
  throw new Error('Set ADMIN_EMAIL and a unique ADMIN_NEW_PASSWORD of at least 20 characters and no more than 72 bytes.');
}

try {
  await connectDB();

  const admin = await User.findOne({ email, role: 'admin' });
  if (!admin) {
    throw new Error('No admin account exists for the configured email.');
  }

  admin.password = password;
  await admin.save();
  console.log('Admin password reset.');
} finally {
  await mongoose.disconnect();
}
