/**
 * Public URLs. Categories, products and info pages keep the exact URLs of the
 * old CubeCart PHP site (the API returns them as `seoPath`), so Google's
 * indexed links and rankings carry over.
 */
export const SITE_URL = (import.meta.env.VITE_PUBLIC_SITE_URL || 'https://stationbicycles.co.uk').replace(/\/$/, '');

export function catHref(cat) {
  if (!cat) return '/';
  if (cat.seoPath) return cat.seoPath;
  if (cat.legacyCatId) return `/cat_${cat.legacyCatId}.html`;
  return `/category/${cat.slug || cat._id}`;
}

export function prodHref(prod) {
  if (!prod) return '/';
  if (prod.seoPath) return prod.seoPath;
  if (prod.legacyProductId) return `/prod_${prod.legacyProductId}.html`;
  return `/product/${prod.slug || prod._id}`;
}

export function docHref(doc) {
  if (!doc) return '/';
  if (doc.seoPath) return doc.seoPath;
  if (doc.legacyDocId) return `/info_${doc.legacyDocId}.html`;
  return `/page/${doc.slug}`;
}

/** Old site's menu/footer link targets (fixed legacy URLs). */
export const LEGACY_LINKS = {
  contactUs: '/index.php?_a=contactus&docId=1&content=7',
  giftVoucher: '/index.php?_a=giftCert',
  specialOffers: '/special-offers/cat_44.php',
  cycleHire: '/cycle-hire/info_2.php',
  termsOfUse: '/terms-of-use/info_3.php',
  privacySecurity: '/privacy-security/info_4.php',
  aboutUs: '/about-us/info_5.php',
  returnPolicy: '/return-policy/info_6.php',
  jobs: '/jobs/info_7.php',
  usedBicycles: '/used-bicycles/info_8.php',
  repairServices: '/repair-/-services/info_9.php',
  cashForBikes: '/cash-for-bikes/info_10.php',
  cycleScheme: '/cycle-scheme/info_11.php',
  deliveryInformation: '/delivery-information/info_12.php',
  help: '/help/info_13.php',
  newsArticles: '/news-articles/info_106.php',
  videos: '/videos/info_107.php',
  customerReviews: '/customer-reviews/info_108.php',
  bikeSizingGuide: '/bike-sizing-guide/info_109.php',
  bookAService: '/book-a-service/info_112.php',
  cycleSecurityPledge: '/cycle-security-pledge/info_113.php'
};
