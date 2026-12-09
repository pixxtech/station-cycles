import mongoose from 'mongoose';

// Every notification email is written here first, then sent by the outbox worker.
// The unique `key` (e.g. "order:<id>:shop") makes each email exist once, however often it is queued.
const emailOutboxSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  kind: { type: String, required: true, enum: ['order-shop', 'order-customer', 'contact-shop', 'booking-shop', 'booking-customer'] },
  refType: { type: String, required: true },
  refId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  reference: { type: String, default: '' },
  to: { type: String, required: true },
  replyTo: { type: String, default: '' },
  subject: { type: String, required: true },
  text: { type: String, required: true },
  html: { type: String, default: '' },
  status: { type: String, enum: ['pending', 'sending', 'sent', 'failed', 'dead'], default: 'pending', index: true },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: () => new Date(), index: true },
  lockedAt: { type: Date, default: null },
  lastError: { type: String, default: '' },
  sentAt: { type: Date, default: null },
  messageId: { type: String, default: '' },
  deliveredTo: { type: String, default: '' },
  redirected: { type: Boolean, default: false }
}, { timestamps: true });

export default mongoose.model('EmailOutbox', emailOutboxSchema);
