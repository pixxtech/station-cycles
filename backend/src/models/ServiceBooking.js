import mongoose from 'mongoose';
import { SERVICE_PACKAGES, LEGACY_PACKAGES } from '../utils/bookingRules.js';

const serviceBookingSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  bikeModel: { type: String, default: '' },
  servicePackage: {
    type: String,
    enum: [...SERVICE_PACKAGES.map((p) => p.name), ...LEGACY_PACKAGES],
    default: SERVICE_PACKAGES[0].name
  },
  // Text shown to staff, e.g. "Thu 10 Dec 2026, 09:30". Older bookings only have this.
  preferredDate: { type: String, default: '' },
  // The booked slot in shop (London) time. slotKey is "YYYY-MM-DD HH:MM" while the booking holds the slot
  // and is removed when it is cancelled; its unique index stops two bookings taking the same slot.
  bookingDate: { type: String, default: '' },
  bookingTime: { type: String, default: '' },
  slotKey: { type: String },
  notes: { type: String, default: '' },
  // The customer ticked "send me a confirmation on WhatsApp".
  whatsappOptIn: { type: Boolean, default: false },
  status: {
    type: String,
    enum: ['New', 'Confirmed', 'In Workshop', 'Completed', 'Cancelled'],
    default: 'New'
  }
}, { timestamps: true });

serviceBookingSchema.index({ slotKey: 1 }, { unique: true, sparse: true });
serviceBookingSchema.index({ bookingDate: 1 });

export default mongoose.model('ServiceBooking', serviceBookingSchema);
