// Plain-text and HTML bodies for notification emails. Every value from a customer is escaped.
import { BUSINESS } from '../config/business.js';
import { oneLine } from '../utils/emailAddress.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => `£${Number(n || 0).toFixed(2)}`;
const when = (d) => new Date(d || Date.now()).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' });

const shopFooterText = [
  '',
  '--',
  BUSINESS.name,
  `${BUSINESS.street}, London ${BUSINESS.postcode}`,
  `Tel ${BUSINESS.phone} · WhatsApp ${BUSINESS.whatsapp}`,
  BUSINESS.email
].join('\n');

const shopFooterHtml = `<p style="color:#555;font-size:13px;margin-top:24px">${esc(BUSINESS.name)}<br>${esc(BUSINESS.street)}, London ${esc(BUSINESS.postcode)}<br>Tel ${esc(BUSINESS.phone)} · WhatsApp ${esc(BUSINESS.whatsapp)}<br>${esc(BUSINESS.email)}</p>`;

const wrap = (inner) => `<!doctype html><html><body style="font-family:Arial,Helvetica,sans-serif;color:#222;max-width:640px">${inner}</body></html>`;

function customerLines(c) {
  return [
    `Name: ${[c.firstName, c.lastName].filter(Boolean).join(' ')}`,
    `Email: ${c.email}`,
    `Phone: ${c.phone}`,
    `Address: ${[c.addressLine1, c.addressLine2, c.town, c.postcode, c.country].filter(Boolean).join(', ')}`
  ];
}

function itemsText(order) {
  return order.items.map((i) => `- ${i.quantity} x ${i.name}${i.productCode ? ` (${i.productCode})` : ''} @ ${money(i.price)} = ${money(i.price * i.quantity)}`);
}

function totalsText(order) {
  return [
    `Subtotal: ${money(order.subtotal)}`,
    `Delivery: ${money(order.shippingCost)}`,
    `TOTAL: ${money(order.total)}`
  ];
}

function itemsHtml(order) {
  const rows = order.items.map((i) => `<tr><td style="padding:6px;border-bottom:1px solid #ddd">${esc(i.name)}${i.productCode ? `<br><small style="color:#666">${esc(i.productCode)}</small>` : ''}</td><td style="padding:6px;border-bottom:1px solid #ddd;text-align:center">${i.quantity}</td><td style="padding:6px;border-bottom:1px solid #ddd;text-align:right">${money(i.price)}</td><td style="padding:6px;border-bottom:1px solid #ddd;text-align:right">${money(i.price * i.quantity)}</td></tr>`).join('');
  return `<table style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr style="background:#f3f3f3"><th style="padding:6px;text-align:left">Product</th><th style="padding:6px">Qty</th><th style="padding:6px;text-align:right">Price</th><th style="padding:6px;text-align:right">Line total</th></tr></thead><tbody>${rows}</tbody><tfoot>`
    + `<tr><td colspan="3" style="padding:6px;text-align:right">Subtotal</td><td style="padding:6px;text-align:right">${money(order.subtotal)}</td></tr>`
    + `<tr><td colspan="3" style="padding:6px;text-align:right">Delivery</td><td style="padding:6px;text-align:right">${money(order.shippingCost)}</td></tr>`
    + `<tr><td colspan="3" style="padding:6px;text-align:right"><strong>Total</strong></td><td style="padding:6px;text-align:right"><strong>${money(order.total)}</strong></td></tr></tfoot></table>`;
}

export function orderShopEmail(order) {
  const c = order.customer;
  const subject = `New order ${order.orderNumber} – ${money(order.total)} – ${oneLine([c.firstName, c.lastName].filter(Boolean).join(' '), 60)}`;
  const text = [
    `New order received on the website: ${order.orderNumber}`,
    `Placed: ${when(order.createdAt)}`,
    '',
    'CUSTOMER',
    ...customerLines(c),
    '',
    'ITEMS',
    ...itemsText(order),
    '',
    ...totalsText(order),
    '',
    `Delivery method: ${order.deliveryMethod}`,
    `Preferred payment: ${order.paymentMethod} (NOT PAID – no online payment; arrange with the customer)`,
    `Customer notes: ${order.notes || '(none)'}`
  ].join('\n');
  const html = wrap(`<h2 style="margin:0 0 8px">New order ${esc(order.orderNumber)}</h2><p>Placed: ${esc(when(order.createdAt))}</p>`
    + `<h3>Customer</h3><p>${customerLines(c).map(esc).join('<br>')}</p>`
    + `<h3>Items</h3>${itemsHtml(order)}`
    + `<p><strong>Delivery method:</strong> ${esc(order.deliveryMethod)}<br><strong>Preferred payment:</strong> ${esc(order.paymentMethod)} <strong style="color:#b00">(NOT PAID – arrange with the customer)</strong><br><strong>Customer notes:</strong> ${esc(order.notes || '(none)')}</p>`);
  return { subject, text, html, replyTo: c.email };
}

