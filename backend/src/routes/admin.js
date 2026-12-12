import express from 'express';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import multer from 'multer';
import { requireAuth, requireAdmin, requireAdminPermission } from '../middleware/auth.js';
import { hasValidImageSignature, isSupportedImageUpload } from '../utils/imageUpload.js';
import { getCloudinaryUrlForLegacyPath, isCloudinaryConfigured, uploadCloudinaryBuffer } from '../services/cloudinaryStorage.js';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import { aiProvider, suggestProductFromImage } from '../services/aiProductSuggest.js';
import Order from '../models/Order.js';
import ServiceBooking from '../models/ServiceBooking.js';
import DocumentPage from '../models/DocumentPage.js';
import Banner from '../models/Banner.js';
import Review from '../models/Review.js';
import User from '../models/User.js';
import StoreSettings from '../models/StoreSettings.js';
import { isValidBlockedDates } from '../utils/bookingRules.js';
import { clearStoreCache } from './store.js';
import { ContactMessage, NewsletterSubscriber } from '../models/Inquiry.js';
import EmailOutbox from '../models/EmailOutbox.js';
import WhatsAppOutbox from '../models/WhatsAppOutbox.js';
import { resolveWhatsApp, kickWhatsApp, maskNumber, cleanTestNumbers } from '../services/whatsapp.js';
import { WHATSAPP_TEMPLATES } from '../services/whatsappTemplates.js';
import { linkStatus, beginLink, unlink } from '../services/whatsappLink.js';
import { kickOutbox } from '../services/notifications.js';
import { emailStatus } from '../services/email.js';
import { isValidPassword } from '../utils/password.js';
import {
  ADMIN_ACTIONS,
  ADMIN_MODULES,
  hasAdminPermission,
  normalizeAdminPermissions,
  permissionsAreWithinGrantor
} from '../utils/authRules.js';

const router = express.Router();
router.use(requireAuth, requireAdmin);
// Any admin change (banner, product, category, settings…) clears the shop's cached homepage at once.
router.use((req, res, next) => {
  if (req.method !== 'GET') res.on('finish', () => { if (res.statusCode < 400) clearStoreCache(); });
  next();
});
router.use((req, res, next) => {
  const section = req.path.split('/')[1];
  const modules = {
    stats: 'dashboard',
    settings: 'settings',
    upload: 'filemanager',
    products: 'products',
    categories: 'categories',
    orders: 'orders',
    bookings: 'bookings',
    docs: 'pages',
    banners: 'banners',
    reviews: 'reviews',
    customers: 'customers',
    inquiries: 'inquiries',
    'newsletter-subscribers': 'newsletter',
    users: 'administrators',
    'email-outbox': 'orders',
    'whatsapp-outbox': 'orders',
    'whatsapp-link': 'settings',
    'email-settings': 'settings'
  };
  const moduleName = modules[section];
  if (!moduleName) {
    return res.status(404).json({ success: false, message: 'Admin module not found.' });
  }
  const action = {
    GET: 'read',
    POST: section === 'upload' ? 'write' : 'write',
    PUT: 'edit',
    PATCH: 'edit',
    DELETE: 'delete'
  }[req.method];
  if (!action) return res.status(405).json({ success: false, message: 'Action not supported.' });
  // Staff who can add or edit products must be able to pick a category, so reading the category
  // list is allowed with Products access too. Changing categories still needs Categories access.
  if (section === 'categories' && req.method === 'GET' && req.path === '/categories'
    && (hasAdminPermission(req.user, 'products', 'write') || hasAdminPermission(req.user, 'products', 'edit'))) {
    return next();
  }
  return requireAdminPermission(moduleName, action)(req, res, next);
});
const orderStatuses = ['Pending', 'Processing', 'Ready for Collection', 'Shipped', 'Completed', 'Cancelled'];
const bookingStatuses = ['New', 'Confirmed', 'In Workshop', 'Completed', 'Cancelled'];
const productFields = [
  'name', 'productCode', 'description', 'testingNote', 'quantity', 'price', 'salePrice',
  'image', 'galleryImages', 'primaryLegacyCatId', 'legacyCatIds', 'categoryIds',
  'stockLevel', 'useStockLevel', 'purchasable', 'stockWarn', 'showFeatured', 'popularity',
  'bikeType', 'brand', 'specifications', 'disabled', 'metaTitle', 'metaDesc', 'metaKeywords',
  'eanupcCode', 'prodWeight', 'taxType', 'taxInclusive', 'digital', 'digitalDir'
];
const categoryFields = [
  'name', 'description', 'parentLegacyId', 'priority', 'hide', 'image', 'imageTwo',
  'noProducts', 'metaTitle', 'metaDesc', 'metaKeywords'
];
const documentFields = [
  'title', 'content', 'order', 'image', 'imageTwo', 'metaTitle', 'metaDesc', 'metaKeywords'
];

function pickFields(input, fields) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    const error = new Error('A JSON object is required.');
    error.status = 400;
    throw error;
  }
  return Object.fromEntries(fields.filter((field) => Object.hasOwn(input, field)).map((field) => [field, input[field]]));
}

