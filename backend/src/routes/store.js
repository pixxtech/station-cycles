import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { queueContactEmail, queueBookingEmail } from '../services/notifications.js';
import { queueBookingWhatsApp } from '../services/whatsapp.js';
import { isValidEmail } from '../utils/emailAddress.js';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import DocumentPage from '../models/DocumentPage.js';
import Banner from '../models/Banner.js';
import Review from '../models/Review.js';
import ServiceBooking from '../models/ServiceBooking.js';
import StoreSettings from '../models/StoreSettings.js';
import { availability, isRealDate, londonNow, addDays, slotProblem, SERVICE_PACKAGES, BOOK_AHEAD_DAYS } from '../utils/bookingRules.js';
import { ContactMessage, NewsletterSubscriber } from '../models/Inquiry.js';
import { isPlaceholderProductName, LEGACY_CATEGORY_ALIASES, parsePagination } from '../utils/catalogRules.js';
import {
  categorySeoMeta,
  categorySeoPath,
  docSeoMeta,
  docSeoPath,
  homeSeoMeta,
  productSeoMeta,
  productSeoPath,
  toLegacyCategories
} from '../utils/legacySeo.js';

const router = express.Router();

// Contact and booking forms send an email to the shop, so limit how often one connection can use them.
const enquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many messages from this connection. Please call the shop or try again later.' }
});

async function notifyShop(queue, doc) {
  try {
    await queue(doc);
  } catch (err) {
    console.error('[email] could not queue enquiry email:', err.message);
  }
}
const SPECIAL_OFFERS_CATEGORY_ID = 44;
const HOMEPAGE_SPECIAL_OFFERS_LIMIT = 8;

// Every category (hidden ones included), as the old site's URL/title builder saw them.
let legacyCategoryCache = { at: 0, list: null };
// Short plain-text descriptions for product lists, kept in memory: each product's full description is read
// from the database only once (and again after it changes: entries are keyed by updatedAt).
const listTextCache = new Map();
// Fill it in the background shortly after the server starts, so visitors never wait for the first read.
setTimeout(async () => {
  try {
    for await (const d of Product.find({ disabled: false }).select('description updatedAt').lean().cursor()) {
      listTextCache.set(String(d._id), { at: d.updatedAt ? new Date(d.updatedAt).getTime() : 0, text: shortText(d.description, 300) });
    }
  } catch { /* not important: lists then fill the memory as they are opened */ }
}, 15_000).unref();
async function addListDescriptions(products) {
  const stamp = (p) => (p.updatedAt ? new Date(p.updatedAt).getTime() : 0);
  const missing = products.filter((p) => listTextCache.get(String(p._id))?.at !== stamp(p)).map((p) => p._id);
  if (missing.length) {
    const docs = await Product.find({ _id: { $in: missing } }).select('description updatedAt').lean();
    for (const d of docs) listTextCache.set(String(d._id), { at: stamp(d), text: shortText(d.description, 300) });
  }
  for (const p of products) p.description = listTextCache.get(String(p._id))?.text || '';
}

let visibleCategoryCache = { at: 0, list: null };
async function getVisibleCategories() {
  if (!visibleCategoryCache.list || Date.now() - visibleCategoryCache.at > 60_000) {
    visibleCategoryCache = { at: Date.now(), list: await Category.find({ hide: false }).lean() };
  }
  return visibleCategoryCache.list;
}

async function getLegacyCategories() {
  if (!legacyCategoryCache.list || Date.now() - legacyCategoryCache.at > 60_000) {
    const all = await Category.find({}).select('legacyCatId name parentLegacyId').lean();
    legacyCategoryCache = { at: Date.now(), list: toLegacyCategories(all) };
  }
  return legacyCategoryCache.list;
}

// seoPath = the URL the old PHP site used, so links and canonicals keep Google's indexed URLs.
const withCatPath = (c) => c && {
  ...c,
  seoPath: categorySeoPath(c),
  ...(Array.isArray(c.children) ? { children: c.children.map(withCatPath) } : {})
};
const withProdPath = (p) => p && { ...p, seoPath: productSeoPath(p) };
const withDocPath = (d) => d && { ...d, seoPath: docSeoPath(d) };

