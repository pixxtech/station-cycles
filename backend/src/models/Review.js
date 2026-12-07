import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
  legacyProductId: { type: Number, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, default: '' },
  title: { type: String, required: true, trim: true },
  review: { type: String, required: true },
  rating: { type: Number, min: 1, max: 5, default: 5 },
  approved: { type: Boolean, default: false }
}, { timestamps: true });

export default mongoose.model('Review', reviewSchema);
