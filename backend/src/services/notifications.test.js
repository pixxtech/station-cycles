import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAppEnv, assertDatabaseMatchesEnv } from '../config/appEnv.js';
import { isValidEmail, maskEmail, oneLine } from '../utils/emailAddress.js';
import { validateCustomer, validateItems, normaliseIdempotencyKey } from '../utils/orderRules.js';
import { orderShopEmail, orderCustomerEmail, contactShopEmail } from './emailTemplates.js';
import { safeError } from './notifications.js';
import Order from '../models/Order.js';

test('staging must use a *_staging database and redirect all email', () => {
  const env = { APP_ENV: 'staging', EMAIL_REDIRECT_TO: 'test@example.com' };
  assert.equal(assertDatabaseMatchesEnv('station_bicycles_staging', env), 'staging');
  assert.throws(() => assertDatabaseMatchesEnv('station_bicycles', env), /Staging must use a database ending in "_staging"/);
  assert.deepEqual(resolveAppEnv(env).emailMode, 'redirect');
  assert.equal(resolveAppEnv({ APP_ENV: 'staging' }).emailMode, 'disabled');
});

test('production must not use a staging database or a redirect', () => {
  assert.throws(() => assertDatabaseMatchesEnv('station_bicycles_staging', { APP_ENV: 'production' }), /staging database/);
  assert.throws(() => assertDatabaseMatchesEnv('station_bicycles', { APP_ENV: 'production', EMAIL_REDIRECT_TO: 'a@b.com' }), /must not be set in production/);
  assert.equal(resolveAppEnv({ APP_ENV: 'production' }).emailMode, 'live');
});

test('without APP_ENV email is disabled unless redirected', () => {
  assert.equal(resolveAppEnv({}).emailMode, 'disabled');
  assert.equal(resolveAppEnv({ EMAIL_REDIRECT_TO: 'me@example.com' }).emailMode, 'redirect');
  assert.throws(() => assertDatabaseMatchesEnv('x', { APP_ENV: 'prod' }), /not one of/);
});

test('email helpers', () => {
  assert.ok(isValidEmail('jo.smith+bikes@example.co.uk'));
  for (const bad of ['', 'a@b', 'a b@c.com', 'a@b..com', 'x@-a.com', 'a@b.com\nBcc: x@y.com', null]) assert.equal(isValidEmail(bad), false, String(bad));
  assert.equal(maskEmail('jonathan@example.com'), 'jo***@example.com');
  assert.equal(oneLine('a\r\nBcc: evil@x.com'), 'a Bcc: evil@x.com');
});

test('customer validation', () => {
  const ok = validateCustomer({ firstName: ' Ann ', email: 'ANN@Example.com', phone: '020 8520 6988', addressLine1: '1 Road', town: 'London', postcode: 'E17 3QG' });
  assert.equal(ok.customer.email, 'ann@example.com');
  assert.equal(ok.customer.firstName, 'Ann');
  assert.match(validateCustomer({ firstName: 'A', email: 'a@b.com', phone: '0208' }).error, /Address, Town, Postcode/);
  assert.match(validateCustomer({ firstName: 'A', email: 'nope', phone: '02085206988', addressLine1: 'x', town: 'y', postcode: 'z' }).error, /valid email/);
  assert.match(validateCustomer({ firstName: 'A', email: 'a@b.com', phone: 'call me', addressLine1: 'x', town: 'y', postcode: 'z' }).error, /phone/);
  assert.match(validateCustomer({ firstName: { $gt: '' } }).error, /must be text/);
});

test('items and idempotency key validation', () => {
  const id = '0123456789abcdef01234567';
  assert.deepEqual(validateItems([{ productId: id, quantity: 2 }]).lines, [{ productId: id, quantity: 2 }]);
  assert.match(validateItems([]).error, /empty/);
  assert.match(validateItems([{ productId: id, quantity: 0 }]).error, /quantity/);
  assert.match(validateItems([{ productId: id, quantity: 1.5 }]).error, /quantity/);
  assert.match(validateItems([{ productId: 'abc', quantity: 1 }]).error, /product/);
  assert.equal(normaliseIdempotencyKey(undefined), null);
  assert.equal(normaliseIdempotencyKey('a1b2c3d4e5f6a7b8c9d0'), 'a1b2c3d4e5f6a7b8c9d0');
  assert.equal(normaliseIdempotencyKey('short'), undefined);
  assert.equal(normaliseIdempotencyKey({ $ne: 1 }), undefined);
});

