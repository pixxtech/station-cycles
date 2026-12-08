import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { connectDB } from '../config/db.js';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import DocumentPage from '../models/DocumentPage.js';
import Banner from '../models/Banner.js';
import Review from '../models/Review.js';
import User from '../models/User.js';
import { parseTableInserts } from '../utils/sqlDump.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const SQL_PATH = process.env.SQL_BACKUP_PATH || 'D:\\Web development\\stationbackup111026 (5)\\db385792817_db_1and1_com.sql';

function slugify(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/&amp;|&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}

function normalizeImagePath(img) {
  if (!img) return '';
  const cleaned = String(img).trim().replace(/^\/+/, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('http://') || cleaned.startsWith('https://')) return cleaned;
  if (cleaned.startsWith('images/')) return `/${cleaned}`;
  return `/images/uploads/${cleaned}`;
}

async function runImport() {
  const args = new Set(process.argv.slice(2));
  const allowedArgs = new Set(['--apply', '--replace-existing-data']);
  if ([...args].some((arg) => !allowedArgs.has(arg))) {
    throw new Error('Usage: npm run import:sql [-- --apply --replace-existing-data]');
  }
  const apply = args.has('--apply');
  const replaceExistingData = args.has('--replace-existing-data');
  if (apply !== replaceExistingData) {
    throw new Error('Database replacement requires both --apply and --replace-existing-data.');
  }

  console.log('Reading SQL file:', SQL_PATH);
  const sql = fs.readFileSync(SQL_PATH, 'utf8');

  // 1. Categories
  // Columns: cat_id, cat_name, cat_desc, cat_father_id, cat_image, per_ship, item_ship, item_int_ship, per_int_ship, noProducts, hide, cat_metatitle, cat_metadesc, cat_metakeywords, seo_custom_url, priority, cat_image_two
  const rawCats = parseTableInserts(sql, 'CubeCart_category');
  const rawCatIdx = parseTableInserts(sql, 'CubeCart_cats_idx');
  const rawImgIdx = parseTableInserts(sql, 'CubeCart_img_idx');
  const rawProds = parseTableInserts(sql, 'CubeCart_inventory');
  const rawDocs = parseTableInserts(sql, 'CubeCart_docs');
  const rawBanners = parseTableInserts(sql, 'CubeCart_flashBanner');
  const rawReviews = parseTableInserts(sql, 'CubeCart_reviews');
  const rawCustomers = parseTableInserts(sql, 'CubeCart_customer', true);
  const rawAdminUsers = parseTableInserts(sql, 'CubeCart_admin_users', true);
  const rawAdminPermissions = parseTableInserts(sql, 'CubeCart_admin_permissions', true);
  const rawAdminSections = parseTableInserts(sql, 'CubeCart_admin_sections', true);
  const registeredCustomers = rawCustomers.filter((customer) => Number(customer.type) === 1);
  console.log(`Rows found: ${rawCats.length} categories, ${rawProds.length} products, ${rawImgIdx.length} gallery images, ${rawDocs.length} pages, ${rawBanners.length} banners, ${rawReviews.length} reviews, ${registeredCustomers.length} registered customers, ${rawAdminUsers.length} administrators.`);

  if (!apply) {
    console.log('Dry run only. No database connection or changes were made.');
    console.log('The apply command replaces catalogue/content collections and safely merges valid legacy accounts without overwriting existing users.');
    console.log('After reviewing the counts and backing up the database, use -- --apply --replace-existing-data to continue.');
    return;
  }

  await connectDB();

  // Never replace the production catalogue by accident. Import the latest IONOS export into a new
  // database first (e.g. station_bicycles_import_20261210), compare it, and switch only after approval.
  const { default: mongoose } = await import('mongoose');
  const targetDb = mongoose.connection.name;
  if (targetDb === 'station_bicycles' && process.env.IMPORT_ALLOW_PRODUCTION !== 'yes-verified-backup-exists') {
    throw new Error('Refusing to replace data in the production database station_bicycles. Import into a new database instead.');
  }
  if (process.env.IMPORT_TARGET_DB && process.env.IMPORT_TARGET_DB !== targetDb) {
    throw new Error(`Connected to ${targetDb}, but IMPORT_TARGET_DB is ${process.env.IMPORT_TARGET_DB}. Stopping.`);
  }
  console.log(`Importing into database: ${targetDb}`);

  // This is an explicit full replacement, not an incremental import.
  await Promise.all([
    Category.deleteMany({}),
    Product.deleteMany({}),
    DocumentPage.deleteMany({}),
    Banner.deleteMany({}),
    Review.deleteMany({})
  ]);

  const catDocs = [];
  const legacyCatMap = new Map();

  for (const r of rawCats) {
    const legacyCatId = Number(r[0]);
    const name = String(r[1] || 'Category').trim();
    const doc = await Category.create({
      legacyCatId,
      name,
      slug: slugify(r[14] || name) + `-${legacyCatId}`,
      description: r[2] || '',
      parentLegacyId: Number(r[3] || 0),
      image: normalizeImagePath(r[4]),
      imageTwo: normalizeImagePath(r[16]),
      noProducts: Number(r[9] || 0),
      hide: Number(r[10] || 0) === 1,
      metaTitle: r[11] || '',
      metaDesc: r[12] || '',
      metaKeywords: r[13] || '',
      priority: Number(r[15] || 0)
    });
    legacyCatMap.set(legacyCatId, doc._id);
    catDocs.push(doc);
  }

  // Link parentId ObjectIds
  for (const cat of catDocs) {
    if (cat.parentLegacyId && legacyCatMap.has(cat.parentLegacyId)) {
      cat.parentId = legacyCatMap.get(cat.parentLegacyId);
      await cat.save();
    }
  }
  console.log(`Imported Categories: ${catDocs.length}`);

  // 2. Category mappings & extra gallery images
  const prodCatMap = new Map();
  for (const r of rawCatIdx) {
    const cId = Number(r[1]);
    const pId = Number(r[2]);
    if (!prodCatMap.has(pId)) prodCatMap.set(pId, new Set());
    prodCatMap.get(pId).add(cId);
  }

  const prodImgMap = new Map();
  for (const r of rawImgIdx) {
    const pId = Number(r[1]);
    const img = normalizeImagePath(r[2]);
    if (!img) continue;
    if (!prodImgMap.has(pId)) prodImgMap.set(pId, []);
    prodImgMap.get(pId).push(img);
  }

  // 3. Products
  // Columns: productId(0), disabled(1), productCode(2), quantity(3), testing_note(4), description(5), image(6), noImages(7), price(8), name(9), cat_id(10), popularity(11), sale_price(12), stock_level(13), purchasable(14), stockWarn(15), useStockLevel(16), digital(17), digitalDir(18), prodWeight(19), taxType(20), tax_inclusive(21), showFeatured(22), prod_metatitle(23), prod_metadesc(24), prod_metakeywords(25), eanupcCode(26), date_added(27), seo_custom_url(28), bike_type(29)
  const legacyProdMap = new Map();
  let prodCount = 0;

  for (const r of rawProds) {
    const legacyProductId = Number(r[0]);
    const name = String(r[9] || 'Product').trim();
    const primaryLegacyCatId = Number(r[10] || 0);
    const catSet = new Set(prodCatMap.get(legacyProductId) || []);
    if (primaryLegacyCatId) catSet.add(primaryLegacyCatId);

    const legacyCatIds = Array.from(catSet);
    const categoryIds = legacyCatIds
      .map((cid) => legacyCatMap.get(cid))
      .filter(Boolean);

    const mainImg = normalizeImagePath(r[6]);
    const extraImgs = prodImgMap.get(legacyProductId) || [];
    const galleryImages = Array.from(new Set([mainImg, ...extraImgs].filter(Boolean)));

    const doc = await Product.create({
      legacyProductId,
      disabled: Number(r[1] || 0) === 1,
      productCode: r[2] || '',
      description: r[5] || '',
      testingNote: r[4] || '',
      quantity: Number(r[3] || 0),
      image: mainImg,
      galleryImages,
      price: Number(r[8] || 0),
      name,
      slug: slugify(r[28] || name) + `-${legacyProductId}`,
      primaryLegacyCatId,
      legacyCatIds,
      categoryIds,
      popularity: Number(r[11] || 0),
      salePrice: Number(r[12] || 0),
      stockLevel: Number(r[13] || 0),
      // The old site's template ignored CubeCart's `purchasable` column (archived pages show "Add to Cart" on
      // products where it is 0), so every imported product starts purchasable. Staff can switch it off in the admin.
      purchasable: true,
      stockWarn: Number(r[15] || 0),
      useStockLevel: Number(r[16] || 0) === 1,
      digital: Number(r[17] || 0) === 1,
      digitalDir: r[18] || '',
      prodWeight: Number(r[19] || 0),
      taxType: Number(r[20] || 0),
      taxInclusive: Number(r[21] || 0) === 1,
      showFeatured: Number(r[22] ?? 1) === 1,
      metaTitle: r[23] || '',
      metaDesc: r[24] || '',
      metaKeywords: r[25] || '',
      eanupcCode: r[26] || '',
      bikeType: r[29] || ''
    });
    legacyProdMap.set(legacyProductId, doc._id);
    prodCount++;
  }
  console.log(`Imported Products: ${prodCount}`);

  // 4. Document Pages
  // Columns: doc_name(0), doc_content(1), doc_id(2), doc_metatitle(3), doc_metadesc(4), doc_metakeywords(5), doc_order(6), doc_terms(7), doc_url(8), doc_url_openin(9), cat_image(10), cat_image_two(11)
  for (const r of rawDocs) {
    const legacyDocId = Number(r[2]);
    const title = String(r[0] || 'Page').trim();
    await DocumentPage.create({
      legacyDocId,
      title,
      slug: slugify(title),
      content: r[1] || '',
      metaTitle: r[3] || '',
      metaDesc: r[4] || '',
      order: Number(r[6] || 0),
      image: normalizeImagePath(r[10]),
      imageTwo: normalizeImagePath(r[11]),
      metaKeywords: r[5] || ''
    });
  }
  console.log(`Imported Document Pages: ${rawDocs.length}`);

  // 5. Flash Banners
  // Columns: img_id(0), img_title(1), img_file(2), img_status(3), img_link(4), img_created_on(5), priority(6)
  for (const r of rawBanners) {
    const rawFile = String(r[2] || '').trim().replace(/^\/+/, '');
    const bannerImg = rawFile
      ? (rawFile.startsWith('http') || rawFile.startsWith('uploads/') || rawFile.startsWith('images/')
          ? `/${rawFile}`.replace(/^\/http/, 'http')
          : `/uploads/flashbanner/${rawFile}`)
      : '';
    await Banner.create({
      legacyBannerId: Number(r[0]),
      title: r[1] || '',
      image: bannerImg,
      active: Number(r[3] ?? 1) === 1,
      link: r[4] || '',
      priority: Number(r[6] || 0)
    });
  }
  console.log(`Imported Banners: ${rawBanners.length}`);

  // 6. Reviews
  // Columns: id(0), approved(1), productId(2), type(3), isBad(4), rating(5), name(6), email(7), title(8), review(9), ip(10), time(11)
  let revCount = 0;
  for (const r of rawReviews) {
    const legacyProdId = Number(r[2]);
    const productObjId = legacyProdMap.get(legacyProdId);
    if (!productObjId) continue;
    await Review.create({
      productId: productObjId,
      legacyProductId: legacyProdId,
      approved: Number(r[1] ?? 1) === 1,
      rating: Math.min(5, Math.max(1, Number(r[5] || 5))),
      name: r[6] || 'Customer',
      email: r[7] || '',
      title: r[8] || 'Review',
      review: r[9] || ''
    });
    revCount++;
  }
  console.log(`Imported Reviews: ${revCount}`);

  // 7. Merge customer and administrator accounts without overwriting existing MERN accounts.
  const validEmail = (email) => typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const legacyAdminModules = {
    users: 'administrators',
    products: 'products',
    categories: 'categories',
    documents: 'pages',
    customers: 'customers',
    filemanager: 'filemanager',
    statistics: 'dashboard',
    settings: 'settings',
    orders: 'orders'
  };
  const sectionModules = new Map(
    rawAdminSections
      .filter((section) => legacyAdminModules[String(section.name || '').toLowerCase()])
      .map((section) => [Number(section.sectId), legacyAdminModules[String(section.name).toLowerCase()]])
  );
  const permissionsByAdmin = new Map();
  for (const permission of rawAdminPermissions) {
    const moduleName = sectionModules.get(Number(permission.sectId));
    if (!moduleName) continue;
    if (!permissionsByAdmin.has(Number(permission.adminId))) permissionsByAdmin.set(Number(permission.adminId), {});
    permissionsByAdmin.get(Number(permission.adminId))[moduleName] = {
      read: Number(permission.read) === 1,
      write: Number(permission.write) === 1,
      edit: Number(permission.edit) === 1,
      delete: Number(permission.delete) === 1
    };
  }

  let importedCustomers = 0;
  let skippedCustomers = 0;
  for (const customer of registeredCustomers) {
    const email = String(customer.email || '').trim().toLowerCase();
    const passwordHash = String(customer.password || '');
    const salt = String(customer.salt || '');
    const customerId = Number(customer.customer_id);
    if (
      !validEmail(email) ||
      !Number.isInteger(customerId) ||
      !/^[a-f0-9]{32}$/i.test(passwordHash) ||
      !salt ||
      typeof customer.firstName !== 'string' ||
      !customer.firstName.trim()
    ) {
      skippedCustomers++;
      continue;
    }
    if (await User.exists({ $or: [{ email }, { legacyCustomerId: customerId }] })) {
      skippedCustomers++;
      continue;
    }
    await User.create({
      title: customer.title || '',
      firstName: customer.firstName.trim(),
      lastName: String(customer.lastName || '').trim(),
      email,
      password: passwordHash,
      passwordScheme: 'legacy-cubecart',
      legacyPasswordSalt: salt,
      companyName: customer.companyName || '',
      phone: customer.phone || '',
      mobile: customer.mobile || '',
      address: {
        line1: customer.add_1 || '',
        line2: customer.add_2 || '',
        town: customer.town || '',
        county: customer.county || '',
        postcode: customer.postcode || '',
        country: customer.country || 'United Kingdom'
      },
      emailOptIn: Number(customer.optIn1st) === 1,
      htmlEmail: Number(customer.htmlEmail) !== 0,
      legacyCustomerId: customerId,
      role: 'customer'
    });
    importedCustomers++;
  }

  let importedAdmins = 0;
  let skippedAdmins = 0;
  for (const admin of rawAdminUsers) {
    const email = String(admin.email || '').trim().toLowerCase();
    const username = String(admin.username || '').trim().toLowerCase();
    const passwordHash = String(admin.password || '');
    const salt = String(admin.salt || '');
    const adminId = Number(admin.adminId);
    const nameParts = String(admin.name || '').trim().split(/\s+/).filter(Boolean);
    if (
      !validEmail(email) ||
      !/^[a-z0-9._-]{1,64}$/i.test(username) ||
      !Number.isInteger(adminId) ||
      !/^[a-f0-9]{32}$/i.test(passwordHash) ||
      !salt
    ) {
      skippedAdmins++;
      continue;
    }
    if (await User.exists({ $or: [{ email }, { username }, { legacyAdminId: adminId }] })) {
      skippedAdmins++;
      continue;
    }
    const isSuperAdmin = Number(admin.isSuper) === 1;
    await User.create({
      firstName: nameParts[0] || username,
      lastName: nameParts.slice(1).join(' '),
      email,
      username,
      notes: String(admin.notes || ''),
      password: passwordHash,
      passwordScheme: 'legacy-cubecart',
      legacyPasswordSalt: salt,
      legacyAdminId: adminId,
      role: 'admin',
      isSuperAdmin,
      permissions: isSuperAdmin ? undefined : permissionsByAdmin.get(adminId) || {}
    });
    importedAdmins++;
  }
  console.log(`Merged accounts: ${importedCustomers} customers imported (${skippedCustomers} skipped), ${importedAdmins} administrators imported (${skippedAdmins} skipped).`);

  console.log('SQL migration completed successfully!');
  process.exit(0);
}

runImport().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
