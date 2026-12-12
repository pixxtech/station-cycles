// WhatsApp notifications through Meta's official WhatsApp Business Platform (Cloud API).
// Same pattern as the notification emails: queue once, send in the background, retry with back-off.
// A WhatsApp problem never stops a booking or order, and the emails are sent as before.
//
// Settings (backend/.env):
//   WHATSAPP_TOKEN            access token of the Meta system user (secret)
//   WHATSAPP_PHONE_NUMBER_ID  "Phone number ID" from WhatsApp Manager > API setup
//   WHATSAPP_SHOP_NUMBER      the boss's WhatsApp number that receives new bookings/orders (e.g. 447...)
//   WHATSAPP_REDIRECT_TO      staging/development: EVERY message goes to this test number instead
//   WHATSAPP_API_VERSION      Graph API version, default v23.0
// Without token and phone number ID, a number linked by QR code (services/whatsappLink.js) is used instead.
// With neither, nothing is sent: messages are kept as "preview" for the admin log.
// Outside production every message goes to WHATSAPP_REDIRECT_TO, or (QR link) to the linked number itself.
import WhatsAppOutbox from '../models/WhatsAppOutbox.js';
import StoreSettings from '../models/StoreSettings.js';
import { resolveAppEnv } from '../config/appEnv.js';
import { buildWhatsApp } from './whatsappTemplates.js';
import { MAX_ATTEMPTS, RETRY_DELAYS_MS } from './notifications.js';
import { linkReady, linkedNumber, sendLinkedText, startWhatsAppLink } from './whatsappLink.js';

const STUCK_AFTER_MS = 10 * 60e3;

// A phone number as WhatsApp wants it: country code and number, digits only. UK numbers written the
// local way (07…) become 447…. Returns '' when it cannot be a phone number.
export function whatsappNumber(phone) {
  let s = String(phone || '').trim();
  const plus = s.startsWith('+');
  s = s.replace(/\D/g, '');
  if (!plus && s.startsWith('00')) s = s.slice(2);
  else if (!plus && /^0\d{10}$/.test(s)) s = `44${s.slice(1)}`;
  if (s.startsWith('440')) s = `44${s.slice(3)}`; // "+44 (0)7…"
  return /^[1-9]\d{7,14}$/.test(s) ? s : '';
}

export function maskNumber(n) {
  const s = String(n || '');
  return s.length > 6 ? `${s.slice(0, 4)}•••${s.slice(-3)}` : s;
}

// link: { ready, number } of the QR-linked device; only the server's own state is used outside tests.
export function resolveWhatsApp(env = process.env, link = { ready: linkReady(), number: linkedNumber() }) {
  const { appEnv } = resolveAppEnv(env);
  const cloud = Boolean((env.WHATSAPP_TOKEN || '').trim() && (env.WHATSAPP_PHONE_NUMBER_ID || '').trim());
  let provider = 'none';
  if (cloud) provider = 'cloud';
  else if (link.ready) provider = 'qr';
  const connected = provider !== 'none';
  const ownNumber = provider === 'qr' ? whatsappNumber(link.number) : '';
  const redirectTo = whatsappNumber(env.WHATSAPP_REDIRECT_TO) || ownNumber;
  // With a QR link and no shop number set, new bookings/orders go to the linked number itself.
  const shopNumber = whatsappNumber(env.WHATSAPP_SHOP_NUMBER) || ownNumber;
  let mode;
  if (!connected) mode = 'preview';
  else if (appEnv === 'production') mode = 'live';
  else if (redirectTo) mode = 'redirect';
  else mode = 'preview';
  return { appEnv, mode, provider, connected, shopNumber, redirectTo: mode === 'redirect' ? redirectTo : '' };
}

const log = (event, fields) => console.log(`[whatsapp] ${event} ${Object.entries(fields).map(([k, v]) => `${k}=${v}`).join(' ')}`);

