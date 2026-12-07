import mongoose from 'mongoose';

const categorySchema = new mongoose.Schema({
  legacyCatId: { type: Number, index: true },
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, index: true },
  description: { type: String, default: '' },
  parentLegacyId: { type: Number, default: 0, index: true },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
  image: { type: String, default: '' },
  imageTwo: { type: String, default: '' },
  priority: { type: Number, default: 0 },
  hide: { type: Boolean, default: false },
  noProducts: { type: Number, default: 0 },
  metaTitle: { type: String, default: '' },
  metaDesc: { type: String, default: '' },
  metaKeywords: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.model('Category', categorySchema);
