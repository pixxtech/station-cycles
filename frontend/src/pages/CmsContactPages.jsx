import React, { useEffect, useState, useLayoutEffect } from 'react';
import { useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import Skeleton from '../components/Skeleton';
import { api, API_BASE, assetUrl } from '../services/api';
import { peekStore, rememberStore, storeKey } from '../utils/storeCache';
import { setSeoMeta } from '../utils/seo';
import { docHref, GOOGLE_MAPS_URL, GOOGLE_REVIEW_URL, LEGACY_LINKS } from '../utils/links';

const REVIEWS_DOC_ID = 112; // /customer-review/info_112.html

/** Points customers to the shop's Google reviews: read them, or leave a new one. */
function GoogleReviewsPanel() {
  return (
    <section className="ec-google-reviews">
      <h2>Customer reviews of Station Bicycles</h2>
      <p>
        Bought a bike, had a repair or sold us your old bike? Your review helps other cyclists in Walthamstow
        find us. It only takes a minute.
      </p>
      <div className="ec-google-reviews-actions">
        <a className="ec-btn-details" href={GOOGLE_REVIEW_URL} target="_blank" rel="noreferrer">Write a Google review</a>
        <a className="ec-btn-details" href={GOOGLE_MAPS_URL} target="_blank" rel="noreferrer">Read our Google reviews</a>
      </div>
    </section>
  );
}

export function DocumentPageView({ legacyDocId }) {
  const { slug } = useParams();
  const lookupSlug = legacyDocId || slug || '';
  const [doc, setDoc] = useState(null);
  const [loading, setLoading] = useState(true);

  useLayoutEffect(() => {
    // Before the screen is drawn, so a page kept in memory never flashes its loading state.
    const url = `/store/docs/${lookupSlug}`;
    const key = storeKey(url);
    const apply = (res) => {
      const d = res.data?.doc || null;
      setDoc(d);
      if (d) {
        setSeoMeta({
          ...(res.data.seo || { title: d.metaTitle || d.title, description: d.metaDesc || d.title }),
          canonicalPath: docHref(d)
        });
      }
    };
    const kept = peekStore(key);
    if (kept) { apply(kept); setLoading(false); } else setLoading(true);
    let current = true;
    api.get(url)
      .then((res) => { rememberStore(key, res); if (current) apply(res); })
      .catch(() => { if (current && !kept) setDoc(null); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [lookupSlug]);

  return (
    <Layout showHero={false}>
      {loading && <Skeleton variant="page" label="Loading page" />}
      {!loading && !doc && (
        <div>
          <div className="ec-section-heading" style={{ marginTop: 0 }}>
            <h1 className="st-h1">Page Not Found</h1>
          </div>
          <p role="alert" style={{ marginTop: 12, fontSize: 13, lineHeight: 1.6 }}>
            This page could not be found. Please <a href="/contact">contact Station Bicycles</a> if you need help.
          </p>
        </div>
      )}
      {!loading && doc && (
        <div>
          <div className="ec-section-heading" style={{ marginTop: 0 }}>
            {/<h1[\s>]/i.test(doc.content || '') ? <span>{doc.title}</span> : <h1 className="st-h1">{doc.title}</h1>}
          </div>
          {(doc.image || doc.imageOne || doc.imageTwo) && (
            <div style={{ display: 'flex', gap: 11, marginTop: 10, flexWrap: 'wrap' }}>
              {(doc.image || doc.imageOne) && (
                <img
                  src={assetUrl((doc.image || doc.imageOne).includes('/') ? (doc.image || doc.imageOne) : `/images/uploads/docImages/${doc.image || doc.imageOne}`)}
                  alt={doc.title}
                  width="348"
                  height="348"
                  style={{ width: '48%', maxWidth: '49%', height: 'auto', aspectRatio: '1 / 1', objectFit: 'contain', display: 'block' }}
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
              )}
              {doc.imageTwo && (
                <img
                  src={assetUrl(doc.imageTwo.includes('/') ? doc.imageTwo : `/images/uploads/docImages/${doc.imageTwo}`)}
                  alt={`${doc.title} 2`}
                  width="348"
                  height="348"
                  style={{ width: '48%', maxWidth: '49%', height: 'auto', aspectRatio: '1 / 1', objectFit: 'contain', display: 'block' }}
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
              )}
            </div>
          )}
          {Number(doc.legacyDocId) === REVIEWS_DOC_ID && <GoogleReviewsPanel />}
          <div
            style={{ marginTop: 14, fontSize: 13, lineHeight: 1.65 }}
            dangerouslySetInnerHTML={{
              __html: (doc.content || '').replace(/src=["']\/?images\/uploads\//gi, `src="${API_BASE}/images/uploads/`)
            }}
          />
        </div>
      )}
    </Layout>
  );
}

export function ContactPage() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', subject: 'General Enquiry', message: '' });
  const [sent, setSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // The old contact form page (index.php?_a=contactus) used the "Contact Us" page's (docId 1) meta.
  useEffect(() => {
    setSeoMeta({ title: 'Contact Us | Station Bicycles', canonicalPath: LEGACY_LINKS.contactUs });
    api.get('/store/docs/1')
      .then((res) => {
        if (res.data?.seo) setSeoMeta({ ...res.data.seo, canonicalPath: LEGACY_LINKS.contactUs });
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    try {
      await api.post('/store/contact', form);
      setSent(true);
      setForm({ name: '', email: '', phone: '', subject: 'General Enquiry', message: '' });
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to send message. Please try again.');
    }
  };

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <h1 className="st-h1">Contact Us — Station Bicycles</h1>
      </div>

      <div style={{ display: 'flex', gap: 11, marginTop: 10, flexWrap: 'wrap' }}>
        <img
          src={assetUrl('/images/uploads/docImages/23112024160641_1.jpg')}
          alt="Station Bicycles Shop"
          width="348"
                  height="348"
                  style={{ width: '48%', maxWidth: '49%', height: 'auto', aspectRatio: '1 / 1', objectFit: 'contain', display: 'block' }}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
        <img
          src={assetUrl('/images/uploads/docImages/23112024160641_2.jpg')}
          alt="Station Bicycles Cycling"
          width="348"
                  height="348"
                  style={{ width: '48%', maxWidth: '49%', height: 'auto', aspectRatio: '1 / 1', objectFit: 'contain', display: 'block' }}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      </div>

      <div style={{ display: 'flex', gap: 20, marginTop: 14, flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 240, fontSize: 13, lineHeight: 1.6 }}>
          <h3 style={{ color: '#6e4701', marginBottom: 6 }}>Store Details</h3>
          <p><strong>Address:</strong> 1 Upper Walthamstow Road, London E17 3QG</p>
          <p><strong>Telephone:</strong> <a href="tel:02085206988">020 8520 6988</a></p>
          <p><strong>WhatsApp:</strong> +44 7460 306205</p>
          <p><strong>Email:</strong> info@stationbicycles.co.uk</p>
          <p style={{ marginTop: 8 }}><strong>Opening Hours (Open 7 Days):</strong></p>
          <p>Monday – Friday: 9:00am – 6:30pm</p>
          <p>Saturday: 9:00am – 6:00pm</p>
          <p>Sunday: 11:00am – 5:00pm</p>
          <p>Bank Holidays: 10:00am – 5:00pm</p>
        </div>

        <div style={{ flex: 1, minWidth: 260 }}>
          {sent ? (
            <div style={{ background: '#e6f7ea', border: '1px solid #2e7d32', padding: 14, borderRadius: 6, color: '#1b5e20' }}>
              Thank you! Your message has been sent to Station Bicycles.
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {errorMessage && <p role="alert" style={{ color: '#b71c1c' }}>{errorMessage}</p>}
              <input required placeholder="Your Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <input required type="email" placeholder="Your Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <input placeholder="Phone Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <input placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <textarea required rows={4} placeholder="Your Message *" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} style={{ padding: 8, border: '1px solid #ccc', borderRadius: 4 }} />
              <button type="submit" className="ec-btn-details" style={{ padding: 10 }}>Send Message</button>
            </form>
          )}
        </div>
      </div>
    </Layout>
  );
}
