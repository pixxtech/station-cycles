import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'node:path';
import { connectDB } from '../config/db.js';
import User from '../models/User.js';
import { isValidPassword } from '../utils/password.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const email = (process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
const password = process.env.INITIAL_ADMIN_PASSWORD || '';

if (!email || !isValidPassword(password, 20)) {
  throw new Error('Set INITIAL_ADMIN_EMAIL and a unique INITIAL_ADMIN_PASSWORD of at least 20 characters and no more than 72 bytes.');
}

try {
  await connectDB();

  const [existingUser, existingAdmin] = await Promise.all([
    User.findOne({ email }),
    User.findOne({ role: 'admin' })
  ]);
  if (existingUser) {
    if (existingUser.role !== 'admin') {
      throw new Error('The configured email already belongs to a non-admin account; no changes were made.');
    }
    console.log('An admin account already exists for that email; no changes were made.');
  } else if (existingAdmin) {
    throw new Error('An admin account already exists; refusing to create another initial admin.');
  } else {
    await User.create({
      firstName: 'Edgware',
      lastName: 'Admin',
      email,
      password,
      role: 'admin',
      isSuperAdmin: true
    });
    console.log('Initial admin account created.');
  }
} finally {
  await mongoose.disconnect();
}