function validateProductInput(input, partial = false) {
  const data = pickFields(input, productFields);
  for (const field of [
    'productCode', 'description', 'testingNote', 'image', 'bikeType', 'brand',
    'metaTitle', 'metaDesc', 'metaKeywords', 'eanupcCode', 'digitalDir'
  ]) {
    if (Object.hasOwn(data, field) && typeof data[field] !== 'string') {
      const error = new Error(`${field} must be text.`);
      error.status = 400;
      throw error;
    }
  }
  if (!partial || Object.hasOwn(data, 'name')) {
    if (typeof data.name !== 'string' || !data.name.trim()) {
      const error = new Error('Product name is required.');
      error.status = 400;
      throw error;
    }
    data.name = data.name.trim();
  }
  for (const field of ['price', 'salePrice', 'quantity', 'stockLevel', 'stockWarn', 'popularity', 'prodWeight', 'taxType', 'primaryLegacyCatId']) {
    if (!Object.hasOwn(data, field)) continue;
    const value = Number(data[field]);
    if (!Number.isFinite(value) || value < 0) {
      const error = new Error(`${field} must be a non-negative number.`);
      error.status = 400;
      throw error;
    }
    data[field] = value;
  }
  for (const field of ['quantity', 'stockLevel', 'stockWarn', 'popularity', 'taxType', 'primaryLegacyCatId']) {
    if (Object.hasOwn(data, field) && !Number.isInteger(data[field])) {
      const error = new Error(`${field} must be a whole number.`);
      error.status = 400;
      throw error;
    }
  }
  for (const field of ['useStockLevel', 'purchasable', 'showFeatured', 'disabled', 'taxInclusive', 'digital']) {
    if (Object.hasOwn(data, field) && typeof data[field] !== 'boolean') {
      const error = new Error(`${field} must be true or false.`);
      error.status = 400;
      throw error;
    }
  }
  if (Object.hasOwn(data, 'galleryImages') && (!Array.isArray(data.galleryImages) || data.galleryImages.some((image) => typeof image !== 'string'))) {
    const error = new Error('galleryImages must be an array of image paths.');
    error.status = 400;
    throw error;
  }
  if (Object.hasOwn(data, 'legacyCatIds') && (!Array.isArray(data.legacyCatIds) ||
    data.legacyCatIds.some((id) => !Number.isInteger(id) || id < 0))) {
    const error = new Error('legacyCatIds must be an array of non-negative whole numbers.');
    error.status = 400;
    throw error;
  }
  if (Object.hasOwn(data, 'categoryIds') && (!Array.isArray(data.categoryIds) ||
    data.categoryIds.some((id) => typeof id !== 'string' || !/^[0-9a-f]{24}$/i.test(id)))) {
    const error = new Error('categoryIds must be an array of valid category IDs.');
    error.status = 400;
    throw error;
  }
  if (Object.hasOwn(data, 'specifications') && (!Array.isArray(data.specifications) || data.specifications.some((spec) =>
    !spec || typeof spec.label !== 'string' || typeof spec.value !== 'string'
  ))) {
    const error = new Error('Product specifications must contain text labels and values.');
    error.status = 400;
    throw error;
  }
  return data;
}

function validateCategoryInput(input, partial = false) {
  const data = pickFields(input, categoryFields);
  for (const field of ['description', 'image', 'imageTwo', 'metaTitle', 'metaDesc', 'metaKeywords']) {
    if (Object.hasOwn(data, field) && typeof data[field] !== 'string') {
      const error = new Error(`${field} must be text.`);
      error.status = 400;
      throw error;
    }
  }
  if (!partial || Object.hasOwn(data, 'name')) {
    if (typeof data.name !== 'string' || !data.name.trim()) {
      const error = new Error('Category name is required.');
      error.status = 400;
      throw error;
    }
    data.name = data.name.trim();
  }
  for (const field of ['parentLegacyId', 'priority', 'noProducts']) {
    if (!Object.hasOwn(data, field)) continue;
    const value = Number(data[field]);
    if (!Number.isInteger(value) || value < 0) {
      const error = new Error(`${field} must be a non-negative integer.`);
      error.status = 400;
      throw error;
    }
    data[field] = value;
  }
  if (Object.hasOwn(data, 'hide') && typeof data.hide !== 'boolean') {
    const error = new Error('hide must be true or false.');
    error.status = 400;
    throw error;
  }
  return data;
}

function slugify(value) {
  return String(value || '').toLowerCase().replace(/&amp;|&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'page';
}

function emptyAdminPermissions() {
  return Object.fromEntries(ADMIN_MODULES.map((moduleName) => [
    moduleName,
    Object.fromEntries(ADMIN_ACTIONS.map((action) => [action, false]))
  ]));
}

function adminPermissionsToObject(permissions) {
  if (!permissions) {
    return Object.fromEntries(ADMIN_MODULES.map((moduleName) => [
      moduleName,
      Object.fromEntries(ADMIN_ACTIONS.map((action) => [action, true]))
    ]));
  }
  return Object.fromEntries(ADMIN_MODULES.map((moduleName) => {
    const modulePermissions = permissions instanceof Map
      ? permissions.get(moduleName)
      : permissions[moduleName];
    return [moduleName, Object.fromEntries(
      ADMIN_ACTIONS.map((action) => [action, modulePermissions?.[action] === true])
    )];
  }));
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!isSupportedImageUpload(file.originalname, file.mimetype)) {
      const error = new Error('Only JPEG, PNG, GIF, or WebP images are allowed.');
      error.status = 400;
      return callback(error);
    }
    callback(null, true);
  }
});

function createUploadFilename(originalName) {
  const originalExtension = path.extname(originalName);
  const extension = originalExtension.toLowerCase();
  const base = path.basename(originalName, originalExtension)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80) || 'image';
  return `${Date.now()}-${randomBytes(8).toString('hex')}-${base}${extension}`;
}

