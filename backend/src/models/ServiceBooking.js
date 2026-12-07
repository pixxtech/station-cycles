import mongoose from 'mongoose';

const serviceBookingSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, trim: true },
  phone: { type: String, required: true, trim: true },
  bikeModel: { type: String, default: '' },
  servicePackage: {
    type: String,
    enum: ['Basic Service (£45)', 'General Service (£65)', 'Full Service (£90)', 'Custom Repair / Quote'],
    default: 'Basic Service (£45)'
  },
  preferredDate: { type: String, default: '' },
  notes: { type: String, default: '' },
  status: {
    type: String,
    enum: ['New', 'Confirmed', 'In Workshop', 'Completed', 'Cancelled'],
    default: 'New'
  }
}, { timestamps: true });

export default mongoose.model('ServiceBooking', serviceBookingSchema);
