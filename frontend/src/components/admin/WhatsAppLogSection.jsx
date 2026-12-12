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
const LINK_TEXT = {
  off: 'not linked',
  connecting: 'connecting…',
  qr: 'waiting for the QR code to be scanned',
  open: 'linked and connected',
  'logged-out': 'unlinked from the phone',
  unavailable: 'not available on this server'
};
const MODE_TEXT = {
  preview: 'not connected yet: messages are only shown here, nothing is sent',
  redirect: 'test: every message goes only to the test number',
  live: 'live: messages go to the shop and to customers who asked for them'
};

// WhatsApp message log: what was sent, what failed, and (before WhatsApp is connected) what would be sent.
// Link a WhatsApp number by scanning a QR code (used when Meta's official setup is not configured).
function QrLinkPanel({ canManage, showMsg, onChange }) {
  const [link, setLink] = useState(null);
  const [busy, setBusy] = useState(false);
  const msg = useRef(showMsg);
  msg.current = showMsg;

  const load = useCallback(async () => {
    try {
      const res = await api.get('/admin/whatsapp-link');
      setLink(res.data?.link || null);
    } catch (err) {
      if (err.response?.status !== 403) msg.current?.(`Could not load the WhatsApp link: ${err.response?.data?.message || err.message}`, true);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  // While a QR code is shown or the link is coming up, check again every 3 seconds.
  useEffect(() => {
    if (!link || !['qr', 'connecting'].includes(link.state)) return undefined;
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [link, load]);
  const wasOpen = useRef(false);
  useEffect(() => {
    const open = link?.state === 'open';
    if (open !== wasOpen.current) { wasOpen.current = open; onChange?.(); }
  }, [link, onChange]);

  const act = async (path, confirmText) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      const res = await api.post(`/admin/whatsapp-link/${path}`);
      setLink(res.data?.link || null);
    } catch (err) {
      msg.current?.(err.response?.data?.message || err.message, true);
    } finally {
      setBusy(false);
    }
  };

  if (!link) return null;
  return (
    <table className="cc-main-table" style={{ marginBottom: 12 }}>
      <thead><tr><th className="cc-td-title">Link WhatsApp by QR code</th></tr></thead>
      <tbody>
        <tr className="cc-td-odd">
          <td>
            <p style={{ margin: '0 0 6px' }}>
              Status: <strong>{LINK_TEXT[link.state] || link.state}</strong>
              {link.number && <> · number <strong>{link.number}</strong></>}
            </p>
            {link.lastError && <p style={{ margin: '0 0 6px', color: '#b00020', fontSize: 12 }}>{link.lastError}</p>}
            {link.state === 'qr' && link.qrImage && (
              <div style={{ margin: '6px 0' }}>
                <img src={link.qrImage} alt="WhatsApp QR code" width={260} height={260} style={{ background: '#fff', padding: 6, border: '1px solid #ccc' }} />
                <p style={{ fontSize: 12, margin: '6px 0 0' }}>On the phone: WhatsApp → ⋮ / Settings → <strong>Linked devices</strong> → <strong>Link a device</strong>, then point the camera at this code. The code changes every few seconds; this page follows it.</p>
              </div>
            )}
            {canManage && (
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                {link.state !== 'open' && link.state !== 'qr' && link.state !== 'unavailable' && (
                  <button type="button" className="cc-btn-secondary" disabled={busy} onClick={() => act('connect')}>{busy ? 'Starting…' : link.linked ? 'Reconnect' : 'Connect (show QR code)'}</button>
                )}
                {(link.linked || link.state === 'qr') && (
                  <button type="button" className="cc-btn-secondary" disabled={busy} onClick={() => act('unlink', 'Unlink this WhatsApp number from the website? Messages will stop until it is linked again.')}>Unlink</button>
                )}
              </div>
            )}
            <p style={{ fontSize: 11, color: '#666', margin: '8px 0 0' }}>
              This uses an unofficial connection (like WhatsApp Web). WhatsApp may block a number that sends automated
              messages, so a separate number is safest. When Meta&apos;s official setup is added, the website uses that instead.
            </p>
          </td>
        </tr>
      </tbody>
    </table>
  );
}

export default function WhatsAppLogSection({ canRetry, canManage, showMsg }) {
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
      {config?.provider !== 'cloud' && <QrLinkPanel canManage={canManage} showMsg={showMsg} onChange={load} />}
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