// GET /api/store/home - Homepage data matching live stationbicycles.co.uk.
// Only the fields the homepage, sidebar and sitemap use (full descriptions made the reply 300 KB).
const HOME_CATEGORY_FIELDS = '_id legacyCatId name slug image parentLegacyId priority';
const HOME_PRODUCT_FIELDS = '_id legacyProductId name slug image price salePrice';
const shortText = (html, max = 200) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// The database is far from the web server, so the homepage reply is kept in memory.
// Visitors always get the kept copy at once; when it is over a minute old it is rebuilt
// in the background for the next visitor. Any admin change rebuilds it straight away
// (see clearStoreCache in routes/admin.js).
const HOME_CACHE_MS = 60_000;
let homeCache = { at: 0, body: null };
let homeBuild = null;
function refreshHome() {
  if (!homeBuild) {
    homeBuild = buildHomeBody()
      .then((body) => { homeCache = { at: Date.now(), body }; return body; })
      .finally(() => { homeBuild = null; });
  }
  return homeBuild;
}
// Have the homepage ready soon after the server starts.
setTimeout(() => { refreshHome().catch(() => {}); }, 3_000).unref?.();
export function clearStoreCache() {
  homeCache = { at: 0, body: null };
  setTimeout(() => { refreshHome().catch(() => {}); }, 0);
  blockedDatesCache = { at: 0, dates: [] };
  visibleCategoryCache = { at: 0, list: null };
  docPictureCache = new Map();
  legacyCategoryCache = { at: 0, list: null };
}

router.get('/home', async (req, res, next) => {
  try {
    if (homeCache.body) {
      if (Date.now() - homeCache.at >= HOME_CACHE_MS) refreshHome().catch(() => {});
      return res.json(homeCache.body);
    }
    res.json(await refreshHome());
  } catch (err) {
    next(err);
  }
});

async function buildHomeBody() {
    const [
      banners,
      rootCategories,
      allCategories,
      topSellers,
      specialOffers,
      docs
    ] = await Promise.all([
      Banner.find({ active: true }).sort({ priority: 1, _id: 1 }).lean(),
      Category.find({ parentLegacyId: 0, hide: false }).sort({ priority: 1, name: 1 }).select(HOME_CATEGORY_FIELDS).lean(),
      Category.find({ hide: false }).sort({ priority: 1, name: 1 }).select(HOME_CATEGORY_FIELDS).lean(),
      Product.find({ disabled: false, name: { $not: /^product$/i } }).sort({ popularity: -1, _id: -1 }).limit(4).select(`${HOME_PRODUCT_FIELDS} description`).lean(),
      Product.find({
        disabled: false,
        legacyCatIds: SPECIAL_OFFERS_CATEGORY_ID,
        name: { $not: /^product$/i }
      }).sort({ legacyProductId: -1, _id: -1 }).limit(HOMEPAGE_SPECIAL_OFFERS_LIMIT).select(HOME_PRODUCT_FIELDS).lean(),
      DocumentPage.find({}).sort({ order: 1 }).select('title slug legacyDocId').lean()
    ]);

    // Build category tree for left sidebar
    const byParent = new Map();
    for (const c of allCategories) {
      const pid = c.parentLegacyId || 0;
      if (!byParent.has(pid)) byParent.set(pid, []);
      byParent.get(pid).push(c);
    }

    const sidebarCategories = rootCategories.map((c) => ({
      ...c,
      children: (byParent.get(c.legacyCatId) || []).map((sub) => ({
        ...sub,
        children: byParent.get(sub.legacyCatId) || []
      }))
    }));

    // "Used Bicycles" (children of cat_id=45 on Station Bicycles)
    const newBikesCat = allCategories.find((c) => c.legacyCatId === 45)
      || allCategories.find((c) => /used|new bikes|our bikes/i.test(c.name) && c.parentLegacyId === 0);
    let ourBikes = newBikesCat ? (byParent.get(newBikesCat.legacyCatId) || []).slice(0, 6) : [];
    if (ourBikes.length === 0) {
      ourBikes = rootCategories.slice(0, 3);
    }

    // "Accessories" (children of cat_id=123 on Station Bicycles)
    const accCat = allCategories.find((c) => c.legacyCatId === 123)
      || allCategories.find((c) => /^accessories$/i.test(c.name) && c.parentLegacyId === 0);
    let accessories = accCat ? (byParent.get(accCat.legacyCatId) || []).slice(0, 9) : [];
    if (accessories.length === 0) {
      accessories = allCategories.filter((c) => c.parentLegacyId > 0).slice(0, 8);
    }

    const body = {
      success: true,
      seo: homeSeoMeta(),
      banners,
      sidebarCategories: sidebarCategories.map(withCatPath),
      ourBikes: ourBikes.map(withCatPath),
      accessories: accessories.map(withCatPath),
      specialOffers: specialOffers.map(withProdPath),
      topSellers: topSellers.map((p) => withProdPath({ ...p, description: shortText(p.description) })),
      docs: docs.map(withDocPath)
    };
    return body;
}

