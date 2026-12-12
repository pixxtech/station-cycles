import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';

const STATUS_COLOURS = { sent: '#1b5e20', preview: '#00557a', pending: '#555', sending: '#555', failed: '#b26a00', dead: '#b00020' };
const STATUS_LABELS = { preview: 'not sent (WhatsApp not connected)', pending: 'waiting', sending: 'sending', sent: 'sent', failed: 'failed (will retry)', dead: 'failed (gave up)' };
const KIND_LABELS = {
  'order-shop': 'Order → shop',
  'order-customer': 'Order → customer',
  'booking-shop': 'Service booking → shop',
  'booking-customer': 'Service booking → customer'
};
const MODE_TEXT = {
  preview: 'not connected yet: messages are only shown here, nothing is sent',
  redirect: 'test: every message goes to the test number',
  live: 'live: messages go to the shop and to customers who asked for them'
};

// WhatsApp message log: what was sent, what failed, and (before WhatsApp is connected) what would be sent.
export default function WhatsAppLogSection({ canRetry, showMsg }) {
  const [messages, setMessages] = useState([]);
  const [config, setConfig] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [loading, setLoading] = useState(false);
  const msg = useRef(showMsg);
  msg.current = showMsg;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/whatsapp-outbox');
      setMessages(res.data?.messages || []);
      setConfig(res.data?.config || null);
      setTemplates(res.data?.templates || []);
    } catch (err) {
      msg.current?.(`Could not load the WhatsApp log: ${err.response?.data?.message || err.message}`, true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const retry = async (id) => {
    try {
      await api.post(`/admin/whatsapp-outbox/${id}/retry`);
      msg.current?.('Message queued for another attempt.');
      setTimeout(load, 2000);
    } catch (err) {
      msg.current?.(err.response?.data?.message || 'Retry failed.', true);
    }
  };

  return (
    <>
      <h1 className="cc-page-title">WhatsApp Log</h1>
      {config && (
        <p style={{ margin: '0 0 8px', fontSize: 12 }}>
          Environment: <strong>{config.appEnv}</strong> · WhatsApp: <strong>{MODE_TEXT[config.mode] || config.mode}</strong>
          {config.redirectTo && <> ({config.redirectTo})</>}
          {' · '}Shop number: <strong>{config.shopNumber || 'not set'}</strong>
        </p>
      )}
      <div style={{ marginBottom: 8, display: 'flex', gap: 8 }}>
        <button type="button" className="cc-btn-secondary" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
        <button type="button" className="cc-btn-secondary" onClick={() => setShowTemplates((v) => !v)}>{showTemplates ? 'Hide' : 'Show'} message templates for Meta</button>
      </div>
      {showTemplates && (
        <table className="cc-main-table" style={{ marginBottom: 12 }}>
          <thead>
            <tr><th colSpan={3} className="cc-td-title">Create these in WhatsApp Manager (category Utility, language English (UK))</th></tr>
            <tr className="cc-sub-head"><th>Used for</th><th>Template name</th><th>Body text</th></tr>
          </thead>
          <tbody>
            {templates.map((t, idx) => (
              <tr key={t.name} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
                <td>{KIND_LABELS[t.kind] || t.kind}</td>
                <td><code>{t.name}</code></td>
                <td style={{ whiteSpace: 'pre-wrap' }}>{t.body}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <table className="cc-main-table">
        <thead>
          <tr><th colSpan={6} className="cc-td-title">WhatsApp messages ({messages.length}, newest first)</th></tr>
          <tr className="cc-sub-head"><th>Created</th><th>Type</th><th>To</th><th>Message</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {messages.length === 0 ? (
            <tr><td colSpan={6} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No WhatsApp messages yet.</td></tr>
          ) : messages.map((m, idx) => (
            <tr key={m._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
              <td>{new Date(m.createdAt).toLocaleString('en-GB')}</td>
              <td>{KIND_LABELS[m.kind] || m.kind}<div style={{ fontSize: 10 }}>{m.reference}</div></td>
              <td>{m.to}{m.redirected && <div style={{ fontSize: 10 }}>sent to test number {m.deliveredTo}</div>}</td>
              <td style={{ maxWidth: 380, fontSize: 12 }}>{m.preview}</td>
              <td>
                <strong style={{ color: STATUS_COLOURS[m.status] || '#333' }}>{STATUS_LABELS[m.status] || m.status}</strong>
                {m.status !== 'preview' && <div style={{ fontSize: 10 }}>attempts {m.attempts}{m.sentAt && <> · sent {new Date(m.sentAt).toLocaleString('en-GB')}</>}</div>}
                {m.lastError && <div style={{ fontSize: 10, color: '#b00020' }}>{m.lastError}</div>}
              </td>
              <td>
                {(m.status === 'failed' || m.status === 'dead') && canRetry
                  ? <button type="button" className="cc-btn-secondary" onClick={() => retry(m._id)}>Retry now</button>
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
