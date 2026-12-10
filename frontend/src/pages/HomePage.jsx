import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { useStore } from '../context/StoreContext';
import { assetUrl } from '../services/api';
import { setSeoMeta } from '../utils/seo';
import { catHref, prodHref } from '../utils/links';

// Exact PHP homepage title/description/keywords for Station Bicycles
const HOME_SEO = {
  title: 'Station Bicycles |Used Bicycle |Repair Bicycle |Kids bicycle',
  description: 'Station Bicycle Walthamstow provide New and Second hand bicycles with all accessories & service facility on discounted prices. Deal in all  type of cycles Brand.',
  keywords: 'Used bicycles in east london, cheap bicycles, upper walthamstow road bicycle, wood street bicycles, station cycles, 2nd hand bicycle for sale, used bicycle for sale, bicycle for sale in london'
};

export default function HomePage() {
  const { homeData } = useStore();
  const homeSeo = homeData?.seo || HOME_SEO;
  useEffect(() => {
    setSeoMeta({ ...homeSeo, canonicalPath: '/' });
  }, [homeSeo]);
  const ourBikes = homeData?.ourBikes || [];
  const accessories = homeData?.accessories || [];
  const specialOffers = homeData?.specialOffers || [];

  return (
    <Layout>
      {/* Welcome Section at TOP matching exact live stationbicycles.co.uk */}
      <section className="ec-welcome st-reveal" style={{ marginBottom: 14 }}>
        <img
          className="st-welcome-banner"
          src="/styleImages/storefront-1400.jpg"
          srcSet="/styleImages/storefront-800.jpg 800w, /styleImages/storefront-1400.jpg 1400w"
          sizes="(max-width: 900px) 100vw, 900px"
          alt="Station Bicycles shop sign: new and reconditioned bikes, sales, repairs and spares"
          width="1400"
          height="651"
          loading="lazy"
        />
        <h1>Welcome To Station Bicycles</h1>
        <div className="ec-welcome-body">
          <div className="ec-welcome-text">
            <p>
              Station Bicycles is the well reputed and trusted name in the field of bicycle repair and supply of second
              hand bicycles in Walthamstow London. We get second hand bicycles through auctions from various sources and
              provides complete service to these bicycles. We turn these bicycles as new with excellent quality of
              service and give them another chance to old bicycles with new life. The company has hired a professional
              team of experts, who perform duties according to demand and utmost satisfaction of customers.
            </p>
            <p>
              We offer bicycles to Customers after all necessary requirements including servicing of gears, hubs,
              cables, tires, tubes, and brakes. All the parts of bicycles, which declared worn out or damaged, replaced
              with a new one. At the time of sale of a bicycle, we clean, oil and grease them to give new life to
              second-hand bicycle. Station Bicycles offers a vast range of accessories for its valued and respected
              customers including saddles, helmets, multi-tools, lights, bells, grips, pumps and locks.
            </p>
          </div>
        </div>
      </section>

      {/* Used Bicycles */}
      <div className="ec-section-heading st-reveal" style={{ marginTop: 0 }}>
        <span>Used Bicycles</span>
        <Link to="/used-bicycles/cat_45.html">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-3 st-reveal">
        {ourBikes.map((cat) => (
          <Link key={cat._id} to={catHref(cat)} className="ec-cat-card">
            <span style={{ marginTop: 0, marginBottom: 8 }}>{cat.name}</span>
            <img
              src={assetUrl(cat.image)}
              alt={cat.name}
              loading="lazy"
              decoding="async"
              onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
            />
          </Link>
        ))}
      </div>

      {/* Accessories */}
      <div className="ec-section-heading st-reveal">
        <span>Accessories</span>
        <Link to="/accessories/cat_123.html">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-4 st-reveal st-grid-three">
        {accessories.map((cat) => (
          <Link key={cat._id} to={catHref(cat)} className="ec-cat-card">
            <span style={{ marginTop: 0, marginBottom: 8 }}>{cat.name}</span>
            <img
              src={assetUrl(cat.image)}
              alt={cat.name}
              loading="lazy"
              decoding="async"
              onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
            />
          </Link>
        ))}
      </div>

      {/* Special Offers */}
      <div className="ec-section-heading st-reveal">
        <span>Special Offers</span>
        <Link to="/search?special=true">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-4 st-reveal">
        {specialOffers.map((prod) => {
          const hasSale = prod.salePrice > 0 && prod.salePrice < prod.price;
          const displayPrice = hasSale ? prod.salePrice : prod.price;
          return (
            <div key={prod._id} className="ec-prod-card">
              {hasSale && <span className="st-sale-badge">Sale</span>}
              <Link to={prodHref(prod)}>
                <div className="ec-prod-title">{prod.name}</div>
                <img
                  src={assetUrl(prod.image)}
                  alt={prod.name}
                  loading="lazy"
                  decoding="async"
                  onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                />
              </Link>
              <div className="ec-prod-price">
                {hasSale ? (
                  <>
                    <span style={{ textDecoration: 'line-through', color: '#da9234', marginRight: 6 }}>
                      £{Number(prod.price).toFixed(2)}
                    </span>
                    <span>£{Number(prod.salePrice).toFixed(2)}</span>
                  </>
                ) : (
                  displayPrice > 0 ? `£${Number(displayPrice).toFixed(2)}` : ''
                )}
              </div>
              <Link to={prodHref(prod)} className="ec-btn-details">
                Details
              </Link>
            </div>
          );
        })}
      </div>

    </Layout>
  );
}
