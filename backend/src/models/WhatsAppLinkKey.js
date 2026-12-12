import mongoose from 'mongoose';

// The WhatsApp login of the QR-linked device (services/whatsappLink.js): the "creds" record and the
// encryption keys WhatsApp hands out. Whoever has these can send messages as the linked number, so they
// stay in the database only, are never returned by any route, and are deleted when the device is unlinked.
const whatsAppLinkKeySchema = new mongoose.Schema({
  _id: { type: String },
  type: { type: String, index: true },
  value: { type: String, required: true }
}, { timestamps: true, versionKey: false });

export default mongoose.model('WhatsAppLinkKey', whatsAppLinkKeySchema);
