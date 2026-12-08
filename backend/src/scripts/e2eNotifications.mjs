// End-to-end test of order/enquiry emails against a LOCAL API on a *_staging database and a
// local test SMTP server. Refuses to run against anything else.
// Usage (from backend/): node src/scripts/e2eNotifications.mjs <apiBase> <stagingDbUri> <mailJsonl> <smtpModeFile>
import fs from 'node:fs';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

const [, , API, DB_URI, MAIL_FILE, MODE_FILE] = process.argv;
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(API)) throw new Error('API must be a local address.');
if (!/\/[^/?]+_staging(\?|$)/.test(DB_URI)) throw new Error('Database must be a *_staging database.');

const TEST_EMAIL = 'e2e-customer@example.test';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: Boolean(ok), detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const post = async (p, body) => { const r = await fetch(API + p, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
const mails = () => (fs.existsSync(MAIL_FILE) ? fs.readFileSync(MAIL_FILE, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const mailsFor = (orderNumberOrText) => mails().filter((m) => m.data.includes(orderNumberOrText));
const setMode = (m) => fs.writeFileSync(MODE_FILE, m);
const key = () => crypto.randomBytes(16).toString('hex');

for (let i = 0; i < 30; i += 1) { try { if ((await fetch(`${API}/api/health`)).ok) break; } catch {} await sleep(1000); }

await mongoose.connect(DB_URI);
const db = mongoose.connection.db;
const outbox = db.collection('emailoutboxes');
const created = { orders: [], contactmessages: [], servicebookings: [] };
const waitFor = async (fn, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await sleep(500); } return null; };

const products = await db.collection('products').find({ disabled: false, price: { $gt: 0 } }).limit(2).toArray();
const customer = { firstName: 'E2E', lastName: 'Tester', email: TEST_EMAIL, phone: '020 0000 0000', addressLine1: '1 Test Street', town: 'London', postcode: 'E17 0AA' };
const items = [{ productId: String(products[0]._id), quantity: 2 }, { productId: String(products[1]._id), quantity: 1 }];
const unit = (p) => (p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price);
const expectedTotal = Number((unit(products[0]) * 2 + unit(products[1])).toFixed(2));
setMode('accept');

// 1. Successful order
const k1 = key();
const r1 = await post('/api/orders', { idempotencyKey: k1, customer, items });
check('order accepted (201)', r1.status === 201, `status ${r1.status}`);
const o1 = r1.body.order;
created.orders.push(o1._id);
check('order total calculated by server', o1.total === expectedTotal, `£${o1.total} vs £${expectedTotal}`);
const sent1 = await waitFor(async () => (await outbox.countDocuments({ refId: new mongoose.Types.ObjectId(o1._id), status: 'sent' })) === 2);
check('shop + customer emails sent', sent1);
const m1 = mailsFor(o1.orderNumber);
check('exactly 2 emails for the order', m1.length === 2, `${m1.length}`);
check('all emails went to the staging test inbox only', m1.every((m) => m.to.length === 1 && m.to[0].includes('staging-inbox@example.test')), m1.map((m) => m.to.join()).join(' | '));
const shopMail = m1.find((m) => /X-Original-To: shop-notify@example\.test/i.test(m.data));
const custMail = m1.find((m) => new RegExp(`X-Original-To: ${TEST_EMAIL}`, 'i').test(m.data));
check('shop notification addressed to shop (redirected)', shopMail);
check('customer confirmation addressed to customer (redirected)', custMail);
if (shopMail) {
  const d = shopMail.data.replace(/=\r?\n/g, '');
  for (const s of [o1.orderNumber, 'E2E Tester', TEST_EMAIL, '020 0000 0000', '1 Test Street', `2 x ${products[0].name}`, `TOTAL: =C2=A3${expectedTotal.toFixed(2)}`]) {
    const plain = s.includes('=C2=A3') ? (d.includes(s) || d.includes(s.replace('=C2=A3', '£'))) : d.includes(s);
    check(`shop email contains "${s.replace('=C2=A3', '£')}"`, plain);
  }
  check('subject marked as STAGING', /Subject: .*STAGING/i.test(d));
}

// 2. Duplicate submissions
const r1b = await post('/api/orders', { idempotencyKey: k1, customer, items });
check('resubmit same checkout returns same order, no new order', r1b.status === 200 && r1b.body.duplicate && r1b.body.order.orderNumber === o1.orderNumber, `status ${r1b.status}`);
const k2 = key();
const burst = await Promise.all(Array.from({ length: 5 }, () => post('/api/orders', { idempotencyKey: k2, customer, items })));
const numbers = new Set(burst.map((b) => b.body.order?.orderNumber));
check('5 simultaneous submits create 1 order', numbers.size === 1, `statuses ${burst.map((b) => b.status).join(',')}`);
const o2 = burst.find((b) => b.status === 201)?.body.order || burst[0].body.order;
created.orders.push(o2._id);
await waitFor(async () => (await outbox.countDocuments({ refId: new mongoose.Types.ObjectId(o2._id), status: 'sent' })) === 2);
await sleep(1500);
check('only 2 emails for the burst order', mailsFor(o2.orderNumber).length === 2, `${mailsFor(o2.orderNumber).length}`);
check('only 2 emails for first order after resubmit', mailsFor(o1.orderNumber).length === 2);
check('orders with these keys in DB = 2', (await db.collection('orders').countDocuments({ idempotencyKey: { $in: [k1, k2] } })) === 2);

// 3. Validation
check('invalid email rejected', (await post('/api/orders', { idempotencyKey: key(), customer: { ...customer, email: 'not-an-email' }, items })).status === 400);
check('missing address rejected', (await post('/api/orders', { idempotencyKey: key(), customer: { ...customer, addressLine1: '' }, items })).status === 400);
check('bad checkout reference rejected', (await post('/api/orders', { idempotencyKey: 'x', customer, items })).status === 400);
check('zero quantity rejected', (await post('/api/orders', { idempotencyKey: key(), customer, items: [{ productId: items[0].productId, quantity: 0 }] })).status === 400);
check('unknown product rejected', (await post('/api/orders', { idempotencyKey: key(), customer, items: [{ productId: '0123456789abcdef01234567', quantity: 1 }] })).status === 400);
check('contact with bad email rejected', (await post('/api/store/contact', { name: 'X', email: 'bad', message: 'hi' })).status === 400);

// 4. Contact and booking notifications
const tag = `E2E-${Date.now()}`;
const c = await post('/api/store/contact', { name: 'E2E Tester', email: TEST_EMAIL, phone: '020 0000 0000', subject: `Test ${tag}`, message: `Is this bike available? ${tag}` });
check('contact message saved (201)', c.status === 201);
created.contactmessages.push(c.body.inquiry?._id);
const b = await post('/api/store/service-booking', { name: 'E2E Tester', email: TEST_EMAIL, phone: '020 0000 0000', bikeModel: 'Test bike', servicePackage: 'Basic Service (£45)', preferredDate: '2026-12-20', notes: `Booking ${tag}` });
check('service booking saved (201)', b.status === 201);
created.servicebookings.push(b.body.booking?._id);
await waitFor(async () => mailsFor(tag).length >= 2);
const tm = mailsFor(tag);
check('contact + booking emails sent to shop (redirected)', tm.length === 2 && tm.every((m) => /X-Original-To: shop-notify@example\.test/i.test(m.data)), `${tm.length}`);
check('enquiry emails reply to the customer', tm.every((m) => new RegExp(`Reply-To: ${TEST_EMAIL}`, 'i').test(m.data)));

// 5. Failed delivery and retry
setMode('reject');
const k3 = key();
const r3 = await post('/api/orders', { idempotencyKey: k3, customer, items });
check('order still accepted while mail server fails', r3.status === 201);
const o3 = r3.body.order;
created.orders.push(o3._id);
const failed = await waitFor(async () => { const docs = await outbox.find({ refId: new mongoose.Types.ObjectId(o3._id) }).toArray(); return docs.length === 2 && docs.every((d) => d.status === 'failed') && docs; });
check('both emails marked failed after attempt 1', failed, failed ? failed.map((d) => `${d.kind}: attempts ${d.attempts}, next in ${Math.round((d.nextAttemptAt - Date.now()) / 1000)}s, error "${d.lastError}"`).join('; ') : '');
check('no email delivered while failing', mailsFor(o3.orderNumber).length === 0);
setMode('accept');
console.log('…waiting for the automatic retry (back-off 1 minute, worker runs every minute)');
const retried = await waitFor(async () => { const docs = await outbox.find({ refId: new mongoose.Types.ObjectId(o3._id) }).toArray(); return docs.every((d) => d.status === 'sent') && docs; }, 190000);
check('emails sent automatically on retry', retried, retried ? retried.map((d) => `${d.kind}: attempts ${d.attempts}`).join('; ') : '');
check('exactly 2 emails after retry (no duplicates)', mailsFor(o3.orderNumber).length === 2, `${mailsFor(o3.orderNumber).length}`);

// Clean up only what this test created.
const ids = (a) => a.filter(Boolean).map((x) => new mongoose.Types.ObjectId(x));
const allRefs = [...ids(created.orders), ...ids(created.contactmessages), ...ids(created.servicebookings)];
await outbox.deleteMany({ refId: { $in: allRefs } });
await db.collection('orders').deleteMany({ _id: { $in: ids(created.orders) }, 'customer.email': TEST_EMAIL });
await db.collection('contactmessages').deleteMany({ _id: { $in: ids(created.contactmessages) }, email: TEST_EMAIL });
await db.collection('servicebookings').deleteMany({ _id: { $in: ids(created.servicebookings) }, email: TEST_EMAIL });
await mongoose.disconnect();

const failedChecks = results.filter((r) => !r.ok);
console.log(`\n${results.length - failedChecks.length}/${results.length} checks passed`);
fs.writeFileSync(MAIL_FILE.replace(/\.jsonl$/, '-results.json'), JSON.stringify(results, null, 2));
process.exit(failedChecks.length ? 1 : 0);
