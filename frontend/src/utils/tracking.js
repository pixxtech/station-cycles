/**
 * Marketing and analytics tags, carried over from the old PHP site without adding new IDs.
 *
 * Existing configuration found on the old site (see docs/migration-audit/tracking-inventory.md):
 *   - Google Tag Manager GTM-W3N8K7T (the published container currently holds no tags)
 *   - Google Ads AW-1027098777, "Website sale" conversion label cnedCPDI7oAYEJmR4ekD
 *   - Meta (Facebook) Pixel 881807249456041, PageView
 *   - Universal Analytics UA-53700635-1 / UA-97015441-1: retired by Google in 2023, NOT carried over
 * A GA4 measurement ID is supported (VITE_GA4_ID) but none exists yet, so none is set.
 *
 * Rules:
 *   - Each ID is loaded once. Page views are sent once per page (initial load and each in-app navigation).
 *   - The Ads sale conversion fires only on a real order confirmation, once per order number, with the
 *     order value. (The old site fired it on every page view with an empty transaction ID.)
 *   - Nothing that sets cookies loads until the visitor accepts cookies (UK PECR / GDPR), using
 *     Google Consent Mode v2 defaults of "denied".
 *   - Only on the live hostnames (VITE_TRACKING_HOSTS). Elsewhere (staging, local) the calls are
 *     recorded in window.__trackingLog and the console, but no third-party script is loaded and no data
 *     is sent, so testing never pollutes the live Google Ads or Meta accounts.
 */

const env = import.meta.env;
const clean = (v) => (typeof v === 'string' ? v.trim() : '');

export const TRACKING = {
  gtmId: clean(env.VITE_GTM_ID),
  ga4Id: clean(env.VITE_GA4_ID),
  adsId: clean(env.VITE_GOOGLE_ADS_ID),
  adsSaleLabel: clean(env.VITE_GOOGLE_ADS_SALE_LABEL),
  pixelId: clean(env.VITE_FB_PIXEL_ID),
  hosts: clean(env.VITE_TRACKING_HOSTS)
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
};

const CONSENT_KEY = 'sb_cookie_consent_v1';
const SENT_ORDERS_KEY = 'sb_ads_orders_sent';

const isBrowser = typeof window !== 'undefined';
export const isLiveHost = () => isBrowser && TRACKING.hosts.includes(window.location.hostname.toLowerCase());
export const hasAnyTag = () => Boolean(TRACKING.gtmId || TRACKING.ga4Id || TRACKING.adsId || TRACKING.pixelId);

function log(kind, detail) {
  if (!isBrowser) return;
  window.__trackingLog = window.__trackingLog || [];
  window.__trackingLog.push({ kind, detail, live: isLiveHost(), at: Date.now() });
  if (!isLiveHost()) console.info('[tracking dry-run]', kind, detail);
}

export function getConsent() {
  try {
    return localStorage.getItem(CONSENT_KEY); // 'granted' | 'denied' | null
  } catch {
    return null;
  }
}

function loadScript(src) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

let googleReady = false;
let pixelReady = false;

function gtag() {
  // eslint-disable-next-line prefer-rest-params
  window.dataLayer.push(arguments);
}

function initGoogle() {
  if (googleReady || !(TRACKING.gtmId || TRACKING.ga4Id || TRACKING.adsId)) return;
  googleReady = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || gtag;
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied'
  });
  window.gtag('consent', 'update', {
    ad_storage: 'granted',
    ad_user_data: 'granted',
    ad_personalization: 'granted',
    analytics_storage: 'granted'
  });
  window.gtag('js', new Date());
  // Page views are sent by trackPageView, so automatic ones are off (no double counting in the SPA).
  if (TRACKING.adsId) window.gtag('config', TRACKING.adsId, { send_page_view: false });
  if (TRACKING.ga4Id) window.gtag('config', TRACKING.ga4Id, { send_page_view: false });
  log('google:init', { ads: TRACKING.adsId, ga4: TRACKING.ga4Id || null, gtm: TRACKING.gtmId || null });

  if (!isLiveHost()) return;
  const firstId = TRACKING.adsId || TRACKING.ga4Id;
  if (firstId) loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(firstId)}`);
  if (TRACKING.gtmId) {
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    loadScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(TRACKING.gtmId)}`);
  }
}

