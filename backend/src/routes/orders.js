import express from 'express';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

// POST /api/orders - Checkout (supports guest or logged-in user)
router.post('/', async (req, res, next) => {
  try {
    const { customer, items, paymentMethod = 'Pay on Collection', deliveryMethod = 'Store Collection (Station)', notes = '', userId = null } = req.body;
    if (!customer?.firstName || !customer?.email || !customer?.phone || !items?.length) {
      return res.status(400).json({ success: false, message: 'Customer details and cart items are required.' });
    }

    let subtotal = 0;
    const verifiedItems = [];

    for (const item of items) {
      const prod = await Product.findById(item.productId).lean();
      if (!prod) continue;
      const unitPrice = prod.salePrice > 0 && prod.salePrice < prod.price ? prod.salePrice : prod.price;
      const qty = Math.max(1, Number(item.quantity || 1));
      subtotal += unitPrice * qty;
      verifiedItems.push({
        productId: prod._id,
        name: prod.name,
        productCode: prod.productCode || '',
        price: unitPrice,
        quantity: qty,
        image: prod.image || ''
      });
    }

    if (verifiedItems.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid products in cart.' });
    }

    const shippingCost = deliveryMethod === 'Standard UK Delivery' && subtotal < 100 ? 15 : 0;
    const total = Number((subtotal + shippingCost).toFixed(2));
    const orderNumber = `EC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const order = await Order.create({
      orderNumber,
      userId,
      customer,
      items: verifiedItems,
      subtotal: Number(subtotal.toFixed(2)),
      shippingCost,
      total,
      paymentMethod,
      deliveryMethod,
      notes
    });

    res.status(201).json({ success: true, order });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/my
router.get('/my', requireAuth, async (req, res, next) => {
  try {
    const orders = await Order.find({
      $or: [{ userId: req.user._id }, { 'customer.email': req.user.email }]
    }).sort({ createdAt: -1 }).lean();
    res.json({ success: true, orders });
  } catch (err) {
    next(err);
  }
});

export default router;
