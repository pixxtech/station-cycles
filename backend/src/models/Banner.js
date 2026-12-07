import mongoose from 'mongoose';

const bannerSchema = new mongoose.Schema({
  legacyBannerId: { type: Number },
  title: { type: String, default: '' },
  image: { type: String, required: true },
  link: { type: String, default: '' },
  active: { type: Boolean, default: true },
  priority: { type: Number, default: 0 }
}, { timestamps: true });

export default mongoose.model('Banner', bannerSchema);
