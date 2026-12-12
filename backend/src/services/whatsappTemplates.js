// WhatsApp message templates. Messages the shop starts must use a template that Meta has approved,
// so each body below has to be created in WhatsApp Manager with exactly this name, language and text
// (category "Utility"). {{1}}, {{2}}… are filled in from the booking or order.

const SHOP = 'Station Bicycles';

export const WHATSAPP_TEMPLATES = {
  'booking-customer': {
    name: 'station_booking_confirmation',
    body: `Hi {{1}}, your {{2}} at ${SHOP} is booked for {{3}}. Please bring your bike to 1 Upper Walthamstow Road, London E17 3QG. You pay in the shop when you collect your bike. To change or cancel, call 020 8520 6988.`,
    params: (b) => [b.name, b.servicePackage, b.preferredDate]
  },
  'booking-shop': {
    name: 'station_shop_new_booking',
    body: 'New service booking: {{1}} on {{2}}. Customer: {{3}}, {{4}}. Bike: {{5}}. Full details are in the admin panel.',
    params: (b) => [b.servicePackage, b.preferredDate, b.name, b.phone, b.bikeModel || 'not given']
  },
  'order-customer': {
    name: 'station_order_confirmation',
    body: `Hi {{1}}, thank you for your order {{2}} with ${SHOP}. Total £{{3}}, {{4}}. No payment has been taken online: we will contact you to confirm your order and arrange payment. Questions? Call 020 8520 6988.`,
    params: (o) => [o.customer?.firstName, o.orderNumber, money(o.total), o.deliveryMethod]
  },
  'order-shop': {
    name: 'station_shop_new_order',
    body: 'New website order {{1}}: {{2}} item(s), total £{{3}}, {{4}}. Customer: {{5}}, {{6}}. Full details are in the admin panel.',
    params: (o) => [o.orderNumber, String(itemCount(o)), money(o.total), o.deliveryMethod, customerName(o), o.customer?.phone]
  }
};

function money(n) { return Number(n || 0).toFixed(2); }
function itemCount(o) { return (o.items || []).reduce((n, i) => n + (Number(i.quantity) || 0), 0); }
function customerName(o) { return `${o.customer?.firstName || ''} ${o.customer?.lastName || ''}`.trim(); }

// WhatsApp refuses template values with line breaks, tabs or more than four spaces in a row, and empty values.
export function cleanParam(value) {
  const text = String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, 200);
  return text || '-';
}

export function buildWhatsApp(kind, doc) {
  const t = WHATSAPP_TEMPLATES[kind];
  const params = t.params(doc).map(cleanParam);
  const preview = t.body.replace(/\{\{(\d+)\}\}/g, (_, n) => params[Number(n) - 1] ?? '');
  return { template: t.name, language: 'en_GB', params, preview };
}

