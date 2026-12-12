import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useStore } from '../context/StoreContext';
import { api, assetUrl } from '../services/api';
import { trackPurchase } from '../utils/tracking';

// One checkout reference per basket: if the same basket is submitted twice (double click, lost
// connection, page reload), the server returns the first order instead of creating another.
const CHECKOUT_KEY_STORAGE = 'sb_checkout_ref_v1';
function newKey() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID().replace(/-/g, '');
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}
function checkoutKeyFor(cart) {
  const fingerprint = JSON.stringify(cart.map((i) => [i.productId, i.quantity]));
  try {
    const saved = JSON.parse(sessionStorage.getItem(CHECKOUT_KEY_STORAGE) || 'null');
    if (saved?.fingerprint === fingerprint && saved.key) return saved.key;
    const key = newKey();
    sessionStorage.setItem(CHECKOUT_KEY_STORAGE, JSON.stringify({ fingerprint, key }));
    return key;
  } catch {
    return newKey();
  }
}

export function CartPage() {
  const { cart, cartTotal, updateCartQty, removeFromCart } = useStore();

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <h1 className="st-h1">Your Shopping Bag</h1>
      </div>

      {cart.length === 0 ? (
        <div style={{ padding: 20, textAlign: 'center' }}>
          <p style={{ marginBottom: 12 }}>Your shopping bag is currently empty.</p>
          <Link to="/" className="ec-btn-details">Continue Shopping</Link>
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <table className="ec-cart-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#e6f7f7', textAlign: 'left' }}>
                <th style={{ padding: 8 }}>Product</th>
                <th style={{ padding: 8 }}>Price</th>
                <th style={{ padding: 8 }}>Qty</th>
                <th style={{ padding: 8 }}>Subtotal</th>
                <th style={{ padding: 8 }}></th>
              </tr>
            </thead>
            <tbody>
              {cart.map((item) => (
                <tr key={item.productId} style={{ borderBottom: '1px solid #ddd' }}>
                  <td data-label="Product" style={{ padding: 8, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <img src={assetUrl(item.image)} alt="" style={{ width: 48, height: 40, objectFit: 'contain' }} />
                    <span>{item.name}</span>
                  </td>
                  <td data-label="Price" style={{ padding: 8 }}>£{item.price.toFixed(2)}</td>
                  <td data-label="Quantity" style={{ padding: 8 }}>
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => updateCartQty(item.productId, Number(e.target.value))}
                      style={{ width: 55, padding: 4 }}
                    />
                  </td>
                  <td data-label="Subtotal" style={{ padding: 8, fontWeight: 'bold' }}>£{(item.price * item.quantity).toFixed(2)}</td>
                  <td data-label="" style={{ padding: 8 }}>
                    <button
                      onClick={() => removeFromCart(item.productId)}
                      style={{ color: '#c62828', background: 'none', border: 'none', cursor: 'pointer' }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
            <Link to="/" style={{ color: '#005f62', textDecoration: 'underline' }}>← Continue Shopping</Link>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 18, fontWeight: 'bold', marginBottom: 8 }}>
                Total: £{cartTotal.toFixed(2)}
              </div>
              <Link to="/checkout" className="ec-btn-details" style={{ padding: '10px 20px', fontSize: 14 }}>
                Proceed to Checkout
              </Link>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

export function CheckoutPage() {
  const { cart, cartTotal, user, clearCart } = useStore();
  const [customer, setCustomer] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    email: user?.email || '',
    phone: user?.phone || '',
    addressLine1: user?.address?.line1 || '',
    addressLine2: user?.address?.line2 || '',
    town: user?.address?.town || 'London',
    postcode: user?.address?.postcode || '',
    country: 'United Kingdom'
  });
  const [deliveryMethod, setDeliveryMethod] = useState('Store Collection (Station)');
  const [paymentMethod, setPaymentMethod] = useState('Pay on Collection');
  const [notes, setNotes] = useState('');
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [orderDone, setOrderDone] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  const shippingCost = deliveryMethod === 'Standard UK Delivery' && cartTotal < 100 ? 15 : 0;

  const placeOrder = async (e) => {
    e.preventDefault();
    if (inFlight.current) return;
    inFlight.current = true;
    setSubmitting(true);
    try {
      const res = await api.post('/orders', {
        idempotencyKey: checkoutKeyFor(cart),
        customer,
        items: cart,
        deliveryMethod,
        paymentMethod,
        notes,
        whatsappOptIn,
        userId: user?.id || user?._id || null
      });
      if (res.data?.order) {
        trackPurchase(res.data.order);
        setOrderDone(res.data.order);
        clearCart();
        try { sessionStorage.removeItem(CHECKOUT_KEY_STORAGE); } catch { /* ignore */ }
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Order failed. Please try again, or call the shop.');
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  if (orderDone) {
    return (
      <Layout showHero={false}>
        <div style={{ padding: 20, background: '#e6f7ea', border: '1px solid #2e7d32', borderRadius: 6 }}>
          <h2 style={{ color: '#1b5e20', marginBottom: 8 }}>Order Received!</h2>
          <p><strong>Order Number:</strong> {orderDone.orderNumber}</p>
          <p><strong>Total:</strong> £{Number(orderDone.total).toFixed(2)}</p>
          <p style={{ marginTop: 8 }}>Thank you for your order! We have received your order and our team will review it. We will contact you shortly to confirm your order and arrange the next steps.</p>
          <p style={{ marginTop: 4 }}>No payment has been taken. An email with your order details is on its way to {orderDone.customer?.email}.</p>
          <Link to="/" className="ec-btn-details" style={{ marginTop: 12 }}>Back to Home</Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <h1 className="st-h1">Checkout</h1>
      </div>

      {cart.length === 0 ? (
        <p style={{ padding: 12 }}>Your bag is empty.</p>
      ) : (
        <form onSubmit={placeOrder} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <input required placeholder="First Name *" value={customer.firstName} onChange={(e) => setCustomer({ ...customer, firstName: e.target.value })} style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
            <input placeholder="Last Name" value={customer.lastName} onChange={(e) => setCustomer({ ...customer, lastName: e.target.value })} style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <input required type="email" placeholder="Email *" value={customer.email} onChange={(e) => setCustomer({ ...customer, email: e.target.value })} style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
            <input required placeholder="Phone *" value={customer.phone} onChange={(e) => setCustomer({ ...customer, phone: e.target.value })} style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
          </div>
          <input required placeholder="Address Line 1 *" value={customer.addressLine1} onChange={(e) => setCustomer({ ...customer, addressLine1: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
          <div style={{ display: 'flex', gap: 10 }}>
            <input required placeholder="Town / City *" value={customer.town} onChange={(e) => setCustomer({ ...customer, town: e.target.value })} style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
            <input required placeholder="Postcode *" value={customer.postcode} onChange={(e) => setCustomer({ ...customer, postcode: e.target.value })} style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <select aria-label="Delivery method" value={deliveryMethod} onChange={(e) => setDeliveryMethod(e.target.value)} style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }}>
              <option>Store Collection (Station)</option>
              <option>Standard UK Delivery</option>
            </select>
            <select aria-label="Preferred payment method" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }}>
              <option>Pay on Collection</option>
              <option>Card Payment (arranged by the shop)</option>
              <option>Bank Transfer</option>
            </select>
          </div>

          <textarea rows={2} placeholder="Order notes..." value={notes} onChange={(e) => setNotes(e.target.value)} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
          <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 14, cursor: 'pointer' }}>
            <input type="checkbox" checked={whatsappOptIn} onChange={(e) => setWhatsappOptIn(e.target.checked)} style={{ marginTop: 3 }} />
            <span>Also send my order confirmation on WhatsApp to my phone number</span>
          </label>

          <div style={{ background: '#f2fbfb', padding: 12, borderRadius: 6, border: '1px solid #bce8e9' }}>
            <div>Subtotal: <strong>£{cartTotal.toFixed(2)}</strong></div>
            <div>Delivery: <strong>£{shippingCost.toFixed(2)}</strong></div>
            <div style={{ fontSize: 18, color: '#005f62', marginTop: 4 }}>
              Total: <strong>£{(cartTotal + shippingCost).toFixed(2)}</strong>
            </div>
          </div>

          <p className="ec-checkout-payment-note" style={{ margin: 0, padding: 10, background: '#fff8e1', border: '1px solid #f0d58c', borderRadius: 6 }}>
            <strong>No payment is taken online.</strong> Your order is sent to the shop as awaiting confirmation.
            Our team will contact you to confirm it and arrange payment using your preferred method.
          </p>

          <button type="submit" disabled={submitting} className="ec-btn-details" style={{ padding: 12, fontSize: 15 }}>
            {submitting ? 'Placing Order...' : 'Place Order'}
          </button>
        </form>
      )}
    </Layout>
  );
}
