import React, { useState } from 'react';
import { api } from '../services/api';
import { useStore } from '../context/StoreContext';

export default function ServiceBookingModal() {
  const { serviceModalOpen, setServiceModalOpen } = useStore();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    bikeModel: '',
    servicePackage: 'Basic Service (£45)',
    preferredDate: '',
    notes: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [doneMsg, setDoneMsg] = useState('');

  if (!serviceModalOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setDoneMsg('');
    try {
      await api.post('/store/service-booking', form);
      setDoneMsg('Thank you! Your bike service booking has been received. We will contact you shortly.');
      setForm({ name: '', email: '', phone: '', bikeModel: '', servicePackage: 'Basic Service (£45)', preferredDate: '', notes: '' });
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit booking');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 16
    }}>
      <div style={{
        background: '#fff', borderRadius: 8, width: '100%', maxWidth: 460,
        border: '2px solid #005f62', overflow: 'hidden', boxShadow: '0 8px 30px rgba(0,0,0,0.3)'
      }}>
        <div style={{
          background: '#005f62', color: '#fff', padding: '12px 16px',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center'
        }}>
          <h3 style={{ fontSize: 16 }}>Book A Bike Service - Station Bicycles</h3>
          <button
            onClick={() => { setServiceModalOpen(false); setDoneMsg(''); }}
            style={{ background: 'none', border: 'none', color: '#fff', fontSize: 18, cursor: 'pointer' }}
          >
            ✕
          </button>
        </div>

        <div style={{ padding: 16 }}>
          {doneMsg ? (
            <div style={{ background: '#e6f7ea', border: '1px solid #2e7d32', padding: 12, borderRadius: 6, color: '#1b5e20' }}>
              {doneMsg}
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                required
                placeholder="Your Full Name *"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  required
                  type="email"
                  placeholder="Email Address *"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }}
                />
                <input
                  required
                  placeholder="Phone Number *"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  style={{ flex: 1, padding: 8, border: '1px solid #ccc', borderRadius: 4 }}
                />
              </div>
              <input
                placeholder="Bike Make / Model (e.g. Giant Talon)"
                value={form.bikeModel}
                onChange={(e) => setForm({ ...form, bikeModel: e.target.value })}
                style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }}
              />
              <select
                value={form.servicePackage}
                onChange={(e) => setForm({ ...form, servicePackage: e.target.value })}
                style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }}
              >
                <option>Basic Service (£45)</option>
                <option>General Service (£65)</option>
                <option>Full Service (£90)</option>
                <option>Custom Repair / Quote</option>
              </select>
              <input
                type="date"
                value={form.preferredDate}
                onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }}
              />
              <textarea
                rows={3}
                placeholder="Describe any issues or notes..."
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }}
              />
              <button
                type="submit"
                disabled={submitting}
                className="ec-btn-details"
                style={{ padding: '10px', fontSize: 14 }}
              >
                {submitting ? 'Submitting...' : 'Confirm Service Booking'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
