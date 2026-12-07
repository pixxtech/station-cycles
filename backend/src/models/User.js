import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { verifyLegacyCubeCartPassword } from '../utils/authRules.js';

const adminPermissionSchema = new mongoose.Schema({
  read: { type: Boolean, default: false },
  write: { type: Boolean, default: false },
  edit: { type: Boolean, default: false },
  delete: { type: Boolean, default: false }
}, { _id: false });

const userSchema = new mongoose.Schema({
  title: { type: String, default: '' },
  firstName: { type: String, required: true, trim: true },
  lastName: { type: String, default: '', trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true, select: false },
  passwordScheme: { type: String, enum: ['bcrypt', 'legacy-cubecart'], default: 'bcrypt' },
  legacyPasswordSalt: { type: String, default: '', select: false },
  phone: { type: String, default: '' },
  mobile: { type: String, default: '' },
  companyName: { type: String, default: '' },
  emailOptIn: { type: Boolean, default: false },
  htmlEmail: { type: Boolean, default: true },
  termsAcceptedAt: { type: Date, default: null },
  address: {
    line1: { type: String, default: '' },
    line2: { type: String, default: '' },
    town: { type: String, default: '' },
    county: { type: String, default: '' },
    postcode: { type: String, default: '' },
    country: { type: String, default: 'United Kingdom' }
  },
  role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
  username: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
  notes: { type: String, default: '' },
  isSuperAdmin: { type: Boolean, default: false },
  permissions: { type: Map, of: adminPermissionSchema, default: undefined },
  tokenVersion: { type: Number, default: 0 },
  resetPasswordTokenHash: { type: String, default: undefined, select: false },
  resetPasswordExpiresAt: { type: Date, default: undefined, select: false },
  legacyCustomerId: { type: Number, sparse: true, unique: true },
  legacyAdminId: { type: Number, sparse: true, unique: true }
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password') || this.passwordScheme === 'legacy-cubecart') return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  if (this.passwordScheme === 'legacy-cubecart') {
    return Promise.resolve(verifyLegacyCubeCartPassword(candidate, this.legacyPasswordSalt, this.password));
  }
  return bcrypt.compare(candidate, this.password);
};

export default mongoose.model('User', userSchema);
