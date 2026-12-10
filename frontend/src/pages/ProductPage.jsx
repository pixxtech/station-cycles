import React, { useEffect, useState, useLayoutEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { api, assetUrl } from '../services/api';
import { peekStore, rememberStore, storeKey } from '../utils/storeCache';
import { useStore } from '../context/StoreContext';
import { setSeoMeta } from '../utils/seo';
import { catHref, prodHref } from '../utils/links';
import { descriptionHtml } from '../utils/plainTextHtml';

export default function ProductPage({ legacyId }) {
  const { id } = useParams();
  const lookupId = legacyId || id;
  const { addToCart } = useStore();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [breadcrumb, setBreadcrumb] = useState([]);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [activeImg, setActiveImg] = useState('');
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [lightbox, setLightbox] = useState(false);

  const [revForm, setRevForm] = useState({ name: '', email: '', title: '', review: '', rating: 5 });
  const [revMsg, setRevMsg] = useState('');

  useLayoutEffect(() => {
    // Before the screen is drawn, so a page kept in memory never flashes its loading state.
    const url = `/store/products/${lookupId}`;
    const key = storeKey(url);
    const apply = (res) => {
        if (res.data?.product) {
          const p = res.data.product;
          setProduct(p);
          setBreadcrumb(res.data.breadcrumb || []);
          setRelatedProducts(res.data.relatedProducts || []);
          setReviews(res.data.reviews || []);
          setActiveImg(p.image || p.galleryImages?.[0] || '');
          setSeoMeta({
            ...(res.data.seo || { title: p.metaTitle || p.name, description: p.metaDesc || p.name }),
            canonicalPath: prodHref(p)
          });
        }
    };
    const kept = peekStore(key);
    setLoadError('');
    if (kept) { apply(kept); setLoading(false); } else setLoading(true);
    let current = true;
    api.get(url)
      .then((res) => { rememberStore(key, res); if (current) apply(res); })
      .catch((error) => {
        if (!current || kept) return;
        setProduct(null);
        setLoadError(error.response?.data?.message || 'Could not load this product. Please try again.');
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [lookupId]);

  const handleAdd = () => {
    if (!product) return;
    addToCart(product, qty);
    navigate('/cart');
  };

  const submitReview = async (e) => {
    e.preventDefault();
    setRevMsg('');
    try {
      const res = await api.post(`/store/products/${product._id}/reviews`, revForm);
      if (res.data?.review) {
        setRevForm({ name: '', email: '', title: '', review: '', rating: 5 });
        setRevMsg('Thank you! Your review has been submitted for approval.');
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Failed to submit review');
    }
  };

  if (loading) return <Layout><p>Loading product...</p></Layout>;
  if (!product) return <Layout><p role="alert">{loadError || 'Product not found.'}</p></Layout>;

  const hasSale = product.salePrice > 0 && product.salePrice < product.price;
  const finalPrice = hasSale ? product.salePrice : product.price;
  const savedAmt = hasSale ? product.price - product.salePrice : 0;
  const savedPct = hasSale && product.price > 0 ? Math.round((savedAmt / product.price) * 100) : 0;
  const outOfStock = product.useStockLevel && product.stockLevel <= 0;
  const unavailable = !product.purchasable || outOfStock;
  const gallery = product.galleryImages?.length ? product.galleryImages : [product.image].filter(Boolean);

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>{product.name}</span>
      </div>

      {/* Breadcrumb */}
      <div style={{ padding: '8px 4px', fontSize: 12, color: '#555' }}>
        <strong>Location:</strong>{' '}
        <Link to="/" style={{ color: '#005f62' }}>Home</Link>
        {breadcrumb.map((b) => (
          <span key={b._id}>
            {' > '}
            <Link to={catHref(b)} style={{ color: '#005f62' }}>
              {b.name}
            </Link>
          </span>
        ))}
        <span>{' > '}{product.name}</span>
      </div>

      <div style={{ display: 'flex', gap: 20, marginTop: 10, flexWrap: 'wrap' }}>
        {/* Left: Image & Thumbnails */}
        <div style={{ width: 280, maxWidth: '100%' }}>
          <div
            onClick={() => setLightbox(true)}
            style={{
              border: '1px solid #bce8e9', borderRadius: 6, padding: 10,
              background: '#fff', textAlign: 'center', cursor: 'zoom-in',
              minHeight: 240, display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}
          >
            <img
              src={assetUrl(activeImg)}
              alt={product.name}
              style={{ maxWidth: '100%', maxHeight: 240, objectFit: 'contain' }}
              onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
            />
          </div>
          <div style={{ textAlign: 'center', marginTop: 4 }}>
            <button
              onClick={() => setLightbox(true)}
              style={{ background: 'none', border: 'none', color: '#005f62', textDecoration: 'underline', cursor: 'pointer', fontSize: 12 }}
            >
              View large image
            </button>
          </div>
          {gallery.length > 1 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {gallery.map((g, i) => (
                <img
                  key={i}
                  src={assetUrl(g)}
                  alt={`${product.name} - photo ${i + 1}`}
                  width="54"
                  height="46"
                  onClick={() => setActiveImg(g)}
                  style={{
                    width: 54, height: 46, objectFit: 'contain',
                    border: activeImg === g ? '2px solid #005f62' : '1px solid #ccc',
                    borderRadius: 4, cursor: 'pointer', background: '#fff'
                  }}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right: Info, Price, Add to Bag */}
        <div style={{ flex: 1, minWidth: 240 }}>
          <h2 style={{ color: '#005f62', fontSize: 20, marginBottom: 8 }}>{product.name}</h2>
          {product.productCode && (
            <p style={{ fontSize: 12, color: '#666', marginBottom: 8 }}>
              <strong>Product Code:</strong> {product.productCode}
            </p>
          )}

          <div style={{ background: '#f2fbfb', border: '1px solid #bce8e9', borderRadius: 6, padding: 12, marginBottom: 12 }}>
            {hasSale && (
              <div style={{ fontSize: 13, color: '#666' }}>
                Normal Price: <span style={{ textDecoration: 'line-through' }}>£{Number(product.price).toFixed(2)}</span>
              </div>
            )}
            <div style={{ fontSize: 22, fontWeight: 'bold', color: '#005f62' }}>
              Your Price: {finalPrice > 0 ? `£${Number(finalPrice).toFixed(2)}` : 'Call 020 8520 6988'}
            </div>
            {hasSale && (
              <div style={{ fontSize: 12, color: '#2e7d32', fontWeight: 'bold', marginTop: 4 }}>
                You Saved: £{savedAmt.toFixed(2)} ({savedPct}% Saved)
              </div>
            )}
          </div>

          {unavailable ? (
            <div style={{ color: '#c62828', fontWeight: 'bold', marginBottom: 12 }}>
              {!product.purchasable ? 'This product is not currently available to purchase.' : 'Out of Stock — Call 020 8520 6988 to check availability'}
            </div>
          ) : (
            finalPrice > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
                <label style={{ fontWeight: 'bold' }}>Qty:</label>
                <input
                  type="number"
                  min={1}
                  max={product.useStockLevel ? product.stockLevel : undefined}
                  value={qty}
                  onChange={(e) => setQty(Math.min(product.useStockLevel ? product.stockLevel : Infinity, Math.max(1, Number(e.target.value) || 1)))}
                  style={{ width: 60, padding: 6, border: '1px solid #ccc', borderRadius: 4 }}
                />
                <button
                  onClick={handleAdd}
                  className="ec-btn-details"
                  style={{ padding: '9px 18px', fontSize: 14 }}
                >
                  Add to Bag
                </button>
              </div>
            )
          )}

          {/* Specifications Table */}
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 14, fontSize: 12 }}>
            <tbody>
              {product.productCode && (
                <tr style={{ borderBottom: '1px solid #e0f2f2' }}>
                  <td style={{ padding: '5px 8px', fontWeight: 'bold', color: '#005f62', width: 130, background: '#f5fbfb' }}>Product Code</td>
                  <td style={{ padding: '5px 8px' }}>{product.productCode}</td>
                </tr>
              )}
              {(product.brand || breadcrumb[breadcrumb.length - 1]?.name) && (
                <tr style={{ borderBottom: '1px solid #e0f2f2' }}>
                  <td style={{ padding: '5px 8px', fontWeight: 'bold', color: '#005f62', background: '#f5fbfb' }}>Brand / Category</td>
                  <td style={{ padding: '5px 8px' }}>{product.brand || breadcrumb[breadcrumb.length - 1]?.name}</td>
                </tr>
              )}
              {product.bikeType && (
                <tr style={{ borderBottom: '1px solid #e0f2f2' }}>
                  <td style={{ padding: '5px 8px', fontWeight: 'bold', color: '#005f62', background: '#f5fbfb' }}>Condition / Type</td>
                  <td style={{ padding: '5px 8px' }}>{product.bikeType}</td>
                </tr>
              )}
              <tr style={{ borderBottom: '1px solid #e0f2f2' }}>
                <td style={{ padding: '5px 8px', fontWeight: 'bold', color: '#005f62', background: '#f5fbfb' }}>Availability</td>
                <td style={{ padding: '5px 8px', color: outOfStock ? '#c62828' : '#2e7d32', fontWeight: 'bold' }}>
                  {outOfStock ? 'Out of Stock (Call 020 8520 6988)' : (product.useStockLevel ? `In Stock (${product.stockLevel})` : 'In Stock')}
                </td>
              </tr>
              {(product.specifications || []).filter((s) => s.label && s.value).map((spec, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid #e0f2f2' }}>
                  <td style={{ padding: '5px 8px', fontWeight: 'bold', color: '#005f62', background: '#f5fbfb' }}>{spec.label}</td>
                  <td style={{ padding: '5px 8px' }}>{spec.value}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Description / Spec */}
          <div
            className="ec-rich-text"
            style={{ fontSize: 13, lineHeight: 1.55, color: '#333' }}
            dangerouslySetInnerHTML={{ __html: descriptionHtml(product.description) || '<p>No additional description available.</p>' }}
          />
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <div style={{ marginTop: 20 }}>
          <div className="ec-section-heading">
            <span>Related Products</span>
          </div>
          <div className="ec-grid-4">
            {relatedProducts.map((rp) => {
              const rpSale = rp.salePrice > 0 && rp.salePrice < rp.price;
              const rpPrice = rpSale ? rp.salePrice : rp.price;
              return (
                <div key={rp._id} className="ec-prod-card">
                  <Link to={prodHref(rp)}>
                    <div className="ec-prod-title">{rp.name}</div>
                    <img
                      src={assetUrl(rp.image)}
                      alt={rp.name}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                    />
                  </Link>
                  <div className="ec-prod-price">
                    {rpPrice > 0 ? `£${Number(rpPrice).toFixed(2)}` : ''}
                  </div>
                  <Link to={prodHref(rp)} className="ec-btn-details">
                    Details
                  </Link>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reviews */}
      <div className="ec-section-heading">
        <span>Customer Reviews ({reviews.length})</span>
      </div>
      <div style={{ marginTop: 12 }}>
        {reviews.length === 0 && <p style={{ color: '#666' }}>Be the first to review this product!</p>}
        {reviews.map((r) => (
          <div key={r._id} style={{ borderBottom: '1px solid #e0e0e0', padding: '10px 0' }}>
            <div style={{ fontWeight: 'bold', color: '#005f62' }}>
              {'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)} — {r.title}
            </div>
            <div style={{ fontSize: 11, color: '#666', marginBottom: 4 }}>By {r.name}</div>
            <p style={{ fontSize: 13 }}>{r.review}</p>
          </div>
        ))}

        <form onSubmit={submitReview} style={{ marginTop: 16, background: '#f9f9f9', padding: 14, borderRadius: 6, border: '1px solid #ddd' }}>
          <h4 style={{ marginBottom: 8, color: '#005f62' }}>Write a Review</h4>
          {revMsg && <p style={{ color: '#2e7d32', fontWeight: 'bold', marginBottom: 8 }}>{revMsg}</p>}
          <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
            <input
              required
              placeholder="Your Name *"
              value={revForm.name}
              onChange={(e) => setRevForm({ ...revForm, name: e.target.value })}
              style={{ flex: 1, padding: 7, border: '1px solid #ccc', borderRadius: 4 }}
            />
            <select
              value={revForm.rating}
              onChange={(e) => setRevForm({ ...revForm, rating: Number(e.target.value) })}
              style={{ padding: 7, border: '1px solid #ccc', borderRadius: 4 }}
            >
              <option value={5}>5 Stars</option>
              <option value={4}>4 Stars</option>
              <option value={3}>3 Stars</option>
              <option value={2}>2 Stars</option>
              <option value={1}>1 Star</option>
            </select>
          </div>
          <input
            required
            placeholder="Review Title *"
            value={revForm.title}
            onChange={(e) => setRevForm({ ...revForm, title: e.target.value })}
            style={{ width: '100%', padding: 7, border: '1px solid #ccc', borderRadius: 4, marginBottom: 8 }}
          />
          <textarea
            required
            rows={3}
            placeholder="Your review *"
            value={revForm.review}
            onChange={(e) => setRevForm({ ...revForm, review: e.target.value })}
            style={{ width: '100%', padding: 7, border: '1px solid #ccc', borderRadius: 4, marginBottom: 8 }}
          />
          <button type="submit" className="ec-btn-details">Submit Review</button>
        </form>
      </div>

      {/* Lightbox */}
      {lightbox && (
        <div
          onClick={() => setLightbox(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3000, padding: 20
          }}
        >
          <img src={assetUrl(activeImg)} alt={product.name} style={{ maxWidth: '90%', maxHeight: '90%', background: '#fff', padding: 10, borderRadius: 6 }} />
        </div>
      )}
    </Layout>
  );
}
