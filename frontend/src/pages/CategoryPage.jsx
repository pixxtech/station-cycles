import React, { useEffect, useState, useLayoutEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { api, assetUrl, stripHtml } from '../services/api';
import { peekStore, rememberStore, storeKey } from '../utils/storeCache';
import { setSeoMeta } from '../utils/seo';
import { catHref, prodHref } from '../utils/links';

export default function CategoryPage({ legacyId }) {
  const { id } = useParams();
  const lookupId = legacyId || id;
  const [data, setData] = useState(null);
  const [sort, setSort] = useState('featured');
  const [page, setPage] = useState(1);
  const [inStock, setInStock] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    setPage(1);
  }, [lookupId]);

  useLayoutEffect(() => {
    // Before the screen is drawn, so a page kept in memory never flashes its loading state.
    const url = `/store/categories/${lookupId}`;
    const params = {
      sort,
      page,
      limit: 20,
      inStock: inStock ? 'true' : undefined,
      minPrice: minPrice || undefined,
      maxPrice: maxPrice || undefined
    };
    const key = storeKey(url, params);
    const apply = (res) => {
      setData(res.data);
      if (res.data?.category) {
        const c = res.data.category;
        setSeoMeta({
          ...(res.data.seo || { title: c.metaTitle || c.name, description: c.metaDesc || c.name }),
          canonicalPath: catHref(c)
        });
      }
    };
    const kept = peekStore(key);
    setErrorMessage('');
    if (kept) { apply(kept); setLoading(false); } else setLoading(true);
    let current = true;
    api.get(url, { params })
      .then((res) => { rememberStore(key, res); if (current) apply(res); })
      .catch((error) => {
        if (!current || kept) return;
        setData(null);
        setErrorMessage(error.response?.data?.message || 'Could not load this category. Please try again.');
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [lookupId, sort, page, inStock, minPrice, maxPrice]);

  return (
    <Layout showHero={false}>
      {loading && <p>Loading category...</p>}
      {!loading && !data?.category && <p role="alert">{errorMessage || 'Category not found.'}</p>}
      {!loading && data?.category && (
        <div>
          <div className="ec-section-heading" style={{ marginTop: 0 }}>
            <span>{data.category.name}</span>
          </div>

          {/* Breadcrumb */}
          <div style={{ padding: '8px 4px', fontSize: 12, color: '#555' }}>
            <strong>Location:</strong>{' '}
            <Link to="/" style={{ color: '#005f62' }}>Home</Link>
            {data.breadcrumb?.map((b) => (
              <span key={b._id}>
                {' > '}
                <Link to={catHref(b)} style={{ color: '#005f62' }}>
                  {b.name}
                </Link>
              </span>
            ))}
          </div>

          {data.category.description && (
            <div
              style={{ marginBottom: 12, fontSize: 13, lineHeight: 1.5 }}
              dangerouslySetInnerHTML={{ __html: data.category.description }}
            />
          )}

          {/* Subcategories */}
          {data.subcategories?.length > 0 && (
            <>
              <div className="ec-section-heading">
                <span>Sub Categories</span>
              </div>
              <div className="ec-grid-3">
                {data.subcategories.map((sub) => (
                  <Link
                    key={sub._id}
                    to={catHref(sub)}
                    className="ec-cat-card"
                  >
                    <img
                      src={assetUrl(sub.image)}
                      alt={sub.name}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                    />
                    <span>{sub.name}</span>
                  </Link>
                ))}
              </div>
            </>
          )}

          {/* Products Bar + Sort */}
          <div className="ec-section-heading">
            <span>Products ({data.pagination?.total || 0})</span>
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

          {/* Horizontal Product Rows matching live stationbicycles.co.uk */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            {data.products?.length === 0 && (
              <p style={{ padding: 12, color: '#555' }}>No products found in this category.</p>
            )}
            {data.products?.map((prod) => {
              const hasSale = prod.salePrice > 0 && prod.salePrice < prod.price;
              const displayPrice = hasSale ? prod.salePrice : prod.price;
              const outOfStock = prod.useStockLevel && prod.stockLevel <= 0;
              return (
                <div
                  key={prod._id}
                  className="ec-product-list-row"
                  style={{
                    display: 'flex',
                    gap: 14,
                    alignItems: 'center',
                    border: '1px solid #bce8e9',
                    borderRadius: 6,
                    padding: 10,
                    background: '#fff'
                  }}
                >
                  <Link to={prodHref(prod)}>
                    <img
                      className="ec-product-list-image"
                      src={assetUrl(prod.image)}
                      alt={prod.name}
                      width="110"
                      height="88"
                      loading="lazy"
                      decoding="async"
                      style={{ width: 110, height: 88, objectFit: 'contain' }}
                      onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                    />
                  </Link>
                  <div className="ec-product-list-details" style={{ flex: 1, minWidth: 0 }}>
                    <Link
                      to={prodHref(prod)}
                      style={{ fontSize: 15, fontWeight: 'bold', color: '#005f62' }}
                    >
                      {prod.name}
                    </Link>
                    <p style={{ fontSize: 12, color: '#555', margin: '4px 0' }}>
                      {stripHtml(prod.description).slice(0, 150)}...
                    </p>
                    <div style={{ fontSize: 14, fontWeight: 'bold' }}>
                      {hasSale && <span className="ec-prod-old-price">£{Number(prod.price).toFixed(2)}</span>}
                      {displayPrice > 0 ? `£${Number(displayPrice).toFixed(2)}` : 'Call for Price'}
                      {outOfStock && (
                        <span style={{ color: '#c62828', marginLeft: 10, fontSize: 12 }}>Out of Stock</span>
                      )}
                    </div>
                  </div>
                  <Link
                    to={prodHref(prod)}
                    className="ec-btn-details ec-product-list-button"
                  >
                    Details
                  </Link>
                </div>
              );
            })}
          </div>

          {/* Pagination */}
          {data.pagination?.pages > 1 && (
            <div style={{ display: 'flex', gap: 6, justifyContent: 'center', marginTop: 16 }}>
              {Array.from({ length: data.pagination.pages }, (_, i) => i + 1).slice(0, 10).map((p) => (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 4,
                    border: '1px solid #005f62',
                    background: p === page ? '#005f62' : '#fff',
                    color: p === page ? '#fff' : '#005f62',
                    cursor: 'pointer'
                  }}
                >
                  {p}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </Layout>
  );
}