// Never put the token or server details in the stored error.
export function safeWhatsAppError(err) {
  const code = err?.code || err?.status || 'ERROR';
  const message = String(err?.message || err).replace(/Bearer\s+\S+/gi, 'Bearer [hidden]').replace(/\s+/g, ' ').slice(0, 300);
  return `${code}: ${message}`;
}

async function enqueue(entries) {
  const { mode } = resolveWhatsApp();
  let queued = 0;
  for (const e of entries) {
    try {
      await WhatsAppOutbox.create({ ...e, status: mode === 'preview' ? 'preview' : 'pending' });
      queued += 1;
      log(mode === 'preview' ? 'kept-as-preview' : 'queued', { kind: e.kind, ref: e.reference, to: maskNumber(e.to) });
    } catch (err) {
      if (err?.code === 11000) log('duplicate-skipped', { kind: e.kind, ref: e.reference });
      else throw err;
    }
  }
  if (queued && mode !== 'preview') kickWhatsApp();
  return queued;
}

// Which messages a booking or order gets: the shop always (when its number is set), the customer only
// when they ticked "send me a WhatsApp confirmation" and gave a usable number.
export function whatsappEntries(type, doc, { shopNumber } = resolveWhatsApp()) {
  const prefix = type === 'booking' ? 'booking' : 'order';
  const refType = type === 'booking' ? 'ServiceBooking' : 'Order';
  const reference = type === 'booking' ? (doc.preferredDate || doc.servicePackage || 'booking') : doc.orderNumber;
  const customerPhone = whatsappNumber(type === 'booking' ? doc.phone : doc.customer?.phone);
  const base = { refType, refId: doc._id, reference };
  const out = [];
  if (shopNumber) out.push({ ...base, key: `${prefix}:${doc._id}:shop`, kind: `${prefix}-shop`, to: shopNumber, ...buildWhatsApp(`${prefix}-shop`, doc) });
  if (doc.whatsappOptIn === true && customerPhone) {
    out.push({ ...base, key: `${prefix}:${doc._id}:customer`, kind: `${prefix}-customer`, to: customerPhone, ...buildWhatsApp(`${prefix}-customer`, doc) });
  }
  return out;
}

export const queueBookingWhatsApp = (booking) => enqueue(whatsappEntries('booking', booking));
export const queueOrderWhatsApp = (order) => enqueue(whatsappEntries('order', order));

// One template message through the Cloud API. Errors carry `permanent` when trying again cannot help.
export async function sendTemplate({ to, template, language, params }, { env = process.env, fetchImpl = fetch } = {}) {
  const version = (env.WHATSAPP_API_VERSION || 'v23.0').trim();
  const url = `https://graph.facebook.com/${version}/${encodeURIComponent(env.WHATSAPP_PHONE_NUMBER_ID.trim())}/messages`;
  const body = {
    messaging_product: 'whatsapp',
    to,
    type: 'template',
    template: {
      name: template,
      language: { code: language || 'en_GB' },
      components: params.length ? [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] : []
    }
  };
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN.trim()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.error) {
    const e = new Error(data?.error?.error_user_msg || data?.error?.message || `HTTP ${res.status}`);
    e.code = data?.error?.code || res.status;
    // 4xx (bad template, bad number, bad token) will not fix itself; 429 and 5xx are worth another try.
    e.permanent = res.status >= 400 && res.status < 500 && res.status !== 429;
    throw e;
  }
  return { id: data?.messages?.[0]?.id || '' };
}

async function claimNext(now) {
  return WhatsAppOutbox.findOneAndUpdate(
    {
      $or: [
        { status: { $in: ['pending', 'failed'] }, nextAttemptAt: { $lte: now } },
        { status: 'sending', lockedAt: { $lte: new Date(now.getTime() - STUCK_AFTER_MS) } }
      ]
    },
    { $set: { status: 'sending', lockedAt: now }, $inc: { attempts: 1 } },
    { sort: { nextAttemptAt: 1 }, new: true }
  );
}

// Staging test numbers (Admin > WhatsApp Log): cleaned, unique, at most 10.
export function cleanTestNumbers(input) {
  const list = Array.isArray(input) ? input : String(input || '').split(/[,;\n]+/);
  return [...new Set(list.map(whatsappNumber).filter(Boolean))].slice(0, 10);
}

