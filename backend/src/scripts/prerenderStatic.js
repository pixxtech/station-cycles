import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { connectDB } from '../config/db.js';
import Category from '../models/Category.js';
import Product from '../models/Product.js';
import DocumentPage from '../models/DocumentPage.js';
import { BUSINESS } from '../config/business.js';
import { sanitizeHtml } from '../utils/safeHtml.js';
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

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const SITE_URL = (process.env.PUBLIC_SITE_URL || 'https://www.stationbicycles.co.uk').replace(/\/$/, '');
// PRERENDER_DIST_DIR lets the production build (frontend/dist-production) be prerendered too.
const DIST_DIR = path.resolve(process.cwd(), process.env.PRERENDER_DIST_DIR || '../frontend/dist');
// Catalogue images are served by the API host (old /images/uploads addresses redirect there).
const API_URL = (process.env.PUBLIC_API_URL || 'https://api.stationbicycles.co.uk').replace(/\/$/, '');
const FAQ_FILE = path.resolve(process.cwd(), '../frontend/src/data/faq.json');
const FAQ_PATH = '/faq/';
const REVIEWS_DOC_ID = 112; // /customer-review/info_112.html
const REDIRECTS_FILE = new URL('../data/legacyRedirects.json', import.meta.url);
const REDIRECT_MARKER = '  # LEGACY-REDIRECTS';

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

