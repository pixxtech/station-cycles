import test from 'node:test';
import assert from 'node:assert/strict';
import { whatsappNumber, resolveWhatsApp, whatsappEntries, sendTemplate, safeWhatsAppError, maskNumber } from './whatsapp.js';
import { buildWhatsApp, cleanParam, WHATSAPP_TEMPLATES } from './whatsappTemplates.js';

test('phone numbers become WhatsApp numbers', () => {
  assert.equal(whatsappNumber('07700 900123'), '447700900123');
  assert.equal(whatsappNumber('+44 7700 900123'), '447700900123');
  assert.equal(whatsappNumber('+44 (0)7700 900123'), '447700900123');
  assert.equal(whatsappNumber('0044 7700 900123'), '447700900123');
  assert.equal(whatsappNumber('447700900123'), '447700900123');
  assert.equal(whatsappNumber('+92 300 1234567'), '923001234567');
  assert.equal(whatsappNumber('020 8520 6988'), '442085206988');
  assert.equal(whatsappNumber('123'), '');
  assert.equal(whatsappNumber(''), '');
  assert.equal(maskNumber('447700900123'), '4477•••123');
});

test('mode: nothing is sent until WhatsApp is connected; staging only to the test number', () => {
  const base = { WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1' };
  assert.equal(resolveWhatsApp({ APP_ENV: 'production' }).mode, 'preview');
  assert.equal(resolveWhatsApp({ ...base, APP_ENV: 'production' }).mode, 'live');
  assert.equal(resolveWhatsApp({ ...base, APP_ENV: 'production', WHATSAPP_REDIRECT_TO: '07700900123' }).mode, 'live');
  assert.equal(resolveWhatsApp({ ...base, APP_ENV: 'staging' }).mode, 'preview');
  const st = resolveWhatsApp({ ...base, APP_ENV: 'staging', WHATSAPP_REDIRECT_TO: '07700 900123' });
  assert.equal(st.mode, 'redirect');
  assert.equal(st.redirectTo, '447700900123');
});

test('template values never carry line breaks or come out empty', () => {
  assert.equal(cleanParam('a\nb\t c     d'), 'a b c d');
  assert.equal(cleanParam(''), '-');
  assert.equal(cleanParam(undefined), '-');
  assert.equal(cleanParam('x'.repeat(300)).length, 200);
});

test('every template body numbers its values 1..n and has as many values as placeholders', () => {
  const booking = { name: 'A', servicePackage: 'Basic', preferredDate: 'Thu', phone: '07700900123', bikeModel: '' };
  const order = { orderNumber: 'EC-1', total: 10, deliveryMethod: 'Store Collection (Station)', customer: { firstName: 'A', lastName: 'B', phone: '07700900123' }, items: [{ quantity: 2 }] };
  for (const [kind, t] of Object.entries(WHATSAPP_TEMPLATES)) {
    const n = (t.body.match(/\{\{\d+\}\}/g) || []).length;
    const built = buildWhatsApp(kind, kind.startsWith('booking') ? booking : order);
    assert.equal(built.params.length, n, kind);
    assert.ok(!/\{\{/.test(built.preview), kind);
    assert.ok(!/^\{\{|\}\}$/.test(t.body.trim()), `${kind} must not start or end with a value`);
  }
  assert.match(buildWhatsApp('order-shop', order).preview, /2 item\(s\), total £10\.00/);
});

test('customer gets a message only after ticking the box; shop only when its number is set', () => {
  const b = { _id: 'x1', name: 'A', phone: '07700 900123', servicePackage: 'Basic', preferredDate: 'Thu' };
  assert.deepEqual(whatsappEntries('booking', b, { shopNumber: '' }), []);
  assert.deepEqual(whatsappEntries('booking', b, { shopNumber: '447000000001' }).map((e) => e.kind), ['booking-shop']);
  const both = whatsappEntries('booking', { ...b, whatsappOptIn: true }, { shopNumber: '447000000001' });
  assert.deepEqual(both.map((e) => [e.kind, e.to]), [['booking-shop', '447000000001'], ['booking-customer', '447700900123']]);
  assert.deepEqual(whatsappEntries('booking', { ...b, phone: 'abc', whatsappOptIn: true }, { shopNumber: '' }), []);
});

test('sendTemplate posts an approved-template message to the Cloud API', async () => {
  let call;
  const fetchImpl = async (url, opts) => { call = { url, opts }; return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.1' }] }) }; };
  const env = { WHATSAPP_TOKEN: 'secret', WHATSAPP_PHONE_NUMBER_ID: '123', WHATSAPP_API_VERSION: 'v23.0' };
  const out = await sendTemplate({ to: '447700900123', template: 'station_booking_confirmation', language: 'en_GB', params: ['A', 'B'] }, { env, fetchImpl });
  assert.equal(out.id, 'wamid.1');
  assert.equal(call.url, 'https://graph.facebook.com/v23.0/123/messages');
  assert.equal(call.opts.headers.Authorization, 'Bearer secret');
  const body = JSON.parse(call.opts.body);
  assert.equal(body.type, 'template');
  assert.equal(body.template.name, 'station_booking_confirmation');
  assert.deepEqual(body.template.components[0].parameters, [{ type: 'text', text: 'A' }, { type: 'text', text: 'B' }]);
});

test('a refused template is permanent, a rate limit is retried, and the token never shows in errors', async () => {
  const env = { WHATSAPP_TOKEN: 'secret', WHATSAPP_PHONE_NUMBER_ID: '123' };
  const reply = (status, error) => async () => ({ ok: false, status, json: async () => ({ error }) });
  await assert.rejects(sendTemplate({ to: '4477', template: 't', params: [] }, { env, fetchImpl: reply(400, { code: 132001, message: 'Template does not exist' }) }), (e) => e.permanent === true && e.code === 132001);
  await assert.rejects(sendTemplate({ to: '4477', template: 't', params: [] }, { env, fetchImpl: reply(429, { code: 130429, message: 'Rate limit' }) }), (e) => e.permanent === false);
  assert.ok(!safeWhatsAppError(new Error('failed with Bearer secret123')).includes('secret123'));
});

test('QR link: used only without Meta settings; staging sends only to the linked number itself', () => {
  const link = { ready: true, number: '447700900999' };
  const st = resolveWhatsApp({ APP_ENV: 'staging' }, link);
  assert.equal(st.provider, 'qr');
  assert.equal(st.mode, 'redirect');
  assert.equal(st.redirectTo, '447700900999');
  assert.equal(st.shopNumber, '447700900999');
  const prod = resolveWhatsApp({ APP_ENV: 'production', WHATSAPP_SHOP_NUMBER: '07700 900111' }, link);
  assert.equal(prod.mode, 'live');
  assert.equal(prod.shopNumber, '447700900111');
  assert.equal(resolveWhatsApp({ APP_ENV: 'production', WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_NUMBER_ID: '1' }, link).provider, 'cloud');
  assert.equal(resolveWhatsApp({ APP_ENV: 'production' }, { ready: false, number: '' }).mode, 'preview');
});

test('staging test numbers get their real message; everyone else goes to the test number', async () => {
  const { cleanTestNumbers, deliveryNumber } = await import('./whatsapp.js');
  // Without a country code a number is read as a UK one (this is a UK shop): Pakistani numbers need +92.
  assert.deepEqual(cleanTestNumbers('0300 1234567, +92 300 1234567; 07700 900123\n07700900123, abc'), ['443001234567', '923001234567', '447700900123']);
  const red = { mode: 'redirect', redirectTo: '923200000244', testNumbers: ['923001234567'] };
  assert.equal(deliveryNumber('923001234567', red), '923001234567');
  assert.equal(deliveryNumber('447700900123', red), '923200000244');
  assert.equal(deliveryNumber('447700900123', { mode: 'live', redirectTo: '', testNumbers: ['923001234567'] }), '447700900123');
});

test('staging switch "send to real numbers" sends every message to its own number', async () => {
  const { deliveryNumber } = await import('./whatsapp.js');
  const red = { mode: 'redirect', redirectTo: '923200000244', testNumbers: [] };
  assert.equal(deliveryNumber('447700900123', red), '923200000244');
  assert.equal(deliveryNumber('447700900123', { ...red, sendToAll: true }), '447700900123');
});