// Where one message really goes: in production its own number; on staging the test number, unless the
// recipient is on the test-numbers list.
export function deliveryNumber(to, { mode, redirectTo, testNumbers = [], sendToAll = false }) {
  if (mode !== 'redirect' || sendToAll) return to;
  return testNumbers.includes(to) ? to : redirectTo;
}

async function loadTestSettings() {
  const s = await StoreSettings.findOne({ key: 'default' }).select('whatsappTestNumbers whatsappSendToAll').lean();
  return { testNumbers: cleanTestNumbers(s?.whatsappTestNumbers || []), sendToAll: s?.whatsappSendToAll === true };
}

// Cloud API sends the approved template; a QR-linked number sends the same text as a normal message.
function sendFor(provider) {
  if (provider === 'qr') return (job, to) => sendLinkedText(to, job.preview);
  return (job, to, env) => sendTemplate({ to, template: job.template, language: job.language, params: job.params }, { env });
}

export async function processWhatsApp({ now = new Date(), send, limit = 20, env = process.env } = {}) {
  const result = { sent: 0, failed: 0, dead: 0 };
  const { mode, redirectTo, provider } = resolveWhatsApp(env);
  const deliver = send || sendFor(provider);
  const { testNumbers, sendToAll } = mode === 'redirect' ? await loadTestSettings() : { testNumbers: [], sendToAll: false };
  if (mode === 'preview') return result;
  for (let i = 0; i < limit; i += 1) {
    const job = await claimNext(now);
    if (!job) break;
    const to = deliveryNumber(job.to, { mode, redirectTo, testNumbers, sendToAll });
    const redirected = to !== job.to;
    try {
      const info = await deliver(job, to, env);
      await WhatsAppOutbox.updateOne({ _id: job._id }, {
        $set: { status: 'sent', sentAt: new Date(), lockedAt: null, lastError: '', waMessageId: info?.id || '', deliveredTo: maskNumber(to), redirected }
      });
      result.sent += 1;
      log('sent', { kind: job.kind, ref: job.reference, to: maskNumber(to), attempt: job.attempts, redirected });
    } catch (err) {
      const giveUp = err?.permanent || job.attempts >= MAX_ATTEMPTS;
      const delay = RETRY_DELAYS_MS[Math.min(job.attempts - 1, RETRY_DELAYS_MS.length - 1)];
      await WhatsAppOutbox.updateOne({ _id: job._id }, {
        $set: { status: giveUp ? 'dead' : 'failed', lockedAt: null, lastError: safeWhatsAppError(err), nextAttemptAt: new Date(now.getTime() + delay) }
      });
      result[giveUp ? 'dead' : 'failed'] += 1;
      log(giveUp ? 'gave-up' : 'failed', { kind: job.kind, ref: job.reference, attempt: job.attempts, error: JSON.stringify(safeWhatsAppError(err)) });
    }
  }
  return result;
}

let timer = null;
let running = false;
let again = false;

export function kickWhatsApp() {
  if (running) { again = true; return; }
  running = true;
  setImmediate(async () => {
    try {
      do { again = false; await processWhatsApp(); } while (again);
    } catch (err) {
      console.error('[whatsapp] worker error', safeWhatsAppError(err));
    } finally {
      running = false;
    }
  });
}

export function startWhatsAppWorker(intervalMs = 60e3) {
  if (timer) return;
  const { appEnv, mode, shopNumber, redirectTo } = resolveWhatsApp();
  log('worker-start', { appEnv, mode, shop: maskNumber(shopNumber) || '(not set)', redirect: maskNumber(redirectTo) || '-' });
  // A number linked earlier by QR code reconnects by itself; the queue is checked again once it is up.
  startWhatsAppLink().then(() => kickWhatsApp()).catch(() => {});
  timer = setInterval(kickWhatsApp, intervalMs);
  timer.unref();
  kickWhatsApp();
}