// GET /api/store/categories/:idOrSlug
router.get('/categories/:idOrSlug', async (req, res, next) => {
  try {
    const { idOrSlug } = req.params;
    const { sort = 'featured', inStock, minPrice, maxPrice } = req.query;
    const { page, limit } = parsePagination(req.query.page, req.query.limit);

    // All visible categories come from a 60-second memory cache (cleared on any admin save),
    // so finding the category, its subcategories, descendants and breadcrumb needs no extra database trips.
    const allCats = await getVisibleCategories();
    const lower = idOrSlug.toLowerCase();
    let category = null;
    if (/^\d+$/.test(idOrSlug)) category = allCats.find((c) => c.legacyCatId === Number(idOrSlug));
    else if (/^[0-9a-fA-F]{24}$/.test(idOrSlug)) category = allCats.find((c) => String(c._id) === idOrSlug);
    else if (LEGACY_CATEGORY_ALIASES[lower]) category = allCats.find((c) => c.legacyCatId === LEGACY_CATEGORY_ALIASES[lower]);
    if (!category) category = allCats.find((c) => c.slug === idOrSlug);
    if (!category) {
      return res.status(404).json({ success: false, message: 'Category not found' });
    }

    const subcategories = allCats
      .filter((c) => c.parentLegacyId === category.legacyCatId)
      .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0) || String(a.name).localeCompare(String(b.name)));

    // Collect this category + all descendant legacyCatIds
    const catIds = new Set([category.legacyCatId]);
    let added = true;
    while (added) {
      added = false;
      for (const c of allCats) {
        if (catIds.has(c.parentLegacyId) && !catIds.has(c.legacyCatId)) {
          catIds.add(c.legacyCatId);
          added = true;
        }
      }
    }

    const query = {
      disabled: false,
      name: { $not: /^product$/i },
      $or: [
        { legacyCatIds: { $in: Array.from(catIds) } },
        { categoryIds: category._id }
      ]
    };
    if (inStock === 'true') {
      query.$and = [{
        $or: [
          { useStockLevel: false },
          { stockLevel: { $gt: 0 } }
        ]
      }];
    }
    const priceFilter = {};
    if (minPrice !== undefined && Number.isFinite(Number(minPrice)) && Number(minPrice) >= 0) {
      priceFilter.$gte = Number(minPrice);
    }
    if (maxPrice !== undefined && Number.isFinite(Number(maxPrice)) && Number(maxPrice) >= 0) {
      priceFilter.$lte = Number(maxPrice);
    }
    if (Object.keys(priceFilter).length) query.price = priceFilter;

    let sortObj = { popularity: -1, _id: -1 };
    if (sort === 'price_asc') sortObj = { price: 1 };
    else if (sort === 'price_desc') sortObj = { price: -1 };
    else if (sort === 'name_asc') sortObj = { name: 1 };
    else if (sort === 'name_desc') sortObj = { name: -1 };
    else if (sort === 'code_asc') sortObj = { productCode: 1, _id: 1 };

    const skip = (page - 1) * limit;
    // The list shows only a short text, so long descriptions are cut on the server (much smaller reply).
    const [products, total, legacyCats] = await Promise.all([
      // Descriptions (some over 10 KB of HTML) are left out here; the short list text comes from memory.
      Product.find(query).select('-description').sort(sortObj).skip(skip).limit(limit).lean(),
      Product.countDocuments(query),
      getLegacyCategories()
    ]);
    await addListDescriptions(products);

    // Breadcrumb trail
    const breadcrumb = [];
    let cur = category;
    while (cur) {
      breadcrumb.unshift({ _id: cur._id, legacyCatId: cur.legacyCatId, name: cur.name, slug: cur.slug });
      cur = cur.parentLegacyId ? allCats.find((c) => c.legacyCatId === cur.parentLegacyId) : null;
    }

    res.json({
      success: true,
      category: withCatPath(category),
      seo: categorySeoMeta(category, legacyCats),
      breadcrumb: breadcrumb.map(withCatPath),
      subcategories: subcategories.map(withCatPath),
      products: products.map(withProdPath),
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/store/products (search & list)
router.get('/products', async (req, res, next) => {
  try {
    const { q = '', sort = 'featured', special, inStock, minPrice, maxPrice, categoryId } = req.query;
    const { page, limit } = parsePagination(req.query.page, req.query.limit);
    const query = { disabled: false, name: { $not: /^product$/i } };
    if (special === 'true') {
      query.salePrice = { $gt: 0 };
      query.$expr = { $lt: ['$salePrice', '$price'] };
    }
    if (inStock === 'true') {
      query.$or = [
        { useStockLevel: false },
        { stockLevel: { $gt: 0 } }
      ];
    }
    if (categoryId && /^\d+$/.test(categoryId)) {
      query.$and = [
        ...(query.$and || []),
        { $or: [{ legacyCatIds: Number(categoryId) }, { primaryLegacyCatId: Number(categoryId) }] }
      ];
    }
    if (q.trim()) {
      const regex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$and = [
        ...(query.$and || []),
        { $or: [{ name: regex }, { productCode: regex }, { description: regex }, { brand: regex }] }
      ];
    }
    const priceFilter = {};
    if (minPrice !== undefined && Number.isFinite(Number(minPrice)) && Number(minPrice) >= 0) {
      priceFilter.$gte = Number(minPrice);
    }
    if (maxPrice !== undefined && Number.isFinite(Number(maxPrice)) && Number(maxPrice) >= 0) {
      priceFilter.$lte = Number(maxPrice);
    }
    if (Object.keys(priceFilter).length) query.price = priceFilter;

    let sortObj = { popularity: -1, _id: -1 };
    if (sort === 'price_asc') sortObj = { price: 1 };
    else if (sort === 'price_desc') sortObj = { price: -1 };
    else if (sort === 'name_asc') sortObj = { name: 1 };
    else if (sort === 'name_desc') sortObj = { name: -1 };
    else if (sort === 'code_asc') sortObj = { productCode: 1, _id: 1 };

    const skip = (page - 1) * limit;
    const [products, total] = await Promise.all([
      Product.find(query).sort(sortObj).skip(skip).limit(limit).lean(),
      Product.countDocuments(query)
    ]);

    res.json({
      success: true,
      products: products.map(withProdPath),
      pagination: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/store/products/:idOrSlug
router.get('/products/:idOrSlug', async (req, res, next) => {
  try {
    const { idOrSlug } = req.params;
    let product = null;
    if (/^\d+$/.test(idOrSlug)) {
      product = await Product.findOne({ legacyProductId: Number(idOrSlug) }).populate('categoryIds').lean();
    } else if (/^[0-9a-fA-F]{24}$/.test(idOrSlug)) {
      product = await Product.findById(idOrSlug).populate('categoryIds').lean();
    }
    if (!product) {
      product = await Product.findOne({ slug: idOrSlug }).populate('categoryIds').lean();
    }
    if (!product || product.disabled || isPlaceholderProductName(product.name)) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const [reviews, allCats, relatedProducts] = await Promise.all([
      Review.find({ productId: product._id, approved: true }).sort({ createdAt: -1 }).lean(),
      Category.find({ hide: false }).select('legacyCatId name slug parentLegacyId').lean(),
      Product.find({
        disabled: false,
        name: { $not: /^product$/i },
        _id: { $ne: product._id },
        $or: [
          { primaryLegacyCatId: product.primaryLegacyCatId || -1 },
          { legacyCatIds: product.primaryLegacyCatId || -1 }
        ]
      }).sort({ popularity: -1, _id: -1 }).limit(4).lean()
    ]);

    // Build category breadcrumb trail
    const breadcrumb = [];
    const catByLegacyId = new Map(allCats.map((c) => [c.legacyCatId, c]));
    let cur = product.primaryLegacyCatId
      ? catByLegacyId.get(product.primaryLegacyCatId)
      : (product.categoryIds?.[0] ? catByLegacyId.get(product.categoryIds[0].legacyCatId) : null);
    const seen = new Set();
    while (cur && !seen.has(cur.legacyCatId)) {
      seen.add(cur.legacyCatId);
      breadcrumb.unshift({ _id: cur._id, legacyCatId: cur.legacyCatId, name: cur.name, slug: cur.slug });
      cur = cur.parentLegacyId ? catByLegacyId.get(cur.parentLegacyId) : null;
    }

    res.json({
      success: true,
      product: withProdPath(product),
      seo: productSeoMeta(product, await getLegacyCategories()),
      breadcrumb: breadcrumb.map(withCatPath),
      relatedProducts: relatedProducts.map(withProdPath),
      reviews
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/store/products/:id/reviews
router.post('/products/:id/reviews', async (req, res, next) => {
  try {
    const { name, email = '', title, review, rating = 5 } = req.body;
    if (
      typeof name !== 'string' || !name.trim() ||
      typeof title !== 'string' || !title.trim() ||
      typeof review !== 'string' || !review.trim() ||
      (email && (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))) ||
      !Number.isInteger(Number(rating)) || Number(rating) < 1 || Number(rating) > 5
    ) {
      return res.status(400).json({ success: false, message: 'Name, title and review are required.' });
    }
    const productExists = await Product.exists({ _id: req.params.id, disabled: false });
    if (!productExists) return res.status(404).json({ success: false, message: 'Product not found.' });
    const created = await Review.create({
      productId: req.params.id,
      name: name.trim(),
      email: typeof email === 'string' ? email.trim().toLowerCase() : '',
      title: title.trim(),
      review: review.trim(),
      rating: Number(rating),
      approved: false
    });
    res.status(201).json({ success: true, review: created });
  } catch (err) {
    next(err);
  }
});

// GET /api/store/docs/:slugOrId
router.get('/docs/:slugOrId', async (req, res, next) => {
  try {
    const { slugOrId } = req.params;
    let doc = null;
    if (/^\d+$/.test(slugOrId)) {
      doc = await DocumentPage.findOne({ legacyDocId: Number(slugOrId) }).lean();
    } else {
      doc = await DocumentPage.findOne({ slug: slugOrId }).lean();
    }
    if (!doc) {
      return res.status(404).json({ success: false, message: 'Page not found' });
    }
    res.json({ success: true, doc: withDocPath(doc), seo: docSeoMeta(doc) });
  } catch (err) {
    next(err);
  }
});

// Fixed picture addresses for the page HTML: each one sends the browser on to the picture that is
// set in the admin right now, so pages can start downloading it straight away and a banner or
// page picture changed in the admin still shows at once. The paths match assetUrl in the website.
function pictureLocation(p) {
  if (/^https?:\/\//i.test(p)) return p;
  if (p.startsWith('/images') || p.startsWith('/uploads')) return p;
  return `/images/uploads/${p.replace(/^\/+/, '')}`;
}
function sendToPicture(res, p) {
  res.set('Cache-Control', 'no-cache');
  if (!p) return res.sendStatus(404);
  return res.redirect(302, pictureLocation(p));
}
let docPictureCache = new Map();
router.get('/picture/banner', async (req, res, next) => {
  try {
    const body = homeCache.body || await refreshHome();
    sendToPicture(res, body?.banners?.[0]?.image);
  } catch (err) {
    next(err);
  }
});
router.get('/picture/doc/:id/:n', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.sendStatus(404);
    let kept = docPictureCache.get(id);
    if (!kept || Date.now() - kept.at > 60_000) {
      const doc = await DocumentPage.findOne({ legacyDocId: id }).select('image imageOne imageTwo').lean();
      kept = { at: Date.now(), doc };
      docPictureCache.set(id, kept);
    }
    const d = kept.doc;
    const name = req.params.n === '2' ? d?.imageTwo : (d?.image || d?.imageOne);
    sendToPicture(res, name && (name.includes('/') ? name : `/images/uploads/docImages/${name}`));
  } catch (err) {
    next(err);
  }
});

// Closed days change rarely: keep them for a minute so a booking needs one fewer database trip.
let blockedDatesCache = { at: 0, dates: [] };
async function bookingBlockedDates() {
  if (Date.now() - blockedDatesCache.at > 60_000) {
    const settings = await StoreSettings.findOne({ key: 'default' }).select('bookingBlockedDates').lean();
    blockedDatesCache = { at: Date.now(), dates: settings?.bookingBlockedDates || [] };
  }
  return blockedDatesCache.dates;
}

const slotLabel = (date, time) => `${new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}, ${time}`;

// GET /api/store/booking/availability?from=YYYY-MM-DD&to=YYYY-MM-DD
// Free workshop slots per date (at most BOOK_AHEAD_DAYS ahead), plus the service list.
router.get('/booking/availability', async (req, res, next) => {
  try {
    const today = londonNow().date;
    const from = isRealDate(req.query.from) ? req.query.from : today;
    let to = isRealDate(req.query.to) ? req.query.to : addDays(from, 41);
    if (to < from) to = from;
    if (to > addDays(from, 45)) to = addDays(from, 45);
    const [booked, blockedDates] = await Promise.all([
      ServiceBooking.find({ bookingDate: { $gte: from, $lte: to }, slotKey: { $exists: true } }).select('slotKey').lean(),
      bookingBlockedDates()
    ]);
    res.set('Cache-Control', 'no-store');
    res.json({
      success: true,
      today,
      lastDate: addDays(today, BOOK_AHEAD_DAYS),
      dates: availability({ from, to, booked: booked.map((b) => b.slotKey), blockedDates }),
      services: SERVICE_PACKAGES
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/store/service-booking
router.post('/service-booking', enquiryLimiter, async (req, res, next) => {
  try {
    const { name, email, phone, bikeModel, servicePackage, bookingDate, bookingTime, notes } = req.body;
    if (
      typeof name !== 'string' || !name.trim() ||
      !isValidEmail(email) ||
      typeof phone !== 'string' || !/^[0-9+().\s-]{6,25}$/.test(phone.trim())
    ) {
      return res.status(400).json({ success: false, message: 'Name, a valid email and a valid phone number are required.' });
    }
    for (const [field, value] of Object.entries({ bikeModel, notes })) {
      if (value !== undefined && (typeof value !== 'string' || value.length > 2000)) {
        return res.status(400).json({ success: false, message: `${field} must be text.` });
      }
    }
    if (!SERVICE_PACKAGES.some((p) => p.name === servicePackage)) {
      return res.status(400).json({ success: false, message: 'Please choose a service from the list.' });
    }
    const problem = slotProblem(bookingDate, bookingTime, { blockedDates: await bookingBlockedDates() });
    if (problem) return res.status(409).json({ success: false, message: problem, slotTaken: true });
    let booking;
    try {
      booking = await ServiceBooking.create({
        name: name.trim().slice(0, 120),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        bikeModel: (bikeModel || '').trim().slice(0, 200),
        servicePackage,
        bookingDate,
        bookingTime,
        slotKey: `${bookingDate} ${bookingTime}`,
        preferredDate: slotLabel(bookingDate, bookingTime),
        notes: (notes || '').trim(),
        whatsappOptIn: req.body.whatsappOptIn === true
      });
    } catch (err) {
      if (err?.code === 11000) {
        return res.status(409).json({ success: false, message: 'Sorry, someone has just booked that time. Please choose another time.', slotTaken: true });
      }
      throw err;
    }
    // The booking is saved: answer the customer now and queue the emails afterwards (notifyShop logs any failure).
    res.status(201).json({
      success: true,
      booking: { id: booking._id, name: booking.name, servicePackage: booking.servicePackage, preferredDate: booking.preferredDate, bookingDate, bookingTime }
    });
    notifyShop(queueBookingEmail, booking);
    notifyShop(queueBookingWhatsApp, booking);
  } catch (err) {
    next(err);
  }
});

// POST /api/store/contact
router.post('/contact', enquiryLimiter, async (req, res, next) => {
  try {
    const { name, email, phone, subject, message } = req.body;
    if (
      typeof name !== 'string' || !name.trim() ||
      !isValidEmail(email) ||
      typeof message !== 'string' || !message.trim() || message.length > 5000
    ) {
      return res.status(400).json({ success: false, message: 'Name, email, and message are required.' });
    }
    if ([phone, subject].some((value) => value !== undefined && typeof value !== 'string')) {
      return res.status(400).json({ success: false, message: 'Phone and subject must be text.' });
    }
    const entry = await ContactMessage.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone?.trim() || '',
      subject: subject?.trim() || '',
      message: message.trim()
    });
    await notifyShop(queueContactEmail, entry);
    res.status(201).json({ success: true, inquiry: entry });
  } catch (err) {
    next(err);
  }
});

// POST /api/store/newsletter
router.post('/newsletter', async (req, res, next) => {
  try {
    const { email } = req.body;
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'Valid email is required.' });
    }
    await NewsletterSubscriber.updateOne(
      { email: email.toLowerCase().trim() },
      { $setOnInsert: { email: email.toLowerCase().trim() } },
      { upsert: true }
    );
    res.json({ success: true, message: 'Subscribed successfully!' });
  } catch (err) {
    next(err);
  }
});

export default router;
