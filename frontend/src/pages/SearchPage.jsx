import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { api, assetUrl, stripHtml } from '../services/api';
import { setSeoMeta } from '../utils/seo';
import { prodHref } from '../utils/links';

export default function SearchPage({ specialOnly = false, initialQuery = '' }) {
  const [params] = useSearchParams();
  const q = params.get('q') || initialQuery;
  const special = specialOnly ? 'true' : (params.get('special') || '');
  const [sort, setSort] = useState('featured');
  const [page, setPage] = useState(1);
  const [inStock, setInStock] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [data, setData] = useState({ products: [], pagination: { total: 0, pages: 1 } });
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setSeoMeta({
      title: special === 'true' ? 'Special Offers | Station Bicycles' : (q ? `Search: ${q} | Station Bicycles` : 'All Products | Station Bicycles'),
      description: special === 'true' ? 'Browse current special offers at Station Bicycles.' : 'Search bikes, parts and accessories at Station Bicycles.',
      canonicalPath: special === 'true' ? '/search?special=true' : (q ? `/search?q=${encodeURIComponent(q)}` : '/search')
    });
    setLoading(true);
    setErrorMessage('');
    api.get('/store/products', {
      params: {
        q, special, sort, page, limit: 24,
        inStock: inStock ? 'true' : undefined,
        minPrice: minPrice || undefined,
        maxPrice: maxPrice || undefined
      }
    })
      .then((res) => setData(res.data))
      .catch((error) => setErrorMessage(error.response?.data?.message || 'Search could not be completed. Please try again.'))
      .finally(() => setLoading(false));
  }, [q, special, sort, page, inStock, minPrice, maxPrice]);

  return (
    <Layout showHero={false}>
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <h1 className="st-h1">
          {special === 'true' ? 'Special Offers' : q ? `Search Results for "${q}"` : 'All Products'} ({data.pagination?.total || 0})
        </h1>
        <select
          value={sort}
          onChange={(e) => { setSort(e.target.value); setPage(1); }}
          style={{ padding: '4px 8px', borderRadius: 4, border: 'none', fontSize: 12 }}
        >
          <option value="featured">SORT: Featured</option>
          <option value="price_asc">Price (Low to High)</option>
          <option value="price_desc">Price (High to Low)</option>
          <option value="name_asc">Name (A to Z)</option>
          <option value="name_desc">Name (Z to A)</option>
          <option value="code_asc">Product Code (A to Z)</option>
        </select>
      </div>

      <div className="ec-product-filters">
        <label><input type="checkbox" checked={inStock} onChange={(e) => { setInStock(e.target.checked); setPage(1); }} /> In stock only</label>
        <label>Min price £<input type="number" min="0" step="0.01" value={minPrice} onChange={(e) => { setMinPrice(e.target.value); setPage(1); }} /></label>
        <label>Max price £<input type="number" min="0" step="0.01" value={maxPrice} onChange={(e) => { setMaxPrice(e.target.value); setPage(1); }} /></label>
      </div>

      {loading ? <p style={{ padding: 12 }}>Searching...</p> : errorMessage ? (
        <p role="alert" style={{ padding: 12 }}>{errorMessage}</p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
          {data.products?.map((prod) => {
            const hasSale = prod.salePrice > 0 && prod.salePrice < prod.price;
            const displayPrice = hasSale ? prod.salePrice : prod.price;
            return (
              <div
                key={prod._id}
                className="ec-product-list-row"
                style={{
                  display: 'flex', gap: 14, alignItems: 'center',
                  border: '1px solid #bce8e9', borderRadius: 6, padding: 10, background: '#fff'
                }}
              >
                <Link to={prodHref(prod)}>
                  <img
                    src={assetUrl(prod.image)}
                    alt={prod.name}
                    className="ec-product-list-image"
                    width="100"
                    height="80"
                    loading="lazy"
                    decoding="async"
                    style={{ width: 100, height: 80, objectFit: 'contain' }}
                    onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                  />
                </Link>
                <div className="ec-product-list-details" style={{ flex: 1 }}>
                  <Link
                    to={prodHref(prod)}
                    style={{ fontSize: 15, fontWeight: 'bold', color: '#005f62' }}
                  >
                    {prod.name}
                  </Link>
                  <p style={{ fontSize: 12, color: '#555', margin: '4px 0' }}>
                    {stripHtml(prod.description).slice(0, 140)}...
                  </p>
                  <div style={{ fontSize: 14, fontWeight: 'bold' }}>
                    {displayPrice > 0 ? `£${Number(displayPrice).toFixed(2)}` : 'Call for Price'}
                  </div>
                </div>
                <Link to={prodHref(prod)} className="ec-btn-details ec-product-list-button">
                  Details
                </Link>
              </div>
            );
          })}
        </div>
      )}

      {data.pagination?.pages > 1 && (
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 16 }}>
          {Array.from({ length: Math.min(10, data.pagination.pages) }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => setPage(p)}
              style={{
                padding: '6px 12px', borderRadius: 4, border: '1px solid #005f62',
                background: p === page ? '#005f62' : '#fff',
                color: p === page ? '#fff' : '#005f62', cursor: 'pointer'
              }}
            >
              {p}
            </button>
          ))}
        </div>
      )}
    </Layout>
  );
}