router.get('/stats', async (req, res, next) => {
  try {
    const [
      products, categories, orders, bookings, messages, pendingReviews, lowStock, subscribers, revenue,
      pendingOrdersList, pendingReviewsList, lowStockList, topProducts
    ] = await Promise.all([
      Product.countDocuments(),
      Category.countDocuments(),
      Order.countDocuments(),
      ServiceBooking.countDocuments(),
      ContactMessage.countDocuments({ status: 'New' }),
      Review.countDocuments({ approved: false }),
      Product.countDocuments({
        disabled: false,
        useStockLevel: true,
        $expr: {
          $lte: [
            '$stockLevel',
            { $cond: [{ $gt: ['$stockWarn', 0] }, '$stockWarn', 5] }
          ]
        }
      }),
      NewsletterSubscriber.countDocuments(),
      Order.aggregate([{ $match: { status: { $ne: 'Cancelled' } } }, { $group: { _id: null, total: { $sum: '$total' } } }]),
      Order.find({ status: { $in: ['Pending', 'Processing'] } })
        .select('orderNumber customer.firstName customer.lastName total status createdAt')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      Review.find({ approved: false })
        .populate('productId', 'name legacyProductId')
        .select('name title rating productId createdAt')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean(),
      Product.find({
        disabled: false,
        useStockLevel: true,
        $expr: {
          $lte: [
            '$stockLevel',
            { $cond: [{ $gt: ['$stockWarn', 0] }, '$stockWarn', 5] }
          ]
        }
      })
        .select('name productCode stockLevel legacyProductId')
        .sort({ stockLevel: 1 })
        .limit(15)
        .lean(),
      Product.find({ disabled: false, name: { $not: /^product$/i } })
        .select('name productCode price salePrice popularity legacyProductId')
        .sort({ popularity: -1 })
        .limit(10)
        .lean()
    ]);
    res.json({
      success: true,
      stats: {
        products, categories, orders, bookings, messages, pendingReviews, lowStock,
        subscribers, revenue: revenue[0]?.total || 0
      },
      dashboard: {
        pendingOrdersList,
        pendingReviewsList,
        lowStockList,
        topProducts
      }
    });
  } catch (err) {
    next(err);
  }
});

router.post('/upload', upload.single('image'), async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ success: false, message: 'No image uploaded' });
  }
  try {
    const header = req.file.buffer.subarray(0, 12);
    if (!hasValidImageSignature(header, req.file.mimetype)) {
      return res.status(400).json({ success: false, message: 'The uploaded file is not a valid supported image.' });
    }

    const filename = createUploadFilename(req.file.originalname);
    let url;
    if (isCloudinaryConfigured()) {
      const extension = path.extname(filename);
      const publicId = `station-admin/${path.basename(filename, extension)}`;
      const result = await uploadCloudinaryBuffer(req.file.buffer, {
        public_id: publicId
      });
      url = result.secure_url;
    } else {
      if (process.env.VERCEL === '1') {
        return res.status(503).json({
          success: false,
          message: 'Durable image storage is not configured on this deployment.'
        });
      }
      const uploadDirectory = path.resolve(process.cwd(), 'public/images/uploads');
      await mkdir(uploadDirectory, { recursive: true });
      await writeFile(path.join(uploadDirectory, filename), req.file.buffer, { flag: 'wx' });
      url = `/images/uploads/${filename}`;
    }

    res.json({ success: true, url });
  } catch (error) {
    next(error);
  }
});

// Products CRUD
router.get('/products', async (req, res, next) => {
  try {
    const { q = '', page = 1, limit = 30 } = req.query;
    const query = q.trim()
      ? { name: new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') }
      : {};
    const skip = (Math.max(1, Number(page)) - 1) * Number(limit);
    const [products, total] = await Promise.all([
      Product.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(Number(limit)).lean(),
      Product.countDocuments(query)
    ]);
    res.json({ success: true, products, total });
  } catch (err) {
    next(err);
  }
});

// AI listing suggestions from a product photo (see services/aiProductSuggest.js).
// When the browser cannot read the photo itself, it sends the product's image path and the server loads it:
// only the shop's own uploads folder or its Cloudinary account, never any other address.
async function loadProductImage(imageUrl) {
  const typeOf = (name) => ({ png: 'image/png', webp: 'image/webp', gif: 'image/gif' })[String(name).split('.').pop().toLowerCase()] || 'image/jpeg';
  const fail = () => { const err = new Error('Could not load this product photo. Please upload it again.'); err.status = 400; return err; };
  let rel = imageUrl;
  try { const u = new URL(imageUrl); if (u.hostname === 'res.cloudinary.com') rel = null; else rel = u.pathname; } catch { /* already a path */ }
  if (rel) {
    rel = decodeURIComponent(rel.split('?')[0]);
    if (!/^\/(images|uploads)\//.test(rel) || rel.includes('..')) throw fail();
    const file = path.resolve(process.cwd(), 'public', '.' + rel);
    if (!file.startsWith(path.resolve(process.cwd(), 'public'))) throw fail();
    const buf = await readFile(file).catch(() => null);
    if (buf) return { data: buf.toString('base64'), mediaType: typeOf(file) };
    if (!rel.startsWith('/images/uploads/') || !isCloudinaryConfigured()) throw fail();
    imageUrl = getCloudinaryUrlForLegacyPath(rel);
  }
  if (new URL(imageUrl).hostname !== 'res.cloudinary.com') throw fail();
  const r = await fetch(imageUrl, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw fail();
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 4 * 1024 * 1024) { const err = new Error('This photo is larger than 4 MB. Please upload a smaller copy.'); err.status = 400; throw err; }
  return { data: buf.toString('base64'), mediaType: (r.headers.get('content-type') || '').split(';')[0] || typeOf(imageUrl) };
}

router.get('/products/ai-status', (req, res) => {
  res.json({ success: true, enabled: Boolean(aiProvider()) });
});

router.post('/products/ai-suggest', async (req, res, next) => {
  try {
    let { image, mediaType } = req.body || {};
    if (!image && req.body?.imageUrl) ({ data: image, mediaType } = await loadProductImage(String(req.body.imageUrl)));
    const cats = await Category.find({ hide: false }).select('name').lean();
    const categoryNames = [...new Set(cats.map((c) => String(c.name || '').trim()).filter(Boolean))];
    const suggestion = await suggestProductFromImage({ data: String(image || ''), mediaType: String(mediaType || ''), categoryNames });
    res.json({ success: true, suggestion });
  } catch (err) {
    if (err.status && err.status < 600) return res.status(err.status).json({ success: false, message: err.message });
    next(err);
  }
});

router.post('/products', async (req, res, next) => {
  try {
    const data = validateProductInput(req.body);
    const slug = slugify(data.name) + '-' + Date.now();
    const product = await Product.create({ ...data, slug });
    res.status(201).json({ success: true, product });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const data = validateProductInput(req.body, true);
    const product = await Product.findByIdAndUpdate(req.params.id, { $set: data }, { new: true, runValidators: true });
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true, product });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Categories
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await Category.find({}).sort({ priority: 1, name: 1 }).lean();
    res.json({ success: true, categories });
  } catch (err) {
    next(err);
  }
});

