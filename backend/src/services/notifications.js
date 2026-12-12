// Notification emails: queue once, send in the background, retry with back-off.
import EmailOutbox from '../models/EmailOutbox.js';
import StoreSettings from '../models/StoreSettings.js';
import { BUSINESS } from '../config/business.js';
import { resolveAppEnv } from '../config/appEnv.js';
import { deliver } from './email.js';
import { maskEmail } from '../utils/emailAddress.js';
import { orderShopEmail, orderCustomerEmail, contactShopEmail, bookingShopEmail, bookingCustomerEmail } from './emailTemplates.js';

export const MAX_ATTEMPTS = 6;
// Wait after attempt n fails: 1 min, 5 min, 15 min, 1 h, 4 h. After attempt 6 the email is "dead".
export const RETRY_DELAYS_MS = [60e3, 5 * 60e3, 15 * 60e3, 60 * 60e3, 4 * 60 * 60e3];
const STUCK_AFTER_MS = 10 * 60e3;

const log = (event, fields) => console.log(`[email] ${event} ${Object.entries(fields).map(([k, v]) => `${k}=${v}`).join(' ')}`);

export function shopNotifyAddress() {
  return (process.env.SHOP_NOTIFY_EMAIL || BUSINESS.email).trim();
}

// Never put server details or credentials in the stored error.
export function safeError(err) {
  const code = err?.code || err?.responseCode || 'ERROR';
  const message = String(err?.response || err?.message || err).replace(/\s+/g, ' ').slice(0, 300);
  return `${code}: ${message}`;
}

async function enqueue(entries) {
  let queued = 0;
  for (const e of entries) {
    try {
      await EmailOutbox.create(e);
      queued += 1;
      log('queued', { kind: e.kind, ref: e.reference, to: maskEmail(e.to) });
    } catch (err) {
      if (err?.code === 11000) {
        log('duplicate-skipped', { kind: e.kind, ref: e.reference });
      } else {
        throw err;
      }
    }
  }
  if (queued) kickOutbox();
  return queued;
}

export function queueOrderEmails(order) {
  const base = { refType: 'Order', refId: order._id, reference: order.orderNumber };
  return enqueue([
    { ...base, key: `order:${order._id}:shop`, kind: 'order-shop', to: shopNotifyAddress(), ...orderShopEmail(order) },
    { ...base, key: `order:${order._id}:customer`, kind: 'order-customer', to: order.customer.email, ...orderCustomerEmail(order) }
  ]);
}

export function queueContactEmail(msg) {
  return enqueue([{ key: `contact:${msg._id}:shop`, kind: 'contact-shop', refType: 'ContactMessage', refId: msg._id, reference: msg.subject || 'contact', to: shopNotifyAddress(), ...contactShopEmail(msg) }]);
}

export function queueBookingEmail(booking) {
  return enqueue([{ key: `booking:${booking._id}:shop`, kind: 'booking-shop', refType: 'ServiceBooking', refId: booking._id, reference: booking.servicePackage || 'booking', to: shopNotifyAddress(), ...bookingShopEmail(booking) },
    { key: `booking:${booking._id}:customer`, kind: 'booking-customer', refType: 'ServiceBooking', refId: booking._id, reference: booking.servicePackage || 'booking', to: booking.email, ...bookingCustomerEmail(booking) }]);
}

// Claim one due email atomically, so two workers (or two server processes) never send the same one.
async function claimNext(now) {
  return EmailOutbox.findOneAndUpdate(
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

export async function processOutbox({ now = new Date(), send = deliver, limit = 20 } = {}) {
  const result = { sent: 0, failed: 0, dead: 0 };
  const { emailMode } = resolveAppEnv();
  if (emailMode === 'disabled' && send === deliver) return result;
  // Test website: the admin can switch emails to their real recipients (Admin > Email Log).
  let sendToAll = false;
  if (emailMode === 'redirect') {
    const s = await StoreSettings.findOne({ key: 'default' }).select('emailSendToAll').lean().catch(() => null);
    sendToAll = s?.emailSendToAll === true;
  }
  for (let i = 0; i < limit; i += 1) {
    const job = await claimNext(now);
    if (!job) break;
    try {
      const info = await send({ to: job.to, subject: job.subject, text: job.text, html: job.html, replyTo: job.replyTo, sendToAll });
      await EmailOutbox.updateOne({ _id: job._id }, {
        $set: { status: 'sent', sentAt: new Date(), lockedAt: null, lastError: '', messageId: info?.messageId || '', deliveredTo: maskEmail(info?.deliveredTo || job.to), redirected: Boolean(info?.redirected) }
      });
      result.sent += 1;
      log('sent', { kind: job.kind, ref: job.reference, to: maskEmail(info?.deliveredTo || job.to), attempt: job.attempts, redirected: Boolean(info?.redirected) });
    } catch (err) {
      const giveUp = err?.permanent || job.attempts >= MAX_ATTEMPTS;
      const delay = RETRY_DELAYS_MS[Math.min(job.attempts - 1, RETRY_DELAYS_MS.length - 1)];
      await EmailOutbox.updateOne({ _id: job._id }, {
        $set: { status: giveUp ? 'dead' : 'failed', lockedAt: null, lastError: safeError(err), nextAttemptAt: new Date(now.getTime() + delay) }
      });
      result[giveUp ? 'dead' : 'failed'] += 1;
      log(giveUp ? 'gave-up' : 'failed', { kind: job.kind, ref: job.reference, attempt: job.attempts, error: JSON.stringify(safeError(err)) });
    }
  }
  return result;
}

// In-process background worker.
let timer = null;
let running = false;
let again = false;

export function kickOutbox() {
  if (running) { again = true; return; }
  running = true;
  setImmediate(async () => {
    try {
      do { again = false; await processOutbox(); } while (again);
    } catch (err) {
      console.error('[email] worker error', safeError(err));
    } finally {
      running = false;
    }
  });
}

export function startOutboxWorker(intervalMs = 60e3) {
  if (timer) return;
  const { appEnv, emailMode } = resolveAppEnv();
  log('worker-start', { appEnv, mode: emailMode, shop: maskEmail(shopNotifyAddress()) });
  if (emailMode === 'disabled') console.warn('[email] sending disabled: emails stay queued until APP_ENV (and EMAIL_REDIRECT_TO outside production) is set.');
  timer = setInterval(kickOutbox, intervalMs);
  timer.unref();
  kickOutbox();
}
