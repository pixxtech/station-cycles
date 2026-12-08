import { isValidEmail } from './emailAddress.js';

export const MAX_ORDER_LINES = 50;
export const MAX_LINE_QUANTITY = 99;

const REQUIRED = [
  ['firstName', 'First name'],
  ['email', 'Email'],
  ['phone', 'Phone'],
  ['addressLine1', 'Address'],
  ['town', 'Town'],
  ['postcode', 'Postcode']
];

// Returns a clean customer object, or { error } with a message for the shopper.
export function validateCustomer(input) {
  if (!input || typeof input !== 'object') return { error: 'Customer details are required.' };
  const c = {};
  for (const key of ['firstName', 'lastName', 'email', 'phone', 'addressLine1', 'addressLine2', 'town', 'postcode', 'country']) {
    const v = input[key];
    if (v !== undefined && v !== null && typeof v !== 'string') return { error: `${key} must be text.` };
    c[key] = (v || '').trim().slice(0, 200);
  }
  const missing = REQUIRED.filter(([k]) => !c[k]).map(([, label]) => label);
  if (missing.length) return { error: `Please fill in: ${missing.join(', ')}.` };
  c.email = c.email.toLowerCase();
  if (!isValidEmail(c.email)) return { error: 'Please enter a valid email address.' };
  if (!/^[0-9+().\s-]{6,25}$/.test(c.phone)) return { error: 'Please enter a valid phone number.' };
  c.country = c.country || 'United Kingdom';
  return { customer: c };
}

// A key the browser generates once per checkout, so a repeated submit returns the same order.
export function normaliseIdempotencyKey(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{16,100}$/.test(value)) return undefined;
  return value;
}

export function validateItems(items) {
  if (!Array.isArray(items) || items.length === 0) return { error: 'Your basket is empty.' };
  if (items.length > MAX_ORDER_LINES) return { error: 'Too many items in one order.' };
  const lines = [];
  for (const item of items) {
    const qty = Number(item?.quantity ?? 1);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_LINE_QUANTITY) return { error: 'Invalid quantity in basket.' };
    if (typeof item?.productId !== 'string' || !/^[0-9a-fA-F]{24}$/.test(item.productId)) return { error: 'Invalid product in basket.' };
    lines.push({ productId: item.productId, quantity: qty });
  }
  return { lines };
}
