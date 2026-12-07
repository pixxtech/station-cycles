import mongoose from 'mongoose';

const documentPageSchema = new mongoose.Schema({
  legacyDocId: { type: Number, index: true },
  title: { type: String, required: true, trim: true },
  slug: { type: String, required: true, index: true },
  content: { type: String, default: '' },
  order: { type: Number, default: 0 },
  image: { type: String, default: '' },
  imageTwo: { type: String, default: '' },
  metaTitle: { type: String, default: '' },
  metaDesc: { type: String, default: '' },
  metaKeywords: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.model('DocumentPage', documentPageSchema);
