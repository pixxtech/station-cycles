import express from 'express';
import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import User from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { isValidPassword } from '../utils/password.js';
import { createPasswordResetToken, hashPasswordResetToken } from '../utils/authRules.js';
import { assertEmailConfigured, sendPasswordResetEmail } from '../services/email.js';

const router = express.Router();

const isValidEmail = (email) =>
  typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
const isValidPhone = (phone) =>
  typeof phone === 'string' && phone.trim().length > 0 && /^[0-9+().\s-]+$/.test(phone.trim());
const genericResetMessage = 'If an account exists for that email, password reset instructions will be sent.';
// Shop staff share one internet address, so limits are per address AND per kind of request,
// and a successful login does not count: only failed attempts are limited (brute-force protection).
const limiterOptions = {
  windowMs: 15 * 60 * 1000,
  standardHeaders: true,
  legacyHeaders: false
};
const loginLimiter = rateLimit({
  ...limiterOptions,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { success: false, message: 'Too many failed login attempts. Please wait 15 minutes and try again.' }
});
const adminLoginLimiter = rateLimit({
  ...limiterOptions,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { success: false, message: 'Too many failed login attempts. Please wait 15 minutes and try again.' }
});
const accountLimiter = rateLimit({
  ...limiterOptions,
  limit: 10,
  message: { success: false, message: 'Too many requests. Please try again later.' }
});

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role, tokenVersion: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function publicUser(user) {
  const permissions = user.permissions instanceof Map
    ? Object.fromEntries(Array.from(user.permissions.entries(), ([name, value]) => [
      name,
      typeof value?.toObject === 'function' ? value.toObject() : value
    ]))
    : user.permissions;
  return {
    id: user._id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    title: user.title,
    companyName: user.companyName,
    phone: user.phone,
    mobile: user.mobile,
    address: user.address,
    emailOptIn: user.emailOptIn,
    htmlEmail: user.htmlEmail,
    role: user.role,
    username: user.username,
    isSuperAdmin: user.isSuperAdmin,
    permissions
  };
}

async function establishSession(user, password) {
  if (!user || !(await user.comparePassword(password))) return null;
  if (user.passwordScheme === 'legacy-cubecart' && Buffer.byteLength(password, 'utf8') <= 72) {
    user.password = password;
    user.passwordScheme = 'bcrypt';
    user.legacyPasswordSalt = '';
    await user.save();
  }
  return { token: signToken(user), user: publicUser(user) };
}

router.post('/register', accountLimiter, async (req, res, next) => {
  try {
    const {
      title = '',
      firstName,
      lastName,
      email,
      password,
      passwordConfirmation,
      companyName = '',
      phone,
      mobile = '',
      address,
      emailOptIn = false,
      htmlEmail = true,
      termsAccepted
    } = req.body;
    if (
      typeof firstName !== 'string' || !firstName.trim() ||
      typeof lastName !== 'string' || !lastName.trim() ||
      !isValidEmail(email) ||
      typeof password !== 'string' || password !== passwordConfirmation ||
      termsAccepted !== true
    ) {
      return res.status(400).json({ success: false, message: 'Complete all required fields, confirm your password, and accept the terms.' });
    }
    if (
      !isValidPhone(phone) ||
      (mobile !== '' && !isValidPhone(mobile)) ||
      !address || typeof address !== 'object' || Array.isArray(address) ||
      Object.entries(address).some(([field, value]) =>
        !['line1', 'line2', 'town', 'county', 'postcode', 'country'].includes(field) ||
        typeof value !== 'string'
      ) ||
      ['line1', 'town', 'county', 'postcode', 'country'].some((field) =>
        typeof address[field] !== 'string' || !address[field].trim()
      )
    ) {
      return res.status(400).json({ success: false, message: 'Profile fields have an invalid format.' });
    }
    if (
      [title, companyName].some((value) => typeof value !== 'string') ||
      typeof emailOptIn !== 'boolean' || typeof htmlEmail !== 'boolean'
    ) {
      return res.status(400).json({ success: false, message: 'Profile fields have an invalid format.' });
    }
    if (!isValidPassword(password)) {
      return res.status(400).json({ success: false, message: 'Password must be at least 12 characters and no more than 72 bytes.' });
    }
    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    const user = await User.create({
      title: title.trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
      email: normalizedEmail,
      password,
      companyName: companyName.trim(),
      phone: phone.trim(),
      mobile: mobile.trim(),
      address: Object.fromEntries(
        ['line1', 'line2', 'town', 'county', 'postcode', 'country']
          .filter((field) => address[field] !== undefined)
          .map((field) => [field, address[field].trim()])
      ),
      emailOptIn,
      htmlEmail,
      termsAcceptedAt: new Date(),
      role: 'customer'
    });
    const session = await establishSession(user, password);
    res.status(201).json({
      success: true,
      ...session
    });
  } catch (err) {
    next(err);
  }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!isValidEmail(email) || typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 1024) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }
    const user = await User.findOne({ email: email.toLowerCase().trim() })
      .select('+password +legacyPasswordSalt');
    const session = await establishSession(user, password);
    if (!session) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }
    res.json({ success: true, ...session });
  } catch (err) {
    next(err);
  }
});