function renderPage(template, { title, description, keywords, canonicalUrl, ogImage, jsonLd, bodyHtml, preloadImages }) {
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
    // Pictures at the top of the page start downloading with the page, like the logo.
    // (Started from a script: the address leads on to the picture, so a <link rel=preload> would
    // be reported as unused in the browser console.)
    preloadImages?.length
      ? `<script>${JSON.stringify(preloadImages).replace(/</g, '\\u003c')}.forEach(function (u, i) { var m = new Image(); if (i === 0) m.fetchPriority = 'high'; m.src = u; });</script>`
      : '',
    ...(jsonLd ? [].concat(jsonLd).map((j) => `<script type="application/ld+json">${JSON.stringify(j).replace(/</g, '\\u003c')}</script>`) : [])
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
  const link = (href, text) => `<a href="${escapeHtml(encodeURI(href))}">${escapeHtml(text)}</a>`;
  const priceOf = (p) => (p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price);
  const childrenOf = (legacyId) => cats.filter((c) => c.parentLegacyId === legacyId && c.legacyCatId);
  const productsIn = (legacyId) => prods.filter((p) => (p.legacyCatIds || []).includes(legacyId) && p.legacyProductId);
  const catByLegacyId = new Map(allCats.map((c) => [c.legacyCatId, c]));
  const isUpload = (src) => /^\/?(images\/uploads|uploads)\//i.test(src);
  const imageUrl = (img) => {
    if (!img) return undefined;
    if (/^https?:/i.test(img)) return img;
    const rel = img.startsWith('/') ? img : (isUpload(img) ? `/${img}` : `/images/uploads/${img}`);
    return `${API_URL}${encodeURI(decodeURI(rel))}`;
  };
  // Full stored page text (not just a summary), cleaned of scripts, iframes and styling.
  const richHtml = (html) => sanitizeHtml(html, {
    resolveImage: (src) => (isUpload(src) ? `${API_URL}/${src.replace(/^\//, '')}` : src)
  });
  const catChain = (legacyId) => {
    const chain = [];
    const seen = new Set();
    let c = catByLegacyId.get(legacyId);
    while (c && !seen.has(c.legacyCatId)) {
      seen.add(c.legacyCatId);
      chain.unshift(c);
      c = c.parentLegacyId ? catByLegacyId.get(c.parentLegacyId) : null;
    }
    return chain;
  };
  const breadcrumbLd = (items) => ({
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [{ name: 'Home', url: `${SITE_URL}/` }, ...items].map((it, i) => ({
      '@type': 'ListItem', position: i + 1, name: it.name, item: it.url
    }))
  });
  const chainCrumbs = (legacyId) => catChain(legacyId).map((c) => ({ name: c.name, url: absolute(categorySeoPath(c)) }));
  const visitUsHtml = `<section><h2>Visit ${escapeHtml(BUSINESS.name)}</h2>`
    + `<p>${escapeHtml(BUSINESS.street)}, ${escapeHtml(BUSINESS.locality)} ${escapeHtml(BUSINESS.postcode)}. ${escapeHtml(BUSINESS.directions)}</p>`
    + `<p>${escapeHtml(BUSINESS.parking)}</p>`
    + `<p>Phone: <a href="tel:${BUSINESS.phoneIntl}">${BUSINESS.phone}</a> · WhatsApp: ${escapeHtml(BUSINESS.whatsapp)} · Email: <a href="mailto:${BUSINESS.email}">${BUSINESS.email}</a></p>`
    + `<ul>${BUSINESS.hours.map(([d, h]) => `<li>${escapeHtml(d)}: ${escapeHtml(h)}</li>`).join('')}</ul></section>`;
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
    const introHtml = richHtml(c.description) || (c.metaDesc ? `<p>${escapeHtml(stripTags(c.metaDesc))}</p>` : '');
    const subCats = childrenOf(c.legacyCatId);
    const catProducts = productsIn(c.legacyCatId);
    const html = renderPage(template, {
      ...meta,
      canonicalUrl,
      jsonLd: breadcrumbLd(chainCrumbs(c.legacyCatId)),
      bodyHtml: `<main><h1>${escapeHtml(c.name)}</h1><div>${introHtml}</div>`
        + (subCats.length ? `<ul>${subCats.map((s) => `<li>${link(categorySeoPath(s), s.name)}</li>`).join('')}</ul>` : '')
        + (catProducts.length ? `<ul>${catProducts.map((p) => `<li>${link(productSeoPath(p), p.name)} – £${Number(priceOf(p) || 0).toFixed(2)}</li>`).join('')}</ul>` : '')
        + '</main>'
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
    const ogImage = imageUrl(p.image);
    // Availability is only stated where the shop tracks stock; otherwise it is left out (never guessed).
    let availability;
    if (p.purchasable === false || (p.useStockLevel && p.stockLevel <= 0)) availability = 'https://schema.org/OutOfStock';
    else if (p.useStockLevel && p.stockLevel > 0) availability = 'https://schema.org/InStock';
    const primaryCat = catByLegacyId.get(p.primaryLegacyCatId);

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
        ...(availability ? { availability } : {}),
        itemCondition: /used|second ?hand|refurb/i.test(`${p.bikeType || ''} ${primaryCat?.name || ''}`)
          ? 'https://schema.org/UsedCondition'
          : undefined,
        url: canonicalUrl,
        seller: { '@id': `${SITE_URL}/#store` }
      }
    };
    if (!jsonLd.offers.itemCondition) delete jsonLd.offers.itemCondition;
    const productCrumbs = breadcrumbLd([...(primaryCat ? chainCrumbs(primaryCat.legacyCatId) : []), { name: p.name, url: canonicalUrl }]);
    const descHtml = richHtml(p.description) || `<p>${escapeHtml(desc)}</p>`;

    const html = renderPage(template, {
      ...meta,
      canonicalUrl,
      ogImage,
      jsonLd: [jsonLd, productCrumbs],
      bodyHtml: `<main><h1>${escapeHtml(p.name)}</h1><p>Price: £${Number(finalPrice || 0).toFixed(2)}</p><div>${descHtml}</div>`
        + (catByLegacyId.get(p.primaryLegacyCatId) ? `<p>Category: ${link(categorySeoPath(catByLegacyId.get(p.primaryLegacyCatId)), catByLegacyId.get(p.primaryLegacyCatId).name)}</p>` : '')
        + `<p>Available at ${escapeHtml(BUSINESS.name)}, ${escapeHtml(BUSINESS.street)}, ${escapeHtml(BUSINESS.locality)} ${escapeHtml(BUSINESS.postcode)} · ${BUSINESS.phone}</p></main>`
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
    const docBody = `<div>${richHtml(d.content) || `<p>${escapeHtml(desc)}</p>`}</div>`;
    // Addresses that always lead to the page's current pictures (see /picture/doc in routes/store.js).
    const docPictures = d.legacyDocId
      ? [d.image || d.imageOne ? `${API_URL}/api/store/picture/doc/${d.legacyDocId}/1` : '', d.imageTwo ? `${API_URL}/api/store/picture/doc/${d.legacyDocId}/2` : ''].filter(Boolean)
      : [];

    if (d.legacyDocId) {
      const relPath = `info_${d.legacyDocId}.html`;
      const reviewsHtml = d.legacyDocId === REVIEWS_DOC_ID
        ? `<section><h2>Customer reviews of ${escapeHtml(BUSINESS.name)}</h2>`
          + `<p>Read what customers say about our used bicycles, new bikes and repair service, or leave your own review.</p>`
          + `<p><a href="${BUSINESS.googleMapsUrl}">Read our Google reviews</a> · <a href="${BUSINESS.googleReviewUrl}">Write a Google review</a></p></section>`
        : '';
      const html = renderPage(template, {
        title,
        description,
        keywords,
        canonicalUrl,
        preloadImages: docPictures,
        bodyHtml: `<main><h1>${escapeHtml(d.title)}</h1>${docBody}${reviewsHtml}</main>`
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
        preloadImages: docPictures,
        bodyHtml: `<main><h1>${escapeHtml(d.title)}</h1>${docBody}</main>`
      });
      fs.writeFileSync(path.join(pageDir, 'index.html'), html, 'utf8');
      if (!d.legacyDocId) sitemapUrls.push(`<url><loc>${canonicalUrl}</loc><changefreq>monthly</changefreq><priority>0.5</priority></url>`);
      count++;
    }
  }

  // Homepage -> home.html (served at "/" by .htaccess). index.html stays the empty app shell
  // for every other address, so those never look like a copy of the homepage.
  const topCats = cats.filter((c) => c.parentLegacyId === 0 && c.legacyCatId);
  const infoDocs = docs.filter((d) => d.legacyDocId);
  const homeIntro = 'Station Bicycles is the well reputed and trusted name in the field of bicycle repair and supply of '
    + 'second hand bicycles in Walthamstow London. We get second hand bicycles through auctions from various sources and '
    + 'provide complete service to these bicycles before sale. Station Bicycles also offers a vast range of accessories, '
    + 'including saddles, helmets, multi-tools, lights, bells, grips, pumps and locks.';
  const homeHtml = renderPage(template, {
    ...homeSeoMeta(),
    canonicalUrl: `${SITE_URL}/`,
    // Always the first banner set in the admin right now (see /picture/banner in routes/store.js).
    preloadImages: [`${API_URL}/api/store/picture/banner`],
    bodyHtml: `<main><h1>Welcome To ${escapeHtml(BUSINESS.name)}</h1><p>${escapeHtml(homeIntro)}</p>`
      + `<p>${escapeHtml(BUSINESS.summary)}</p>${visitUsHtml}`
      + `<section><h2>Products Offered</h2><ul>${topCats.map((c) => `<li>${link(categorySeoPath(c), c.name)}`
        + (childrenOf(c.legacyCatId).length ? `<ul>${childrenOf(c.legacyCatId).map((s) => `<li>${link(categorySeoPath(s), s.name)}</li>`).join('')}</ul>` : '')
        + '</li>').join('')}</ul></section>`
      + `<section><h2>Information</h2><ul>${infoDocs.map((d) => `<li>${link(docSeoPath(d), d.title)}</li>`).join('')}`
      + `<li>${link(FAQ_PATH, 'Frequently Asked Questions')}</li></ul></section></main>`
  });
  // The homepage carries the shop data it shows first (banners, menus), so the banner appears with the
  // page instead of after an API call. Prices and stock are left out: those always come fresh from the API,
  // which also replaces this copy a moment later (so a banner changed in the admin still shows).
  let homeSnapshot = '';
  try {
    const res = await fetch(`${API_URL}/api/store/home`, { signal: AbortSignal.timeout(30_000) });
    const body = res.ok ? await res.json() : null;
    if (body?.success && Array.isArray(body.banners)) {
      const { specialOffers, topSellers, ...shown } = body;
      homeSnapshot = `<script>window.__HOME_SNAPSHOT__ = ${JSON.stringify(shown).replace(/</g, '\\u003c')};</script>`;
    } else {
      console.warn(`Homepage data not added to home.html (API answered ${res.status}).`);
    }
  } catch (err) {
    console.warn(`Homepage data not added to home.html: ${err.message}`);
  }
  fs.writeFileSync(path.join(DIST_DIR, 'home.html'), homeSnapshot ? homeHtml.replace('</head>', `  ${homeSnapshot}\n  </head>`) : homeHtml, 'utf8');
  count++;

  // FAQ page -> faq/index.html (answers only from the shop's own pages; see frontend/src/data/faq.json).
  const faq = JSON.parse(fs.readFileSync(FAQ_FILE, 'utf8'));
  const faqUrl = `${SITE_URL}${FAQ_PATH}`;
  fs.mkdirSync(path.join(DIST_DIR, 'faq'), { recursive: true });
  fs.writeFileSync(path.join(DIST_DIR, 'faq', 'index.html'), renderPage(template, {
    title: faq.title,
    description: faq.description,
    keywords: '',
    canonicalUrl: faqUrl,
    jsonLd: [{
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      url: faqUrl,
      mainEntity: faq.items.map((it) => ({ '@type': 'Question', name: it.q, acceptedAnswer: { '@type': 'Answer', text: it.a } }))
    }, breadcrumbLd([{ name: 'Frequently Asked Questions', url: faqUrl }])],
    bodyHtml: `<main><h1>Frequently Asked Questions</h1>${faq.items.map((it) => `<section><h2>${escapeHtml(it.q)}</h2><p>${escapeHtml(it.a)}</p>`
      + (it.links?.length ? `<p>${it.links.map((l) => link(l.href, l.text)).join(' · ')}</p>` : '') + '</section>').join('')}</main>`
  }), 'utf8');
  sitemapUrls.push(`<url><loc>${faqUrl}</loc><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  count++;

  // llms.txt: a plain summary that AI assistants (ChatGPT, Claude, Gemini, Perplexity) can read directly.
  const llms = [
    `# ${BUSINESS.name}`,
    '',
    `> ${BUSINESS.summary}`,
    '',
    `Also known as: ${BUSINESS.alsoKnownAs.join(', ')}.`,
    `Address: ${BUSINESS.street}, ${BUSINESS.locality} ${BUSINESS.postcode}, United Kingdom. ${BUSINESS.directions}`,
    `Phone: ${BUSINESS.phone} · WhatsApp: ${BUSINESS.whatsapp} · Email: ${BUSINESS.email}`,
    `Opening hours: ${BUSINESS.hours.map(([d, h]) => `${d} ${h}`).join('; ')}.`,
    `Parking: ${BUSINESS.parking}`,
    `Google Maps and reviews: ${BUSINESS.googleMapsUrl}`,
    '',
    '## Frequently asked questions',
    ...faq.items.flatMap((it) => [`### ${it.q}`, it.a, '']),
    `Full FAQ: ${faqUrl}`,
    '',
    '## Shop categories',
    ...topCats.map((c) => `- [${c.name}](${absolute(categorySeoPath(c))})`),
    '',
    '## Information pages',
    ...infoDocs.map((d) => `- [${d.title}](${absolute(docSeoPath(d))})`),
    '',
    `## Sitemap`,
    `- ${SITE_URL}/sitemap.xml`,
    ''
  ].join('\n');
  fs.writeFileSync(path.join(DIST_DIR, 'llms.txt'), llms, 'utf8');

  // 301 redirects for old pages Google indexed that are not in the database, unless the page exists again.
  const htaccessPath = path.join(DIST_DIR, '.htaccess');
  // Old image URLs redirect to the API this build talks to (staging-api for staging, api for production).
  if (fs.existsSync(htaccessPath) && API_URL !== 'https://api.stationbicycles.co.uk') {
    const text = fs.readFileSync(htaccessPath, 'utf8');
    fs.writeFileSync(htaccessPath, text.split('https://api.stationbicycles.co.uk/$1/$2').join(`${API_URL}/$1/$2`), 'utf8');
  }
  if (fs.existsSync(htaccessPath) && fs.existsSync(REDIRECTS_FILE)) {
    const existing = {
      cat: new Set(cats.map((c) => c.legacyCatId)),
      prod: new Set(prods.map((p) => p.legacyProductId)),
      info: new Set(docs.map((d) => d.legacyDocId))
    };
    const redirects = JSON.parse(fs.readFileSync(REDIRECTS_FILE, 'utf8')).filter((r) => !existing[r.type].has(r.id));
    const rules = redirects.map((r) => `  RewriteRule ^(?:.*/)?${r.type}_${r.id}\\.(?:html|php)$ ${r.to} [R=301,L,NC]`);
    // Normalise line endings first: git on Windows may check the file out with CRLF, and a search for
    // "\n\n" would then fail and cut off every rule after the redirect block.
    const original = fs.readFileSync(htaccessPath, 'utf8').replace(/\r\n/g, '\n');
    let htaccess = original;
    const start = htaccess.indexOf(REDIRECT_MARKER);
    if (start !== -1) {
      const headerEnd = htaccess.indexOf('\n', htaccess.indexOf('\n', start) + 1);
      const blockEnd = htaccess.indexOf('\n\n', start);
      if (headerEnd === -1 || blockEnd === -1) {
        throw new Error('.htaccess: LEGACY-REDIRECTS block has no blank line after it; not modified.');
      }
      const header = htaccess.slice(start, headerEnd);
      htaccess = `${htaccess.slice(0, start)}${header}\n${rules.join('\n')}${htaccess.slice(blockEnd)}`;
      // Safety: every rule after the redirect block must survive.
      if (!htaccess.endsWith(original.slice(blockEnd)) || !htaccess.includes('RewriteRule ^ - [R=404,L]')) {
        throw new Error('.htaccess: redirect insertion would truncate the file; not modified.');
      }
      fs.writeFileSync(htaccessPath, htaccess, 'utf8');
    }
    console.log(`Added ${rules.length} redirects for old pages that no longer exist.`);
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
