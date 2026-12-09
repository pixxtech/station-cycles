import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { connectDB } from './config/db.js';
import storeRoutes from './routes/store.js';
import authRoutes from './routes/auth.js';
import orderRoutes from './routes/orders.js';
import adminRoutes from './routes/admin.js';
import Category from './models/Category.js';
import Product from './models/Product.js';
import DocumentPage from './models/DocumentPage.js';
import { getCloudinaryUrlForLegacyPath, isCloudinaryConfigured } from './services/cloudinaryStorage.js';
import { categorySeoPath, docSeoPath, productSeoPath } from './utils/legacySeo.js';
import { parseCorsOrigins } from './utils/corsOrigins.js';

const app = express();

// Build a fast in-memory filename lookup for legacy CubeCart subfolders (catImages, flashBanner, etc.)
const uploadsRoot = path.resolve(process.cwd(), 'public/images/uploads');
const legacyUploadsRoot = path.resolve(process.cwd(), 'public/uploads');
const imageIndex = new Map();
function buildImageIndex(dir) {
  try {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        buildImageIndex(full);
      } else if (!imageIndex.has(entry.name.toLowerCase())) {
        imageIndex.set(entry.name.toLowerCase(), full);
      }
    }
  } catch {}
}
buildImageIndex(uploadsRoot);
buildImageIndex(legacyUploadsRoot);

// Behind HAW's LiteSpeed proxy set TRUST_PROXY=1 so rate limits see each visitor's own IP.
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (parseCorsOrigins().origins.includes(origin)) return callback(null, true);
    if (
      process.env.NODE_ENV !== 'production' &&
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)
    ) return callback(null, true);
    callback(null, false);
  },
  credentials: true
}));

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(morgan('dev'));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Gzip JSON replies over 1 KB (the homepage data shrinks about 6x). Uses Node's built-in zlib,
// because the cPanel deploy does not install new npm packages.
app.use((req, res, next) => {
  if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
  const sendJson = res.json.bind(res);
  res.json = (body) => {
    const text = JSON.stringify(body);
    if (text === undefined || text.length < 1024) return sendJson(body);
    res.vary('Accept-Encoding');
    res.set('Content-Encoding', 'gzip');
    res.type('application/json');
    return res.send(zlib.gzipSync(text, { level: 6 }));
  };
  next();
});

// A staging API must never appear in search results.
const isStagingApi = (process.env.APP_ENV || '').trim().toLowerCase() === 'staging';
if (isStagingApi) {
  app.use((req, res, next) => {
    res.set('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
}

app.get('/images/uploads/*', (req, res, next) => {
  try {
    if (!isCloudinaryConfigured()) return next();
    return res.redirect(302, getCloudinaryUrlForLegacyPath(`/images/uploads/${req.params[0]}`));
  } catch (err) {
    next(err);
  }
});

// Serve local images when durable object storage is not configured.
// Browsers may keep images for 7 days, so returning visitors do not request every picture again
// (the host drops some connections when a page asks for many images at once).
const IMAGE_CACHE = { maxAge: '7d' };
app.use('/images', express.static(path.resolve(process.cwd(), 'public/images'), IMAGE_CACHE));
app.use('/uploads', express.static(path.resolve(process.cwd(), 'public/uploads'), IMAGE_CACHE));
app.get('/images/uploads/*', (req, res, next) => {
  // req.params[0] is URL-decoded by Express; req.path still holds %20 etc.
  const filename = path.basename(req.params[0] || '').toLowerCase();
  let found = imageIndex.get(filename);
  if (!found) found = imageIndex.get(`thumb_${filename}`);
  if (!found) found = imageIndex.get(`tiny_${filename}`);
  if (found) return res.sendFile(found, IMAGE_CACHE);
  return res.sendStatus(404);
});

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

app.get('/', (req, res) => {
  res.json({
    status: 'online',
    service: 'Station Bicycles MERN API',
    health: '/api/health'
  });
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'online', service: 'Station Bicycles MERN API' });
});

app.get('/robots.txt', (req, res) => {
  if (isStagingApi) return res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.type('text/plain').send(`User-agent: *\nAllow: /\nDisallow: /admin\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', async (req, res, next) => {
  try {
    const baseUrl = process.env.PUBLIC_SITE_URL || `${req.protocol}://${req.get('host')}`;
    const [cats, prods, docs] = await Promise.all([
      Category.find({ hide: false }).select('legacyCatId slug updatedAt').lean(),
      Product.find({ disabled: false }).select('legacyProductId slug updatedAt').lean(),
      DocumentPage.find({}).select('legacyDocId slug updatedAt').lean()
    ]);

    const urls = [
      `<url><loc>${baseUrl}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`
    ];
    for (const c of cats) {
      const loc = `${baseUrl}${encodeURI(categorySeoPath(c))}`;
      urls.push(`<url><loc>${loc}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`);
    }
    for (const p of prods) {
      const loc = `${baseUrl}${encodeURI(productSeoPath(p))}`;
      urls.push(`<url><loc>${loc}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
    }
    for (const d of docs) {
      const loc = `${baseUrl}${encodeURI(docSeoPath(d))}`;
      urls.push(`<url><loc>${loc}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`);
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`;
    res.type('application/xml').send(xml);
  } catch (err) {
    next(err);
  }
});

app.use('/api/store', storeRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || err.statusCode || (
    err.name === 'MulterError' ? (err.code === 'LIMIT_FILE_SIZE' ? 413 : 400) : 500
  );
  const message = process.env.NODE_ENV === 'production' && status >= 500
    ? 'Internal Server Error'
    : err.message || 'Internal Server Error';
  res.status(status).json({
    success: false,
    message
  });
});

export default app;