const order = {
  orderNumber: 'EC-123456-789',
  createdAt: new Date('2026-12-08T15:00:00Z'),
  customer: { firstName: '<b>Ann</b>', lastName: 'Lee', email: 'ann@example.com', phone: '07000 000000', addressLine1: '1 Road', town: 'London', postcode: 'E17 3QG', country: 'United Kingdom' },
  items: [
    { name: 'CBC Urban Max Light Helmet', productCode: 'CBC-1', price: 74.99, quantity: 2 },
    { name: 'Bell & Whistle', productCode: '', price: 5, quantity: 1 }
  ],
  subtotal: 154.98,
  shippingCost: 0,
  total: 154.98,
  deliveryMethod: 'Store Collection (Station)',
  paymentMethod: 'Pay on Collection',
  notes: 'Ring <script>alert(1)</script>'
};

test('shop order email has number, customer, items, quantities, prices and total', () => {
  const m = orderShopEmail(order);
  assert.match(m.subject, /EC-123456-789/);
  assert.match(m.subject, /£154\.98/);
  for (const s of ['ann@example.com', '07000 000000', '1 Road, London, E17 3QG', '2 x CBC Urban Max Light Helmet (CBC-1) @ £74.99 = £149.98', '1 x Bell & Whistle @ £5.00 = £5.00', 'TOTAL: £154.98', 'Pay on Collection']) {
    assert.ok(m.text.includes(s), s);
  }
  assert.ok(!m.html.includes('<script>'), 'customer notes are escaped');
  assert.ok(m.html.includes('&lt;b&gt;Ann&lt;/b&gt;'), 'customer name is escaped');
  assert.ok(m.html.includes('Bell &amp; Whistle'));
  assert.equal(m.replyTo, 'ann@example.com');
});

test('customer confirmation email', () => {
  const m = orderCustomerEmail(order);
  assert.equal(m.subject, 'Your Station Bicycles order EC-123456-789');
  assert.ok(m.text.includes('TOTAL: £154.98'));
  assert.ok(m.text.includes('Thank you for your order! We have received your order and our team will review it. We will contact you shortly to confirm your order and arrange the next steps.'));
  assert.ok(m.html.includes('our team will review it'));
  assert.ok(m.text.includes('020 8520 6988'));
  assert.ok(!m.html.includes('<b>Ann</b>'));
});

test('contact email subject cannot inject headers', () => {
  const m = contactShopEmail({ name: 'Bob', email: 'bob@example.com', subject: 'Hi\r\nBcc: x@y.com', message: '<img src=x onerror=alert(1)>', createdAt: new Date() });
  assert.ok(!/[\r\n]/.test(m.subject));
  assert.ok(!m.html.includes('<img'));
  assert.equal(m.replyTo, 'bob@example.com');
});

test('stored errors keep only code and message', () => {
  const e = Object.assign(new Error('Invalid login'), { code: 'EAUTH', response: '535 5.7.8 Authentication failed' });
  assert.equal(safeError(e), 'EAUTH: 535 5.7.8 Authentication failed');
});

test('order model enforces unpaid default and offline payment methods', () => {
  const methods = Order.schema.path('paymentMethod').enumValues;
  assert.deepEqual(methods, ['Pay on Collection', 'Card Payment (arranged by the shop)', 'Bank Transfer']);
  assert.equal(Order.schema.path('paymentStatus').options.default, 'Unpaid');
  assert.deepEqual(Order.schema.path('paymentStatus').enumValues, ['Unpaid', 'Paid']);
  assert.equal(Order.schema.path('status').options.default, 'Pending');
});

test('order emails state no online payment was taken', () => {
  assert.ok(orderShopEmail(order).text.includes('NOT PAID'));
  const cust = orderCustomerEmail(order);
  assert.ok(cust.text.includes('No payment has been taken online'));
  assert.ok(cust.text.includes('Preferred payment: Pay on Collection'));
});

test('test website email switch: redirect becomes live only when switched on; disabled stays disabled', async () => {
  const { effectiveEmailMode } = await import('./email.js');
  assert.equal(effectiveEmailMode('redirect', false), 'redirect');
  assert.equal(effectiveEmailMode('redirect', true), 'live');
  assert.equal(effectiveEmailMode('disabled', true), 'disabled');
  assert.equal(effectiveEmailMode('live', false), 'live');
});