function initPixel() {
  if (pixelReady || !TRACKING.pixelId) return;
  pixelReady = true;
  log('pixel:init', { id: TRACKING.pixelId });
  if (!isLiveHost()) return;
  /* Meta's standard base code, without the automatic PageView (sent by trackPageView). */
  /* eslint-disable */
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
  n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
  document,'script','https://connect.facebook.net/en_US/fbevents.js');
  /* eslint-enable */
  window.fbq('init', TRACKING.pixelId);
}

let lastPath = null;
let pendingPageView = null;

function sendPageView(path) {
  if (getConsent() !== 'granted' || path === lastPath) return;
  lastPath = path;
  const params = { page_location: window.location.href, page_path: path, page_title: document.title };
  if (TRACKING.adsId) {
    if (isLiveHost()) window.gtag('event', 'page_view', { ...params, send_to: TRACKING.adsId });
    log('google-ads:page_view', params);
  }
  if (TRACKING.ga4Id) {
    if (isLiveHost()) window.gtag('event', 'page_view', { ...params, send_to: TRACKING.ga4Id });
    log('ga4:page_view', params);
  }
  if (TRACKING.pixelId) {
    if (isLiveHost()) window.fbq('track', 'PageView');
    log('pixel:PageView', { path });
  }
}

/** Called on every route change. Waits briefly so the page has set its own title. */
export function trackPageView(path) {
  if (!isBrowser || !hasAnyTag()) return;
  clearTimeout(pendingPageView);
  pendingPageView = setTimeout(() => sendPageView(path), 400);
}

/** Google Ads "Website sale" conversion: once per real order, with its value. */
export function trackPurchase(order) {
  if (!isBrowser || !order || !TRACKING.adsId || !TRACKING.adsSaleLabel) return;
  if (getConsent() !== 'granted') return;
  const transactionId = String(order.orderNumber || order._id || '');
  if (!transactionId) return;
  let sent = [];
  try {
    sent = JSON.parse(localStorage.getItem(SENT_ORDERS_KEY) || '[]');
  } catch {
    sent = [];
  }
  if (sent.includes(transactionId)) return;
  const params = {
    send_to: `${TRACKING.adsId}/${TRACKING.adsSaleLabel}`,
    value: Number(order.total) || 0,
    currency: 'GBP',
    transaction_id: transactionId
  };
  if (isLiveHost()) window.gtag('event', 'conversion', params);
  log('google-ads:conversion(Website sale)', params);
  try {
    localStorage.setItem(SENT_ORDERS_KEY, JSON.stringify([...sent, transactionId].slice(-50)));
  } catch {
    /* storage unavailable: Google Ads also de-duplicates by transaction_id */
  }
}

function startTags() {
  initGoogle();
  initPixel();
  if (lastPath === null) sendPageView(window.location.pathname + window.location.search);
}

/** Visitor's cookie choice from the banner. */
export function setConsent(choice) {
  try {
    localStorage.setItem(CONSENT_KEY, choice);
  } catch {
    /* ignore */
  }
  log('consent', choice);
  if (choice === 'granted') startTags();
  window.dispatchEvent(new Event('sb-consent-change'));
}

/** Run once at start-up: tags only start if the visitor already accepted cookies. */
export function initTracking() {
  if (!isBrowser || !hasAnyTag()) return;
  log('tracking:mode', { live: isLiveHost(), hostname: window.location.hostname, consent: getConsent() });
  if (getConsent() === 'granted') startTags();
}