router.post('/categories', async (req, res, next) => {
  try {
    const data = validateCategoryInput(req.body);
    if (data.parentLegacyId > 0 && !await Category.exists({ legacyCatId: data.parentLegacyId })) {
      return res.status(400).json({ success: false, message: 'Parent category does not exist.' });
    }
    const lastCategory = await Category.findOne({ legacyCatId: { $type: 'number' } })
      .sort({ legacyCatId: -1 })
      .select('legacyCatId')
      .lean();
    const slug = slugify(data.name) + '-' + Date.now();
    const category = await Category.create({
      ...data,
      legacyCatId: (lastCategory?.legacyCatId || 0) + 1,
      slug
    });
    res.status(201).json({ success: true, category });
  } catch (err) {
    next(err);
  }
});

router.put('/categories/:id', async (req, res, next) => {
  try {
    const data = validateCategoryInput(req.body, true);
    const currentCategory = await Category.findById(req.params.id).select('legacyCatId');
    if (!currentCategory) return res.status(404).json({ success: false, message: 'Category not found' });
    if (Object.hasOwn(data, 'parentLegacyId')) {
      if (data.parentLegacyId > 0 && !await Category.exists({ legacyCatId: data.parentLegacyId })) {
        return res.status(400).json({ success: false, message: 'Parent category does not exist.' });
      }
      let parentId = data.parentLegacyId;
      const visited = new Set();
      while (parentId > 0 && !visited.has(parentId)) {
        if (parentId === currentCategory.legacyCatId) {
          return res.status(400).json({ success: false, message: 'A category cannot be its own descendant.' });
        }
        visited.add(parentId);
        const parent = await Category.findOne({ legacyCatId: parentId }).select('parentLegacyId').lean();
        parentId = parent?.parentLegacyId || 0;
      }
    }
    const category = await Category.findByIdAndUpdate(req.params.id, { $set: data }, { new: true, runValidators: true });
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    res.json({ success: true, category });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) return res.status(404).json({ success: false, message: 'Category not found' });
    const [hasChildren, hasProducts] = await Promise.all([
      Category.exists({ parentLegacyId: category.legacyCatId }),
      Product.exists({
        $or: [
          { primaryLegacyCatId: category.legacyCatId },
          { legacyCatIds: category.legacyCatId },
          { categoryIds: category._id }
        ]
      })
    ]);
    if (hasChildren || hasProducts) {
      return res.status(409).json({ success: false, message: 'Move or remove this category’s products and child categories before deleting it.' });
    }
    await category.deleteOne();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Orders
router.get('/orders', async (req, res, next) => {
  try {
    const orders = await Order.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, orders });
  } catch (err) {
    next(err);
  }
});

