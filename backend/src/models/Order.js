import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  name: { type: String, required: true },
  productCode: { type: String, default: '' },
  price: { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
  image: { type: String, default: '' }
}, { _id: false });

const orderSchema = new mongoose.Schema({
  orderNumber: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  customer: {
    firstName: { type: String, required: true },
    lastName: { type: String, default: '' },
    email: { type: String, required: true },
    phone: { type: String, required: true },
    addressLine1: { type: String, required: true },
    addressLine2: { type: String, default: '' },
    town: { type: String, required: true },
    postcode: { type: String, required: true },
    country: { type: String, default: 'United Kingdom' }
  },
  items: [orderItemSchema],
  subtotal: { type: Number, required: true },
  shippingCost: { type: Number, default: 0 },
  total: { type: Number, required: true },
  paymentMethod: {
    type: String,
    enum: ['Pay on Collection', 'Card / Online', 'Bank Transfer'],
    default: 'Pay on Collection'
  },
  deliveryMethod: {
    type: String,
    enum: ['Store Collection (Station)', 'Standard UK Delivery'],
    default: 'Store Collection (Station)'
  },
  status: {
    type: String,
    enum: ['Pending', 'Processing', 'Ready for Collection', 'Shipped', 'Completed', 'Cancelled'],
    default: 'Pending'
  },
  notes: { type: String, default: '' }
}, { timestamps: true });

export default mongoose.model('Order', orderSchema);
