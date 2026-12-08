/**
 * Public URLs. Categories, products and info pages keep the exact URLs of the
 * old CubeCart PHP site (the API returns them as `seoPath`), so Google's
 * indexed links and rankings carry over.
 */
export const SITE_URL = (import.meta.env.VITE_PUBLIC_SITE_URL || 'https://www.stationbicycles.co.uk').replace(/\/$/, '');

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

/** Old site menu/footer link targets: the exact Station Bicycles URLs (.html). */
export const LEGACY_LINKS = {
  contactUs: '/index.php?_a=contactus&docId=1&content=7',
  giftVoucher: '/index.php?_a=giftCert',
  siteMap: '/index.php?_a=viewmap',
  specialOffers: '/special-offers/cat_44.html',
  cycleHire: '/cycle-hire/info_2.html',
  termsOfUse: '/terms-of-use/info_3.html',
  privacySecurity: '/privacy-security/info_4.html',
  aboutUs: '/about-us/info_5.html',
  returnPolicy: '/return-policy/info_6.html',
  jobs: '/jobs/info_7.html',
  usedBicycles: '/used-bicycles/info_8.html',
  repairServices: '/repair-/-services/info_9.html',
  cashForBikes: '/cash-for-bikes/info_10.html',
  cycleScheme: '/cycle-scheme/info_11.html',
  deliveryInformation: '/delivery-information/info_12.html',
  help: '/help/info_13.html',
  newsArticles: '/news-articles/info_108.html',
  videos: '/videos/info_109.html',
  secondhandWalthamstow: '/secondhand-bicycles-in-walthamstow/info_110.html',
  customerReviews: '/customer-review/info_112.html',
  bikeSizingGuide: '/bike-sizing-guide/info_113.html',
  cycleSecurityPledge: '/cycle-security-pledge/info_114.html'
};

/** Google Business Profile: map listing (shows reviews) and the "write a review" link. */
export const GOOGLE_MAPS_URL = 'https://goo.gl/maps/r1MeaehDUwz';
export const GOOGLE_REVIEW_URL = import.meta.env.VITE_GOOGLE_REVIEW_URL || GOOGLE_MAPS_URL;
