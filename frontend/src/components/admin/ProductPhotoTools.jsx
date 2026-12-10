import React, { useEffect, useRef, useState } from 'react';
import { api, assetUrl } from '../../services/api';

// Phones and tablets open their own camera app from a file input; computers use the webcam in a popup.
const isTouchDevice = () => window.matchMedia?.('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);

/** Shrinks a photo (File or image URL) to a JPEG no larger than `max` pixels and returns its base64. */
export async function photoToBase64(source, max = 1568) {
  const blob = source instanceof Blob ? source : await fetch(source, { mode: 'cors' }).then((r) => {
    if (!r.ok) throw new Error('Could not load the photo.');
    return r.blob();
  });
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
  return dataUrl.slice(dataUrl.indexOf(',') + 1);
}

function CameraModal({ onClose, onCapture }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    let cancelled = false;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })
      .then((stream) => {
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        videoRef.current.srcObject = stream;
        videoRef.current.play().then(() => setReady(true)).catch(() => setReady(true));
      })
      .catch((e) => setError(e?.name === 'NotAllowedError'
        ? 'Camera permission was blocked. Allow the camera in the browser (the camera icon in the address bar) and try again.'
        : 'No camera was found on this computer.'));
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current(); };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKey);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const capture = () => {
    const v = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext('2d').drawImage(v, 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      onCapture(new File([blob], `camera-${Date.now()}.jpg`, { type: 'image/jpeg' }));
      onClose();
    }, 'image/jpeg', 0.9);
  };

  return (
    <div className="ppt-modal" role="dialog" aria-modal="true" aria-label="Take a photo">
      <div className="ppt-modal-box">
        {error ? <p className="ppt-error">{error}</p> : <video ref={videoRef} playsInline muted className="ppt-video" />}
        <div className="ppt-modal-actions">
          <button type="button" className="cc-button" onClick={onClose}>Cancel</button>
          {!error && <button type="button" className="cc-button ppt-primary" disabled={!ready} onClick={capture}>📸 Take Photo</button>}
        </div>
      </div>
    </div>
  );
}

/**
 * Camera button and "Suggest with AI" for the product form.
 * @param {{ image: string, canUpload: boolean, onFile: (file: File) => Promise<void>, onApply: (s: object, mode: string) => void }} props
 */
export default function ProductPhotoTools({ image, canUpload, onFile, onApply }) {
  const captureRef = useRef(null);
  const lastFile = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [aiEnabled, setAiEnabled] = useState(null);
  const [busy, setBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [suggestion, setSuggestion] = useState(null);

  useEffect(() => {
    api.get('/admin/products/ai-status').then((r) => setAiEnabled(Boolean(r.data?.enabled))).catch(() => setAiEnabled(false));
  }, []);

  const takePhoto = () => {
    if (!isTouchDevice() && navigator.mediaDevices?.getUserMedia) setCameraOpen(true);
    else captureRef.current?.click();
  };

  const gotFile = async (file) => {
    if (!file) return;
    lastFile.current = file;
    setSuggestion(null);
    await onFile(file);
  };

  const askAi = async () => {
    setAiError('');
    setSuggestion(null);
    setBusy(true);
    try {
      const source = lastFile.current || (image ? assetUrl(image) : null);
      if (!source) throw new Error('Upload or take a photo first.');
      let body;
      try {
        body = { image: await photoToBase64(source), mediaType: 'image/jpeg' };
      } catch (e) {
        if (lastFile.current || !image) throw e;
        body = { imageUrl: image }; // the browser could not read it (other domain): the server loads it instead
      }
      const res = await api.post('/admin/products/ai-suggest', body, { timeout: 120000 });
      setSuggestion(res.data.suggestion);
    } catch (err) {
      setAiError(err.response?.data?.message || err.message || 'AI suggestion failed.');
    } finally {
      setBusy(false);
    }
  };

  const specs = suggestion?.specs || {};
  const specRows = suggestion ? [
    ['Make', specs.make], ['Model', specs.model], ['Type', specs.bike_type], ['Frame', specs.frame_material],
    ['Frame size', specs.frame_size], ['Gears', specs.gears], ['Brakes', specs.brakes], ['Wheels', specs.wheel_size],
    ['Tyres', specs.tyre_size], ['Suspension', specs.suspension], ['Colour', specs.colour]
  ].filter(([, v]) => v) : [];

  return (
    <div className="ppt">
      <div className="ppt-buttons">
        {canUpload && (
          <>
            <button type="button" className="cc-button" onClick={takePhoto}>📷 Take Photo</button>
            <input
              ref={captureRef}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              onChange={(e) => { gotFile(e.target.files?.[0]); e.target.value = ''; }}
            />
          </>
        )}
        {aiEnabled && (
          <button type="button" className="cc-button ppt-ai" disabled={busy || (!image && !lastFile.current)} onClick={askAi} title="Let AI look at the photo and suggest the name, description and details">
            {busy ? <><span className="ppt-spin" aria-hidden="true" /> AI is looking at the photo…</> : '✨ Suggest with AI'}
          </button>
        )}
        {aiEnabled === false && <span className="ppt-note">AI suggestions: not set up on the server yet.</span>}
      </div>

      {aiError && <p className="ppt-error" role="alert">{aiError}</p>}

      {suggestion && (
        <div className="ppt-result">
          <div className="ppt-result-head">
            <strong>✨ AI suggestion</strong>
            <span>Please check every detail before saving: AI guesses from the photo.</span>
          </div>
          <div className="ppt-grid">
            <div>
              <div className="ppt-label">Product name</div>
              <div className="ppt-value">{suggestion.product_name || '—'}</div>
              <div className="ppt-label">Category</div>
              <div className="ppt-value">{suggestion.category || '— (choose by hand)'}</div>
              <div className="ppt-label">Brand / Condition</div>
              <div className="ppt-value">{suggestion.brand || '—'} / {suggestion.condition || '—'}</div>
              {specRows.length > 0 && (
                <table className="ppt-specs"><tbody>
                  {specRows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}
                </tbody></table>
              )}
            </div>
            <div>
              <div className="ppt-label">Description preview</div>
              <div className="ppt-desc ec-rich-text" dangerouslySetInnerHTML={{ __html: suggestion.descriptionHtml }} />
              <div className="ppt-label">SEO title / description / keywords</div>
              <div className="ppt-value small">{suggestion.seo_title}<br />{suggestion.seo_description}<br /><em>{suggestion.seo_keywords}</em></div>
            </div>
          </div>
          {suggestion.check_before_listing?.length > 0 && (
            <div className="ppt-check">
              <strong>Check by hand:</strong>
              <ul>{suggestion.check_before_listing.map((c) => <li key={c}>{c}</li>)}</ul>
            </div>
          )}
          <div className="ppt-result-actions">
            <button type="button" className="cc-button ppt-primary" onClick={() => onApply(suggestion, 'all')}>Use all suggestions</button>
            <button type="button" className="cc-button" onClick={() => onApply(suggestion, 'description')}>Use description only</button>
            <button type="button" className="cc-button" onClick={() => setSuggestion(null)}>Close</button>
          </div>
        </div>
      )}

      {cameraOpen && <CameraModal onClose={() => setCameraOpen(false)} onCapture={gotFile} />}
    </div>
  );
}