router.post('/admin-login', adminLoginLimiter, async (req, res, next) => {
  try {
    const { usernameOrEmail, password } = req.body;
    if (
      typeof usernameOrEmail !== 'string' || !usernameOrEmail.trim() ||
      typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 1024
    ) {
      return res.status(400).json({ success: false, message: 'Username/email and password are required.' });
    }
    const identifier = usernameOrEmail.trim().toLowerCase();
    const user = await User.findOne({
      role: 'admin',
      $or: [{ email: identifier }, { username: identifier }]
    }).select('+password +legacyPasswordSalt');
    const session = await establishSession(user, password);
    if (!session) {
      return res.status(401).json({ success: false, message: 'Invalid administrator credentials.' });
    }
    res.json({ success: true, ...session });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', accountLimiter, async (req, res, next) => {
  try {
    const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }

    const siteUrl = (process.env.PUBLIC_SITE_URL || '').replace(/\/+$/, '');
    if (!siteUrl) {
      const error = new Error('PUBLIC_SITE_URL must be configured before sending password reset emails.');
      error.status = 503;
      return next(error);
    }
    try {
      assertEmailConfigured();
    } catch (error) {
      return next(error);
    }

    const user = await User.findOne({ email }).select('+resetPasswordTokenHash +resetPasswordExpiresAt');
    if (!user) return res.json({ success: true, message: genericResetMessage });

    const { token, tokenHash } = createPasswordResetToken();
    user.resetPasswordTokenHash = tokenHash;
    user.resetPasswordExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await user.save();

    const resetUrl = `${siteUrl}/reset-password?token=${encodeURIComponent(token)}`;
    try {
      await sendPasswordResetEmail(user, resetUrl);
    } catch (error) {
      user.resetPasswordTokenHash = undefined;
      user.resetPasswordExpiresAt = undefined;
      await user.save();
      return next(error);
    }
    res.json({ success: true, message: genericResetMessage });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', accountLimiter, async (req, res, next) => {
  try {
    const { token, newPassword, passwordConfirmation } = req.body;
    if (
      typeof token !== 'string' || token.length !== 64 ||
      !isValidPassword(newPassword) || newPassword !== passwordConfirmation
    ) {
      return res.status(400).json({ success: false, message: 'Use a valid reset link and matching password of at least 12 characters.' });
    }

    const user = await User.findOne({
      resetPasswordTokenHash: hashPasswordResetToken(token),
      resetPasswordExpiresAt: { $gt: new Date() }
    }).select('+password +resetPasswordTokenHash +resetPasswordExpiresAt');
    if (!user) {
      return res.status(400).json({ success: false, message: 'This password reset link is invalid or has expired.' });
    }

    user.password = newPassword;
    user.passwordScheme = 'bcrypt';
    user.legacyPasswordSalt = '';
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpiresAt = undefined;
    user.tokenVersion += 1;
    await user.save();
    res.json({ success: true, message: 'Password reset successfully. Please sign in with your new password.' });
  } catch (err) {
    next(err);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (
      typeof currentPassword !== 'string' ||
      Buffer.byteLength(currentPassword, 'utf8') > 1024 ||
      !isValidPassword(newPassword)
    ) {
      return res.status(400).json({ success: false, message: 'Use your current password and a new password of at least 12 characters and no more than 72 bytes.' });
    }

    const user = await User.findById(req.user._id).select('+password +legacyPasswordSalt');
    if (!user || !(await user.comparePassword(currentPassword))) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }

    user.password = newPassword;
    user.passwordScheme = 'bcrypt';
    user.legacyPasswordSalt = '';
    user.tokenVersion += 1;
    await user.save();
    res.json({
      success: true,
      message: 'Password updated.',
      token: signToken(user)
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const { title, firstName, lastName, email, companyName, phone, mobile, emailOptIn, htmlEmail, address } = req.body;
    const updates = {};
    for (const [field, value] of Object.entries({ title, companyName })) {
      if (value === undefined) continue;
      if (typeof value !== 'string') return res.status(400).json({ success: false, message: `${field} must be text.` });
      updates[field] = value.trim();
    }
    if (firstName !== undefined) {
      if (typeof firstName !== 'string' || !firstName.trim()) {
        return res.status(400).json({ success: false, message: 'First name is required.' });
      }
      updates.firstName = firstName.trim();
    }
    if (lastName !== undefined) {
      if (typeof lastName !== 'string') return res.status(400).json({ success: false, message: 'Last name must be text.' });
      updates.lastName = lastName.trim();
    }
    if (email !== undefined) {
      if (!isValidEmail(email)) return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
      const normalizedEmail = email.trim().toLowerCase();
      if (await User.exists({ _id: { $ne: req.user._id }, email: normalizedEmail })) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      }
      updates.email = normalizedEmail;
    }
    for (const field of ['phone', 'mobile']) {
      if (req.body[field] === undefined) continue;
      if (!isValidPhone(req.body[field])) return res.status(400).json({ success: false, message: `${field} is invalid.` });
      updates[field] = req.body[field].trim();
    }
    for (const field of ['emailOptIn', 'htmlEmail']) {
      if (req.body[field] === undefined) continue;
      if (typeof req.body[field] !== 'boolean') return res.status(400).json({ success: false, message: `${field} must be true or false.` });
      updates[field] = req.body[field];
    }
    if (address !== undefined) {
      const addressFields = ['line1', 'line2', 'town', 'county', 'postcode', 'country'];
      if (!address || typeof address !== 'object' || Array.isArray(address)) {
        return res.status(400).json({ success: false, message: 'Address must be an object.' });
      }
      for (const field of addressFields) {
        if (address[field] === undefined) continue;
        if (typeof address[field] !== 'string') {
          return res.status(400).json({ success: false, message: `Address ${field} must be text.` });
        }
        updates[`address.${field}`] = address[field].trim();
      }
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, message: 'No profile fields were provided.' });
    }

    const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, {
      new: true,
      runValidators: true
    }).select('-password');
    if (!user) return res.status(404).json({ success: false, message: 'Account not found.' });
    res.json({ success: true, user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ success: true, user: publicUser(req.user) });
});

export default router;
