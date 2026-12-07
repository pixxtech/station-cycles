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
      <section className="ec-welcome" style={{ marginBottom: 14 }}>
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
          <img
            className="ec-welcome-image"
            src="/styleImages/welcome.png"
            alt="Station Bicycles"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
        </div>
      </section>

      {/* Used Bicycles */}
      <div className="ec-section-heading" style={{ marginTop: 0 }}>
        <span>Used Bicycles</span>
        <Link to="/used-bicycles/cat_45.html">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-3">
        {ourBikes.map((cat) => (
          <Link key={cat._id} to={catHref(cat)} className="ec-cat-card">
            <span style={{ marginTop: 0, marginBottom: 8 }}>{cat.name}</span>
            <img
              src={assetUrl(cat.image)}
              alt={cat.name}
              onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
            />
          </Link>
        ))}
      </div>

      {/* Accessories */}
      <div className="ec-section-heading">
        <span>Accessories</span>
        <Link to="/accessories/cat_123.html">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-4">
        {accessories.map((cat) => (
          <Link key={cat._id} to={catHref(cat)} className="ec-cat-card">
            <span style={{ marginTop: 0, marginBottom: 8 }}>{cat.name}</span>
            <img
              src={assetUrl(cat.image)}
              alt={cat.name}
              onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
            />
          </Link>
        ))}
      </div>

      {/* Special Offers */}
      <div className="ec-section-heading">
        <span>Special Offers</span>
        <Link to="/search?special=true">&gt; View All Products</Link>
      </div>
      <div className="ec-grid-4">
        {specialOffers.map((prod) => {
          const hasSale = prod.salePrice > 0 && prod.salePrice < prod.price;
          const displayPrice = hasSale ? prod.salePrice : prod.price;
          return (
            <div key={prod._id} className="ec-prod-card">
              <Link to={prodHref(prod)}>
                <div className="ec-prod-title">{prod.name}</div>
                <img
                  src={assetUrl(prod.image)}
                  alt={prod.name}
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

      {/* Welcome Section at bottom matching exact live camdencycles.co.uk */}
      <section className="ec-welcome" style={{ marginTop: 18 }}>
        <h1>Welcome To Camden Cycles</h1>
        <div className="ec-welcome-body">
          <div className="ec-welcome-text">
            <p>
              Camden Cycles A trusted Name in the world of bicycle repair and service. Camden Cycles provides fine
              quality cycles to buyers and they are well-known for their services long-lasting in this field. We have
              different types of bicycles in stock including Raleigh, Roux, Forme, Squish, Ridgeback, Viking, Falcon,
              Tern, Cuda, Claudbutler, Specialized, Dawes, and many more. Our one of the best product is Roux HB 1.0
              Hybrid Suitable for both Gents and Ladies. We also offers a long queue of accessories including lights,
              car racks, helmets, multi-tool, masks, grips, pumps, bells/horns, baskets, pannier bags, locks, Gloves,
              Kid seats, and mudguards.
            </p>
            <p>
              <strong>Commitment to Hard Work:</strong> Camden Cycles has a strong commitment to hard work and provides
              Top quality new and second-hand bicycles, cheap second-hand bikes in London, and its spare parts. Camden
              Cycles has set up its green bicycle shops and service centre&apos;s in London. Camden cycles has committed
              and professional sound technical staff, we can provide you high-quality service and repair to your bicycles.
              We aim to save the resources and keep this world green by providing a high quality of reconditioned cycles
              and the professional repair and services.
            </p>
          </div>
        </div>
      </section>
    </Layout>
  );
}
