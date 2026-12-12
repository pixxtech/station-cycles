import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';

const STATUS_COLOURS = { sent: '#1b5e20', pending: '#555', sending: '#555', failed: '#b26a00', dead: '#b00020' };
const KIND_LABELS = {
  'order-shop': 'Order → shop',
  'order-customer': 'Order → customer',
  'contact-shop': 'Contact form → shop',
  'booking-shop': 'Service booking → shop',
  'booking-customer': 'Service booking → customer'
};

// Notification email log: what was sent, what failed, and a retry button for failed emails.
export default function EmailLogSection({ canRetry, canManage, showMsg }) {
  const [emails, setEmails] = useState([]);
  const [config, setConfig] = useState(null);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(false);
  // showMsg is a new function on every parent render; keep it in a ref so it does not re-trigger loading.
  const msg = useRef(showMsg);
  msg.current = showMsg;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/email-outbox', { params: status ? { status } : {} });
      setEmails(res.data?.emails || []);
      setConfig(res.data?.config || null);
    } catch (err) {
      msg.current?.(`Could not load the email log: ${err.response?.data?.message || err.message}`, true);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { load(); }, [load]);

  const [switching, setSwitching] = useState(false);
  const setSendToAll = async (on) => {
    setSwitching(true);
    try {
      await api.put('/admin/email-settings', { sendToAll: on });
      msg.current?.(on ? 'Saved: emails from the test website now go to the real addresses, like the live website.' : 'Saved: emails from the test website go only to the test inbox.');
      load();
    } catch (err) {
      msg.current?.(err.response?.data?.message || err.message, true);
    } finally {
      setSwitching(false);
    }
  };

  const retry = async (id) => {
    try {
      await api.post(`/admin/email-outbox/${id}/retry`);
      msg.current?.('Email queued for another attempt.');
      setTimeout(load, 2000);
    } catch (err) {
      msg.current?.(err.response?.data?.message || 'Retry failed.', true);
    }
  };

  return (
    <>
      <h1 className="cc-page-title">Email Log</h1>
      {config && (
        <p style={{ margin: '0 0 8px', fontSize: 12 }}>
          Environment: <strong>{config.appEnv}</strong> · Sending: <strong>{config.emailMode}</strong>
          {config.emailMode === 'redirect' && !config.sendToAll && <> (every email goes to the test inbox {config.redirectTo})</>}{config.emailMode === 'redirect' && config.sendToAll && <> (switched to real addresses)</>}
          {!config.smtpConfigured && <strong style={{ color: '#b00020' }}> · SMTP is not configured</strong>}
        </p>
      )}
      {config && config.appEnv !== 'production' && config.emailMode === 'redirect' && canManage && (
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '0 0 10px', fontSize: 13, cursor: 'pointer' }}>
          <input type="checkbox" checked={config.sendToAll === true} disabled={switching} onChange={(e) => setSendToAll(e.target.checked)} style={{ marginTop: 3 }} />
          <span>
            <strong>Send emails to the real addresses, like the live website.</strong> Order and booking emails from the
            test website go to the customer&apos;s email and the shop&apos;s email instead of the test inbox. Switch off again after testing.
            {config.sendToAll && <strong style={{ color: '#b26a00' }}> On: anyone whose email is typed in a test booking or order gets the email.</strong>}
          </span>
        </label>
      )}
      <div style={{ marginBottom: 8, display: 'flex', gap: 8, alignItems: 'center' }}>
        <label htmlFor="email-status">Show:</label>
        <select id="email-status" className="cc-textbox" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          <option value="failed">Failed (will retry)</option>
          <option value="dead">Failed (gave up)</option>
          <option value="pending">Waiting</option>
          <option value="sent">Sent</option>
        </select>
        <button type="button" className="cc-btn-secondary" onClick={load} disabled={loading}>{loading ? 'Loading…' : 'Refresh'}</button>
      </div>
      <table className="cc-main-table">
        <thead>
          <tr><th colSpan={6} className="cc-td-title">Notification emails ({emails.length}, newest first)</th></tr>
          <tr className="cc-sub-head"><th>Created</th><th>Type</th><th>Reference</th><th>To</th><th>Status</th><th>Action</th></tr>
        </thead>
        <tbody>
          {emails.length === 0 ? (
            <tr><td colSpan={6} className="cc-td-odd" style={{ textAlign: 'center', color: '#666' }}>No emails.</td></tr>
          ) : emails.map((e, idx) => (
            <tr key={e._id} className={idx % 2 === 0 ? 'cc-td-odd' : 'cc-td-even'}>
              <td>{new Date(e.createdAt).toLocaleString('en-GB')}</td>
              <td>{KIND_LABELS[e.kind] || e.kind}</td>
              <td>{e.reference}</td>
              <td>{e.to}{e.redirected && <div style={{ fontSize: 10 }}>delivered to test inbox</div>}</td>
              <td>
                <strong style={{ color: STATUS_COLOURS[e.status] || '#333' }}>{e.status}</strong>
                <div style={{ fontSize: 10 }}>
                  attempts {e.attempts}
                  {e.sentAt && <> · sent {new Date(e.sentAt).toLocaleString('en-GB')}</>}
                  {e.status === 'failed' && e.nextAttemptAt && <> · next try {new Date(e.nextAttemptAt).toLocaleTimeString('en-GB')}</>}
                </div>
                {e.lastError && <div style={{ fontSize: 10, color: '#b00020' }}>{e.lastError}</div>}
              </td>
              <td>
                {(e.status === 'failed' || e.status === 'dead') && canRetry
                  ? <button type="button" className="cc-btn-secondary" onClick={() => retry(e._id)}>Retry now</button>
                  : '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
