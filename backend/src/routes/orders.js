import express from 'express';
import { rateLimit } from 'express-rate-limit';
import Order from '../models/Order.js';
import Product from '../models/Product.js';
import { requireAuth } from '../middleware/auth.js';
import { validateCustomer, validateItems, normaliseIdempotencyKey } from '../utils/orderRules.js';
import { queueOrderEmails } from '../services/notifications.js';
import { queueOrderWhatsApp } from '../services/whatsapp.js';

const router = express.Router();

const PAYMENT_METHODS = Order.schema.path('paymentMethod').enumValues;
const DELIVERY_METHODS = Order.schema.path('deliveryMethod').enumValues;

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many orders from this connection. Please call the shop or try again later.' }
});

// Emails are queued after the order is saved; a mail problem never fails the order itself.
async function notify(order) {
  try {
    await queueOrderEmails(order);
  } catch (err) {
    console.error(`[email] could not queue emails for ${order.orderNumber}:`, err.message);
  }
  try {
    await queueOrderWhatsApp(order);
  } catch (err) {
    console.error(`[whatsapp] could not queue messages for ${order.orderNumber}:`, err.message);
  }
}

// POST /api/orders - Checkout (supports guest or logged-in user)
router.post('/', checkoutLimiter, async (req, res, next) => {
  try {
    const { paymentMethod = 'Pay on Collection', deliveryMethod = 'Store Collection (Station)', userId = null } = req.body;
    const notes = typeof req.body.notes === 'string' ? req.body.notes.trim().slice(0, 2000) : '';

    const idempotencyKey = normaliseIdempotencyKey(req.body.idempotencyKey);
    if (idempotencyKey === undefined) {
      return res.status(400).json({ success: false, message: 'Invalid checkout reference. Please refresh the page.' });
    }
    if (idempotencyKey) {
      const existing = await Order.findOne({ idempotencyKey }).lean();
      if (existing) return res.status(200).json({ success: true, duplicate: true, order: existing });
    }

    const { customer, error: customerError } = validateCustomer(req.body.customer);
    if (customerError) return res.status(400).json({ success: false, message: customerError });
    const { lines, error: itemsError } = validateItems(req.body.items);
    if (itemsError) return res.status(400).json({ success: false, message: itemsError });
    if (!PAYMENT_METHODS.includes(paymentMethod) || !DELIVERY_METHODS.includes(deliveryMethod)) {
      return res.status(400).json({ success: false, message: 'Please choose a valid delivery and payment method.' });
    }
    if (userId !== null && (typeof userId !== 'string' || !/^[0-9a-fA-F]{24}$/.test(userId))) {
      return res.status(400).json({ success: false, message: 'Invalid account reference.' });
    }

    let subtotal = 0;
    const verifiedItems = [];
    const unavailable = [];
    for (const line of lines) {
      const prod = await Product.findById(line.productId).lean();
      if (!prod || prod.disabled) {
        unavailable.push(line.productId);
        continue;
      }
      const unitPrice = prod.salePrice > 0 && prod.salePrice < prod.price ? prod.salePrice : prod.price;
      subtotal += unitPrice * line.quantity;
      verifiedItems.push({
        productId: prod._id,
        name: prod.name,
        productCode: prod.productCode || '',
        price: unitPrice,
        quantity: line.quantity,
        image: prod.image || ''
      });
    }
    if (unavailable.length) {
      return res.status(400).json({ success: false, message: 'Some items in your basket are no longer available. Please remove them and try again.', unavailable });
    }

    const shippingCost = deliveryMethod === 'Standard UK Delivery' && subtotal < 100 ? 15 : 0;
    const total = Number((subtotal + shippingCost).toFixed(2));
    const orderNumber = `EC-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    let order;
    try {
      order = await Order.create({
        orderNumber,
        idempotencyKey: idempotencyKey || undefined,
        userId,
        customer,
        items: verifiedItems,
        subtotal: Number(subtotal.toFixed(2)),
        shippingCost,
        total,
        paymentMethod,
        paymentStatus: 'Unpaid', // never set from the browser; no online payment exists
        deliveryMethod,
        notes,
        whatsappOptIn: req.body.whatsappOptIn === true
      });
    } catch (err) {
      // Two identical submits arrived at the same moment: return the order the first one created.
      if (err?.code === 11000 && idempotencyKey && err.keyPattern?.idempotencyKey) {
        const existing = await Order.findOne({ idempotencyKey }).lean();
        if (existing) return res.status(200).json({ success: true, duplicate: true, order: existing });
      }
      throw err;
    }

    await notify(order);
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
