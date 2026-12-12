import mongoose from 'mongoose';

// Every WhatsApp notification is written here first, then sent by the WhatsApp worker (services/whatsapp.js).
// The unique `key` (e.g. "booking:<id>:customer") makes each message exist once, however often it is queued.
// "preview" means WhatsApp is not connected yet: the message is kept to show what would have been sent.
const whatsAppOutboxSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  kind: { type: String, required: true, enum: ['order-shop', 'order-customer', 'booking-shop', 'booking-customer'] },
  refType: { type: String, required: true },
  refId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  reference: { type: String, default: '' },
  to: { type: String, required: true },
  template: { type: String, required: true },
  language: { type: String, default: 'en_GB' },
  params: { type: [String], default: [] },
  preview: { type: String, default: '' },
  status: { type: String, enum: ['preview', 'pending', 'sending', 'sent', 'failed', 'dead'], default: 'pending', index: true },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: { type: Date, default: () => new Date(), index: true },
  lockedAt: { type: Date, default: null },
  lastError: { type: String, default: '' },
  sentAt: { type: Date, default: null },
  waMessageId: { type: String, default: '' },
  deliveredTo: { type: String, default: '' },
  redirected: { type: Boolean, default: false }
}, { timestamps: true });

export default mongoose.model('WhatsAppOutbox', whatsAppOutboxSchema);