export function orderCustomerEmail(order) {
  const c = order.customer;
  const subject = `Your Station Bicycles order ${order.orderNumber}`;
  const text = [
    `Hello ${c.firstName},`,
    '',
    'Thank you for your order! We have received your order and our team will review it. We will contact you shortly to confirm your order and arrange the next steps.',
    '',
    `Order number: ${order.orderNumber}`,
    `Placed: ${when(order.createdAt)}`,
    '',
    ...itemsText(order),
    '',
    ...totalsText(order),
    '',
    `Delivery method: ${order.deliveryMethod}`,
    `Preferred payment: ${order.paymentMethod}`,
    'No payment has been taken online. We will contact you to arrange payment when we confirm your order.',
    '',
    'If anything is wrong, reply to this email or call us, quoting your order number.',
    shopFooterText
  ].join('\n');
  const html = wrap(`<p>Hello ${esc(c.firstName)},</p><p>Thank you for your order! We have received your order and our team will review it. We will contact you shortly to confirm your order and arrange the next steps.</p>`
    + `<p><strong>Order number:</strong> ${esc(order.orderNumber)}<br><strong>Placed:</strong> ${esc(when(order.createdAt))}</p>`
    + itemsHtml(order)
    + `<p><strong>Delivery method:</strong> ${esc(order.deliveryMethod)}<br><strong>Preferred payment:</strong> ${esc(order.paymentMethod)}</p>`
    + '<p>No payment has been taken online. We will contact you to arrange payment when we confirm your order.</p>'
    + `<p>If anything is wrong, reply to this email or call us, quoting your order number.</p>${shopFooterHtml}`);
  return { subject, text, html, replyTo: BUSINESS.email };
}

export function contactShopEmail(msg) {
  const subject = `Website enquiry: ${oneLine(msg.subject || 'General enquiry', 80)} – ${oneLine(msg.name, 60)}`;
  const lines = [`Name: ${msg.name}`, `Email: ${msg.email}`, `Phone: ${msg.phone || '(not given)'}`, `Subject: ${msg.subject || '(none)'}`, `Received: ${when(msg.createdAt)}`];
  const text = ['New message from the website contact form.', '', ...lines, '', 'Message:', msg.message, '', 'Reply to this email to answer the customer.'].join('\n');
  const html = wrap(`<h2 style="margin:0 0 8px">New website enquiry</h2><p>${lines.map(esc).join('<br>')}</p><h3>Message</h3><p style="white-space:pre-wrap">${esc(msg.message)}</p><p style="color:#555">Reply to this email to answer the customer.</p>`);
  return { subject, text, html, replyTo: msg.email };
}

export function bookingShopEmail(b) {
  const subject = `Service booking – ${oneLine(b.preferredDate || 'no date', 40)} – ${oneLine(b.servicePackage || 'Service', 60)} – ${oneLine(b.name, 60)}`;
  const lines = [`Booked for: ${b.preferredDate || '(not given)'}`, `Name: ${b.name}`, `Email: ${b.email}`, `Phone: ${b.phone}`, `Bike: ${b.bikeModel || '(not given)'}`, `Service: ${b.servicePackage || '(not given)'}`, `Received: ${when(b.createdAt)}`];
  const text = ['New service booking from the website.', '', ...lines, '', 'Notes:', b.notes || '(none)', '', 'Reply to this email to answer the customer.'].join('\n');
  const html = wrap(`<h2 style="margin:0 0 8px">New service booking</h2><p>${lines.map(esc).join('<br>')}</p><h3>Notes</h3><p style="white-space:pre-wrap">${esc(b.notes || '(none)')}</p><p style="color:#555">Reply to this email to answer the customer.</p>`);
  return { subject, text, html, replyTo: b.email };
}

export function bookingCustomerEmail(b) {
  const subject = `Your Station Bicycles service booking – ${oneLine(b.preferredDate || '', 40)}`;
  const lines = [`Date and time: ${b.preferredDate}`, `Service: ${b.servicePackage}`, `Bike: ${b.bikeModel || '(not given)'}`];
  const text = [
    `Hello ${b.name},`,
    '',
    'Thank you for booking your bike service with Station Bicycles. Your booking is below.',
    '',
    ...lines,
    '',
    `Please bring your bike to the shop at the time you booked: ${BUSINESS.street}, London ${BUSINESS.postcode}.`,
    'Service prices are for labour; parts are extra. If your bike needs a part, we will call you before we fit it.',
    'You pay in the shop when you collect your bike. No payment is taken online.',
    '',
    'To change or cancel your booking, reply to this email or call us.',
    shopFooterText
  ].join('\n');
  const html = wrap(`<p>Hello ${esc(b.name)},</p><p>Thank you for booking your bike service with Station Bicycles. Your booking is below.</p>`
    + `<p>${lines.map(esc).join('<br>')}</p>`
    + `<p>Please bring your bike to the shop at the time you booked: ${esc(BUSINESS.street)}, London ${esc(BUSINESS.postcode)}.</p>`
    + '<p>Service prices are for labour; parts are extra. If your bike needs a part, we will call you before we fit it.<br>You pay in the shop when you collect your bike. No payment is taken online.</p>'
    + `<p>To change or cancel your booking, reply to this email or call us.</p>${shopFooterHtml}`);
  return { subject, text, html, replyTo: BUSINESS.email };
}