router.patch('/orders/:id/status', async (req, res, next) => {
  try {
    if (!orderStatuses.includes(req.body.status)) {
      return res.status(400).json({ success: false, message: 'Invalid order status.' });
    }
    const order = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

// Mark an order paid only after a real, verified payment (cash/card in store, bank transfer received).
router.patch('/orders/:id/payment', async (req, res, next) => {
  try {
    const { paymentStatus } = req.body;
    const note = typeof req.body.paymentNote === 'string' ? req.body.paymentNote.trim().slice(0, 300) : '';
    if (!['Paid', 'Unpaid'].includes(paymentStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid payment status.' });
    }
    if (paymentStatus === 'Paid' && note.length < 3) {
      return res.status(400).json({ success: false, message: 'Describe the payment received (e.g. "Card in store 12/12, receipt 431").' });
    }
    const update = paymentStatus === 'Paid'
      ? { paymentStatus, paymentNote: note, paidAt: new Date(), paidBy: req.user.email || req.user.username || String(req.user._id) }
      : { paymentStatus, paymentNote: note, paidAt: null, paidBy: '' };
    const order = await Order.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    res.json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

// Service Bookings
router.get('/bookings', async (req, res, next) => {
  try {
    const bookings = await ServiceBooking.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, bookings });
  } catch (err) {
    next(err);
  }
});

router.patch('/bookings/:id/status', async (req, res, next) => {
  try {
    if (!bookingStatuses.includes(req.body.status)) {
      return res.status(400).json({ success: false, message: 'Invalid booking status.' });
    }
    const current = await ServiceBooking.findById(req.params.id).lean();
    if (!current) return res.status(404).json({ success: false, message: 'Booking not found.' });
    // A cancelled booking frees its time slot; un-cancelling takes the slot back if it is still free.
    const update = { $set: { status: req.body.status } };
    if (req.body.status === 'Cancelled') update.$unset = { slotKey: 1 };
    else if (current.bookingDate && current.bookingTime && !current.slotKey) update.$set.slotKey = `${current.bookingDate} ${current.bookingTime}`;
    try {
      const booking = await ServiceBooking.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
      res.json({ success: true, booking });
    } catch (err) {
      if (err?.code === 11000) return res.status(409).json({ success: false, message: 'Another booking now has this time slot, so this booking cannot be restored. Contact the customer to rebook.' });
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

// CMS Pages
router.get('/docs', async (req, res, next) => {
  try {
    const docs = await DocumentPage.find({}).sort({ order: 1 }).lean();
    res.json({ success: true, docs });
  } catch (err) {
    next(err);
  }
});

router.post('/docs', async (req, res, next) => {
  try {
    const data = pickFields(req.body, documentFields);
    if (typeof data.title !== 'string' || !data.title.trim()) {
      return res.status(400).json({ success: false, message: 'Page title is required.' });
    }
    const slug = slugify(data.title) + '-' + Date.now();
    const doc = await DocumentPage.create({ ...data, title: data.title.trim(), slug });
    res.status(201).json({ success: true, doc });
  } catch (err) {
    next(err);
  }
});

router.put('/docs/:id', async (req, res, next) => {
  try {
    const data = pickFields(req.body, documentFields);
    if (Object.hasOwn(data, 'title')) {
      if (typeof data.title !== 'string' || !data.title.trim()) {
        return res.status(400).json({ success: false, message: 'Page title cannot be empty.' });
      }
      data.title = data.title.trim();
    }
    const doc = await DocumentPage.findByIdAndUpdate(req.params.id, { $set: data }, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ success: false, message: 'Page not found.' });
    res.json({ success: true, doc });
  } catch (err) {
    next(err);
  }
});

router.delete('/docs/:id', async (req, res, next) => {
  try {
    const doc = await DocumentPage.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: 'Page not found.' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Banners
router.get('/banners', async (req, res, next) => {
  try {
    const banners = await Banner.find({}).sort({ priority: 1 }).lean();
    res.json({ success: true, banners });
  } catch (err) {
    next(err);
  }
});

router.post('/banners', async (req, res, next) => {
  try {
    const { title, image, link = '', active = true, priority = 0 } = req.body;
    if (typeof title !== 'string' || !title.trim() || typeof image !== 'string' || !image.trim()) {
      return res.status(400).json({ success: false, message: 'Banner title and image are required.' });
    }
    if (typeof active !== 'boolean' || !Number.isInteger(Number(priority))) {
      return res.status(400).json({ success: false, message: 'Banner status or priority is invalid.' });
    }
    const banner = await Banner.create({ title: title.trim(), image: image.trim(), link, active, priority: Number(priority) });
    res.status(201).json({ success: true, banner });
  } catch (err) {
    next(err);
  }
});

router.put('/banners/:id', async (req, res, next) => {
  try {
    const fields = pickFields(req.body, ['title', 'image', 'link', 'active', 'priority']);
    if (Object.hasOwn(fields, 'title') && (typeof fields.title !== 'string' || !fields.title.trim())) {
      return res.status(400).json({ success: false, message: 'Banner title cannot be empty.' });
    }
    if (Object.hasOwn(fields, 'image') && (typeof fields.image !== 'string' || !fields.image.trim())) {
      return res.status(400).json({ success: false, message: 'Banner image cannot be empty.' });
    }
    if (Object.hasOwn(fields, 'active') && typeof fields.active !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Banner status must be true or false.' });
    }
    if (Object.hasOwn(fields, 'priority')) {
      const priority = Number(fields.priority);
      if (!Number.isInteger(priority)) return res.status(400).json({ success: false, message: 'Banner priority must be an integer.' });
      fields.priority = priority;
    }
    const banner = await Banner.findByIdAndUpdate(req.params.id, { $set: fields }, { new: true, runValidators: true });
    if (!banner) return res.status(404).json({ success: false, message: 'Banner not found.' });
    res.json({ success: true, banner });
  } catch (err) {
    next(err);
  }
});

router.delete('/banners/:id', async (req, res, next) => {
  try {
    const banner = await Banner.findByIdAndDelete(req.params.id);
    if (!banner) return res.status(404).json({ success: false, message: 'Banner not found.' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Reviews Moderation
router.get('/reviews', async (req, res, next) => {
  try {
    const reviews = await Review.find({}).populate('productId', 'name legacyProductId').sort({ createdAt: -1 }).lean();
    res.json({ success: true, reviews });
  } catch (err) {
    next(err);
  }
});

router.patch('/reviews/:id', async (req, res, next) => {
  try {
    if (typeof req.body.approved !== 'boolean') {
      return res.status(400).json({ success: false, message: 'approved must be true or false.' });
    }
    const review = await Review.findByIdAndUpdate(req.params.id, { approved: req.body.approved }, { new: true, runValidators: true });
    if (!review) return res.status(404).json({ success: false, message: 'Review not found.' });
    res.json({ success: true, review });
  } catch (err) {
    next(err);
  }
});

router.delete('/reviews/:id', async (req, res, next) => {
  try {
    await Review.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Customers
router.get('/customers', async (req, res, next) => {
  try {
    const customers = await User.find({ role: 'customer' })
      .select('firstName lastName email phone createdAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, customers });
  } catch (err) {
    next(err);
  }
});

router.patch('/customers/:id', async (req, res, next) => {
  try {
    const data = pickFields(req.body, ['firstName', 'lastName', 'phone', 'address']);
    if (Object.hasOwn(data, 'firstName') && (typeof data.firstName !== 'string' || !data.firstName.trim())) {
      return res.status(400).json({ success: false, message: 'First name is required.' });
    }
    if (Object.hasOwn(data, 'address') && (!data.address || typeof data.address !== 'object' || Array.isArray(data.address))) {
      return res.status(400).json({ success: false, message: 'Address must be an object.' });
    }
    const customer = await User.findOneAndUpdate(
      { _id: req.params.id, role: 'customer' },
      { $set: data },
      { new: true, runValidators: true }
    ).select('firstName lastName email phone address createdAt');
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found.' });
    res.json({ success: true, customer });
  } catch (err) {
    next(err);
  }
});

router.delete('/customers/:id', async (req, res, next) => {
  try {
    const customer = await User.findOneAndDelete({ _id: req.params.id, role: 'customer' });
    if (!customer) return res.status(404).json({ success: false, message: 'Customer not found.' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/inquiries', async (req, res, next) => {
  try {
    const inquiries = await ContactMessage.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, inquiries });
  } catch (err) {
    next(err);
  }
});

router.patch('/inquiries/:id/status', async (req, res, next) => {
  try {
    if (!['New', 'Replied'].includes(req.body.status)) {
      return res.status(400).json({ success: false, message: 'Invalid inquiry status.' });
    }
    const inquiry = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { status: req.body.status },
      { new: true, runValidators: true }
    );
    if (!inquiry) return res.status(404).json({ success: false, message: 'Inquiry not found.' });
    res.json({ success: true, inquiry });
  } catch (err) {
    next(err);
  }
});

router.delete('/inquiries/:id', async (req, res, next) => {
  try {
    const inquiry = await ContactMessage.findByIdAndDelete(req.params.id);
    if (!inquiry) return res.status(404).json({ success: false, message: 'Inquiry not found.' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/newsletter-subscribers', async (req, res, next) => {
  try {
    const subscribers = await NewsletterSubscriber.find({}).sort({ createdAt: -1 }).lean();
    res.json({ success: true, subscribers });
  } catch (err) {
    next(err);
  }
});

router.delete('/newsletter-subscribers/:id', async (req, res, next) => {
  try {
    const subscriber = await NewsletterSubscriber.findByIdAndDelete(req.params.id);
    if (!subscriber) return res.status(404).json({ success: false, message: 'Subscriber not found.' });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/users', async (req, res, next) => {
  try {
    const users = await User.find({ role: 'admin' })
      .select('firstName lastName email phone username notes role isSuperAdmin permissions createdAt')
      .sort({ createdAt: 1 })
      .lean();
    const safeUsers = users.map((user) => ({
      ...user,
      permissions: adminPermissionsToObject(user.permissions)
    }));
    res.json({ success: true, users: safeUsers });
  } catch (err) {
    next(err);
  }
});

router.post('/users', async (req, res, next) => {
  try {
    const {
      firstName,
      lastName = '',
      email,
      username,
      notes = '',
      password,
      isSuperAdmin = false
    } = req.body;
    const permissions = normalizeAdminPermissions(req.body.permissions);
    if (
      typeof firstName !== 'string' || !firstName.trim() ||
      typeof lastName !== 'string' ||
      typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof username !== 'string' || !/^[a-zA-Z0-9._-]{3,32}$/.test(username)
    ) {
      return res.status(400).json({ success: false, message: 'A name, valid email, and username (3-32 letters, numbers, dots, underscores or hyphens) are required.' });
    }
    if (permissions === null || typeof notes !== 'string') {
      return res.status(400).json({ success: false, message: 'Provide valid module permissions and notes.' });
    }
    if (typeof isSuperAdmin !== 'boolean') {
      return res.status(400).json({ success: false, message: 'Super-administrator status must be true or false.' });
    }
    if (isSuperAdmin && req.user.isSuperAdmin !== true) {
      return res.status(403).json({ success: false, message: 'Only a super administrator can create another super administrator.' });
    }
    if (!permissionsAreWithinGrantor(permissions, req.user)) {
      return res.status(403).json({ success: false, message: 'You cannot grant permissions you do not have.' });
    }
    if (!isValidPassword(password)) {
      return res.status(400).json({ success: false, message: 'Password must be at least 12 characters and no more than 72 bytes.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username.trim().toLowerCase();
    if (await User.exists({ $or: [{ email: normalizedEmail }, { username: normalizedUsername }] })) {
      return res.status(409).json({ success: false, message: 'An account with this email or username already exists.' });
    }
    const user = await User.create({
      firstName: firstName.trim(),
      lastName: String(lastName).trim(),
      email: normalizedEmail,
      username: normalizedUsername,
      notes: notes.trim(),
      password,
      permissions,
      isSuperAdmin,
      role: 'admin'
    });
    res.status(201).json({
      success: true,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        username: user.username,
        role: user.role,
        permissions: adminPermissionsToObject(user.permissions)
      }
    });
  } catch (err) {
    next(err);
  }
});

router.put('/users/:id', async (req, res, next) => {
  try {
    if (String(req.user._id) === req.params.id) {
      return res.status(400).json({ success: false, message: 'You cannot edit your own administrator permissions.' });
    }
    const user = await User.findOne({ _id: req.params.id, role: 'admin' });
    if (!user) return res.status(404).json({ success: false, message: 'Admin user not found.' });
    if (user.isSuperAdmin && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Only a super administrator can modify another super administrator.' });
    }

    const updates = {};
    for (const field of ['firstName', 'lastName', 'email', 'username', 'notes']) {
      if (req.body[field] === undefined) continue;
      if (typeof req.body[field] !== 'string') {
        return res.status(400).json({ success: false, message: `${field} must be text.` });
      }
      updates[field] = req.body[field].trim();
    }
    if (updates.firstName !== undefined && !updates.firstName) {
      return res.status(400).json({ success: false, message: 'First name is required.' });
    }
    if (updates.username !== undefined && !/^[a-zA-Z0-9._-]{3,32}$/.test(updates.username)) {
      return res.status(400).json({ success: false, message: 'Username must be 3-32 letters, numbers, dots, underscores or hyphens.' });
    }
    if (updates.email !== undefined) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.email)) {
        return res.status(400).json({ success: false, message: 'Enter a valid administrator email address.' });
      }
      updates.email = updates.email.toLowerCase();
      if (await User.exists({ _id: { $ne: user._id }, email: updates.email })) {
        return res.status(409).json({ success: false, message: 'That email address is already in use.' });
      }
    }
    if (updates.username) updates.username = updates.username.toLowerCase();
    if (updates.username && await User.exists({ _id: { $ne: user._id }, username: updates.username })) {
      return res.status(409).json({ success: false, message: 'That username is already in use.' });
    }
    if (req.body.permissions !== undefined) {
      const permissions = normalizeAdminPermissions(req.body.permissions);
      if (permissions === null) {
        return res.status(400).json({ success: false, message: 'Provide valid module permissions.' });
      }
      if (!permissionsAreWithinGrantor(
        permissions,
        req.user,
        adminPermissionsToObject(user.permissions)
      )) {
        return res.status(403).json({ success: false, message: 'You cannot grant permissions you do not have.' });
      }
      updates.permissions = permissions;
    }
    if (req.body.isSuperAdmin !== undefined) {
      if (req.user.isSuperAdmin !== true || typeof req.body.isSuperAdmin !== 'boolean') {
        return res.status(403).json({ success: false, message: 'Only a super administrator can change super-administrator status.' });
      }
      if (
        user.isSuperAdmin && !req.body.isSuperAdmin &&
        await User.countDocuments({ role: 'admin', isSuperAdmin: true }) <= 1
      ) {
        return res.status(409).json({ success: false, message: 'The last super administrator cannot be demoted.' });
      }
      updates.isSuperAdmin = req.body.isSuperAdmin;
    }
    Object.assign(user, updates);
    await user.save();
    res.json({
      success: true,
      user: {
        id: user._id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        username: user.username,
        role: user.role,
        isSuperAdmin: user.isSuperAdmin,
        permissions: adminPermissionsToObject(user.permissions)
      }
    });
  } catch (err) {
    next(err);
  }
});

router.delete('/users/:id', async (req, res, next) => {
  try {
    if (String(req.user._id) === req.params.id) {
      return res.status(400).json({ success: false, message: 'You cannot remove your own admin account.' });
    }
    const user = await User.findOne({ _id: req.params.id, role: 'admin' });
    if (!user) return res.status(404).json({ success: false, message: 'Admin user not found.' });
    if (user.isSuperAdmin && !req.user.isSuperAdmin) {
      return res.status(403).json({ success: false, message: 'Only a super administrator can remove another super administrator.' });
    }
    if (await User.countDocuments({ role: 'admin' }) <= 1) {
      return res.status(409).json({ success: false, message: 'The last admin account cannot be removed.' });
    }
    if (user.isSuperAdmin && await User.countDocuments({ role: 'admin', isSuperAdmin: true }) <= 1) {
      return res.status(409).json({ success: false, message: 'The last super administrator cannot be removed.' });
    }
    await user.deleteOne();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Store Settings (General Configuration)
const settingsFields = [
  'storeName', 'siteTitle', 'email', 'phone', 'whatsapp', 'address',
  'openingHoursMonSat', 'openingHoursSunHol', 'currencySymbol', 'lowStockWarnLevel', 'metaDescription',
  'bookingBlockedDates'
];

router.get('/settings', async (req, res, next) => {
  try {
    let settings = await StoreSettings.findOne({ key: 'default' }).lean();
    if (!settings) {
      settings = (await StoreSettings.create({ key: 'default' })).toObject();
    }
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', async (req, res, next) => {
  try {
    const data = pickFields(req.body, settingsFields);
    if (Object.hasOwn(data, 'lowStockWarnLevel')) {
      const level = Number(data.lowStockWarnLevel);
      if (!Number.isInteger(level) || level < 0) {
        return res.status(400).json({ success: false, message: 'Low stock warning level must be 0 or greater.' });
      }
      data.lowStockWarnLevel = level;
    }
    if (Object.hasOwn(data, 'bookingBlockedDates')) {
      if (!isValidBlockedDates(data.bookingBlockedDates)) {
        return res.status(400).json({ success: false, message: 'Closed dates must be a list of dates (YYYY-MM-DD).' });
      }
      data.bookingBlockedDates = [...new Set(data.bookingBlockedDates)].sort();
    }
    const settings = await StoreSettings.findOneAndUpdate(
      { key: 'default' },
      { $set: data },
      { new: true, upsert: true, runValidators: true }
    );
    res.json({ success: true, settings });
  } catch (err) {
    next(err);
  }
});

// Notification email log: status of every order/enquiry email, with manual retry.
router.get('/email-outbox', async (req, res, next) => {
  try {
    const filter = {};
    if (typeof req.query.status === 'string' && ['pending', 'sending', 'sent', 'failed', 'dead'].includes(req.query.status)) filter.status = req.query.status;
    const emails = await EmailOutbox.find(filter).select('-text -html').sort({ createdAt: -1 }).limit(200).lean();
    const s = await StoreSettings.findOne({ key: 'default' }).select('emailSendToAll').lean();
    res.json({ success: true, config: { ...emailStatus(), sendToAll: s?.emailSendToAll === true }, emails });
  } catch (err) {
    next(err);
  }
});

// Test website only: send order/booking emails to their real recipients, like the live website.
router.put('/email-settings', async (req, res, next) => {
  try {
    if (emailStatus().appEnv === 'production') return res.status(409).json({ success: false, message: 'This switch is only used on the test website.' });
    const sendToAll = req.body?.sendToAll === true;
    await StoreSettings.updateOne({ key: 'default' }, { $set: { emailSendToAll: sendToAll } }, { upsert: true });
    console.log(`[email] test website: send to real addresses: ${sendToAll}`);
    res.json({ success: true, sendToAll });
  } catch (err) {
    next(err);
  }
});

router.post('/email-outbox/:id/retry', async (req, res, next) => {
  try {
    if (!/^[0-9a-fA-F]{24}$/.test(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    const email = await EmailOutbox.findOneAndUpdate(
      { _id: req.params.id, status: { $in: ['failed', 'dead'] } },
      { $set: { status: 'pending', nextAttemptAt: new Date(), attempts: 0, lastError: '' } },
      { new: true }
    ).select('-text -html');
    if (!email) return res.status(409).json({ success: false, message: 'Only failed emails can be retried.' });
    kickOutbox();
    res.json({ success: true, email });
  } catch (err) {
    next(err);
  }
});

// WhatsApp message log: what was sent (or, before WhatsApp is connected, what would have been sent).
router.get('/whatsapp-outbox', async (req, res, next) => {
  try {
    const filter = {};
    if (typeof req.query.status === 'string' && ['preview', 'pending', 'sending', 'sent', 'failed', 'dead'].includes(req.query.status)) filter.status = req.query.status;
    const messages = await WhatsAppOutbox.find(filter).sort({ createdAt: -1 }).limit(200).lean();
    const { appEnv, mode, provider, connected, shopNumber, redirectTo } = resolveWhatsApp();
    res.json({
      success: true,
      config: { appEnv, mode, provider, connected, shopNumber: maskNumber(shopNumber), redirectTo: maskNumber(redirectTo) },
      templates: Object.entries(WHATSAPP_TEMPLATES).map(([kind, t]) => ({ kind, name: t.name, language: 'en_GB', body: t.body })),
      messages: messages.map((m) => ({ ...m, to: maskNumber(m.to) }))
    });
  } catch (err) {
    next(err);
  }
});

router.post('/whatsapp-outbox/:id/retry', async (req, res, next) => {
  try {
    if (!/^[0-9a-fA-F]{24}$/.test(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid id.' });
    if (resolveWhatsApp().mode === 'preview') return res.status(409).json({ success: false, message: 'WhatsApp is not connected yet, so nothing can be sent.' });
    const message = await WhatsAppOutbox.findOneAndUpdate(
      { _id: req.params.id, status: { $in: ['failed', 'dead'] } },
      { $set: { status: 'pending', nextAttemptAt: new Date(), attempts: 0, lastError: '' } },
      { new: true }
    ).lean();
    if (!message) return res.status(409).json({ success: false, message: 'Only failed messages can be retried.' });
    kickWhatsApp();
    res.json({ success: true, message: { ...message, to: maskNumber(message.to) } });
  } catch (err) {
    next(err);
  }
});

// WhatsApp linked by QR code (Baileys): status and QR image, connect, unlink. Needs the settings permission.
router.get('/whatsapp-link', async (req, res, next) => {
  try {
    const s = await StoreSettings.findOne({ key: 'default' }).select('whatsappTestNumbers whatsappSendToAll').lean();
    res.json({ success: true, link: await linkStatus(), testNumbers: s?.whatsappTestNumbers || [], sendToAll: s?.whatsappSendToAll === true });
  } catch (err) {
    next(err);
  }
});

router.post('/whatsapp-link/connect', async (req, res) => {
  try {
    await beginLink();
    // Give WhatsApp a moment to hand out the first QR code.
    await new Promise((r) => setTimeout(r, 2500));
    res.json({ success: true, link: await linkStatus() });
  } catch (err) {
    res.status(503).json({ success: false, message: err.message });
  }
});

// Staging only: numbers that get their real WhatsApp messages during tests.
router.put('/whatsapp-link/test-numbers', async (req, res, next) => {
  try {
    if (resolveWhatsApp().appEnv === 'production') return res.status(409).json({ success: false, message: 'Test numbers are only used on the test website.' });
    const numbers = cleanTestNumbers(req.body?.numbers);
    const sendToAll = req.body?.sendToAll === true;
    await StoreSettings.updateOne({ key: 'default' }, { $set: { whatsappTestNumbers: numbers, whatsappSendToAll: sendToAll } }, { upsert: true });
    console.log(`[whatsapp] test settings saved: ${numbers.length} test number(s), send to real numbers: ${sendToAll}`);
    res.json({ success: true, testNumbers: numbers, sendToAll });
  } catch (err) {
    next(err);
  }
});

router.post('/whatsapp-link/unlink', async (req, res, next) => {
  try {
    res.json({ success: true, link: await unlink() });
  } catch (err) {
    next(err);
  }
});

export default router;
