import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { connectDB } from '../config/db.js';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import DocumentPage from '../models/DocumentPage.js';
import {
  categorySeoMeta,
  categorySeoPath,
  docSeoMeta,
  docSeoPath,
  productSeoMeta,
  productSeoPath,
  toLegacyCategories
} from '../utils/legacySeo.js';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const SITE_URL = (process.env.PUBLIC_SITE_URL || 'https://www.stationbicycles.co.uk').replace(/\/$/, '');
const DIST_DIR = path.resolve(process.cwd(), '../frontend/dist');

// Old meta text already contains entities such as "&amp;": do not double-escape them.
function escapeHtml(str) {
  return String(str || '')
    .replace(/&(?!#?[a-zA-Z0-9]+;)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripTags(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function renderPage(template, { title, description, keywords, canonicalUrl, ogImage, jsonLd, bodyHtml }) {
  let html = template;
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeKeys = escapeHtml(keywords);

  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  html = html.replace(/<meta\s+name="description"[^>]*>/i, `<meta name="description" content="${safeDesc}" />`);
  html = html.replace(/<meta\s+name="keywords"[^>]*>/i, `<meta name="keywords" content="${safeKeys}" />`);
  html = html.replace(/<meta\s+property="og:title"[^>]*>/i, `<meta property="og:title" content="${safeTitle}" />`);
  html = html.replace(/<meta\s+property="og:description"[^>]*>/i, `<meta property="og:description" content="${safeDesc}" />`);

  const extraHead = [
    canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : '',
    ogImage ? `<meta property="og:image" content="${escapeHtml(ogImage)}" />` : '',
    jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>` : ''
  ].filter(Boolean).join('\n    ');

  if (extraHead) {
    html = html.replace('</head>', `    ${extraHead}\n  </head>`);
  }
  if (bodyHtml) {
    html = html.replace('<div id="root"></div>', `<div id="root">${bodyHtml}</div>`);
  }
  return html;
}

async function run() {
  const indexPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexPath)) {
    throw new Error(`Build frontend first: ${indexPath} not found.`);
  }
  const template = fs.readFileSync(indexPath, 'utf8');

  await connectDB();

  const [allCats, prods, docs] = await Promise.all([
    Category.find({}).lean(),
    Product.find({ disabled: false }).lean(),
    DocumentPage.find({}).lean()
  ]);

  const cats = allCats.filter((c) => !c.hide);
  const legacyCats = toLegacyCategories(allCats);
  const absolute = (seoPath) => `${SITE_URL}${encodeURI(seoPath)}`;
  let count = 0;
  const sitemapUrls = [
    `<url><loc>${SITE_URL}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`
  ];

  // Categories -> cat_<legacyCatId>.html, served by .htaccess at the old URL (e.g. /accessories/helmets/cat_92.php)
  for (const c of cats) {
    if (!c.legacyCatId) continue;
    const relPath = `cat_${c.legacyCatId}.html`;
    const canonicalUrl = absolute(categorySeoPath(c));
    const meta = categorySeoMeta(c, legacyCats);
    const intro = stripTags(c.description || c.metaDesc).slice(0, 300);
    const html = renderPage(template, {
      ...meta,
      canonicalUrl,
      bodyHtml: `<main><h1>${escapeHtml(c.name)}</h1><p>${escapeHtml(intro)}</p></main>`
    });
    fs.writeFileSync(path.join(DIST_DIR, relPath), html, 'utf8');
    sitemapUrls.push(`<url><loc>${canonicalUrl}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`);
    count++;
  }

  // Products -> prod_<legacyProductId>.html
  for (const p of prods) {
    if (!p.legacyProductId) continue;
    const relPath = `prod_${p.legacyProductId}.html`;
    const canonicalUrl = absolute(productSeoPath(p));
    const meta = productSeoMeta(p, legacyCats);
    const finalPrice = p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price;
    const desc = stripTags(p.metaDesc || p.description || `${p.name} available at Station Bicycles.`).slice(0, 300);
    const ogImage = p.image
      ? (p.image.startsWith('http') ? p.image : `${SITE_URL}${p.image.startsWith('/') ? p.image : `/images/uploads/${p.image}`}`)
      : undefined;

    const jsonLd = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: p.name,
      description: desc,
      sku: p.productCode || String(p.legacyProductId),
      image: ogImage ? [ogImage] : undefined,
      offers: {
        '@type': 'Offer',
        priceCurrency: 'GBP',
        price: Number(finalPrice || 0).toFixed(2),
        availability: p.purchasable === false || (p.useStockLevel && p.stockLevel <= 0)
          ? 'https://schema.org/OutOfStock'
          : 'https://schema.org/InStock',
        url: canonicalUrl
      }
    };

    const html = renderPage(template, {
      ...meta,
      canonicalUrl,
      ogImage,
      jsonLd,
      bodyHtml: `<main><h1>${escapeHtml(p.name)}</h1><p>Price: £${Number(finalPrice || 0).toFixed(2)}</p><p>${escapeHtml(desc)}</p></main>`
    });
    fs.writeFileSync(path.join(DIST_DIR, relPath), html, 'utf8');
    sitemapUrls.push(`<url><loc>${canonicalUrl}</loc><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
    count++;
  }

  // Document pages -> info_<legacyDocId>.html + page/<slug>/index.html
  for (const d of docs) {
    const desc = stripTags(d.metaDesc || d.content || d.title).slice(0, 300);
    const { title, description, keywords } = docSeoMeta(d);
    const canonicalUrl = absolute(docSeoPath(d));

    if (d.legacyDocId) {
      const relPath = `info_${d.legacyDocId}.html`;
      const html = renderPage(template, {
        title,
        description,
        keywords,
        canonicalUrl,
        bodyHtml: `<main><h1>${escapeHtml(d.title)}</h1><p>${escapeHtml(desc)}</p></main>`
      });
      fs.writeFileSync(path.join(DIST_DIR, relPath), html, 'utf8');
      sitemapUrls.push(`<url><loc>${canonicalUrl}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`);
      count++;
    }
    if (d.slug) {
      const pageDir = path.join(DIST_DIR, 'page', d.slug);
      fs.mkdirSync(pageDir, { recursive: true });
      const html = renderPage(template, {
        title,
        description,
        keywords,
        canonicalUrl,
        bodyHtml: `<main><h1>${escapeHtml(d.title)}</h1><p>${escapeHtml(desc)}</p></main>`
      });
      fs.writeFileSync(path.join(pageDir, 'index.html'), html, 'utf8');
      if (!d.legacyDocId) sitemapUrls.push(`<url><loc>${canonicalUrl}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`);
      count++;
    }
  }

  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls.join('\n')}\n</urlset>`;
  fs.writeFileSync(path.join(DIST_DIR, 'sitemap.xml'), sitemapXml, 'utf8');

  console.log(`Pre-rendered ${count} static SEO HTML files and sitemap.xml (${sitemapUrls.length} URLs) in ${DIST_DIR}`);
  process.exit(0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
