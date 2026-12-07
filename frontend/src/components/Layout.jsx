import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { api, assetUrl, stripHtml } from '../services/api';
import ServiceBookingModal from './ServiceBookingModal';
import { catHref, LEGACY_LINKS, prodHref } from '../utils/links';

/** Auto-advancing hero banner slider — matches live stationbicycles.co.uk */
function HeroSlider({ banners }) {
  const [current, setCurrent] = useState(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!banners || banners.length === 0) return;
    timerRef.current = setInterval(() => {
      setCurrent((prev) => (prev + 1) % banners.length);
    }, 2000); // changes every 2 seconds
    return () => clearInterval(timerRef.current);
  }, [banners]);

  if (!banners || banners.length === 0) {
    return (
      <div className="ec-hero-slider" style={{ height: 308, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ color: '#888', fontSize: 14 }}>Loading banners…</span>
      </div>
    );
  }

  const banner = banners[current];
  const imgSrc = banner.image ? assetUrl(banner.image) : null;

  return (
    <div className="ec-hero-slider" style={{ height: 308, position: 'relative', overflow: 'hidden' }}>
      {imgSrc && (
        <img
          key={current}
          src={imgSrc}
          alt={banner.title || 'Banner'}
          style={{ width: '100%', height: 308, objectFit: 'cover', display: 'block' }}
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
      )}
      {/* Dot indicators */}
      <div className="ec-hero-dots">
        {banners.map((_, i) => (
          <span
            key={i}
            onClick={() => setCurrent(i)}
            className={`ec-hero-dot ${i === current ? 'active' : ''}`}
          />
        ))}
      </div>
    </div>
  );
}

/** Crisp HTML/CSS Store Hours Card for Station Bicycles */
function StoreHoursCard({ style }) {
  return (
    <div className="ec-hours-board" style={style}>
      <div className="ec-hours-inner">
        <div className="ec-hours-brand">STATION BICYCLES</div>
        <a
          href="https://maps.google.com/?q=1+Upper+Walthamstow+Road,+London+E17+3QG"
          target="_blank"
          rel="noreferrer"
          title="Find Us on Google Maps"
          className="ec-hours-address"
        >
          1 Upper Walthamstow Road,<br />Walthamstow, London E17 3QG
        </a>
        <a href="tel:02085207557" title="Call Us" className="ec-hours-phone">
          020 8520 7557
        </a>
        <a href="mailto:info@stationbicycles.co.uk" title="Contact Us" className="ec-hours-email">
          info@stationbicycles.co.uk
        </a>
        <div className="ec-hours-open-badge">OPEN 7 DAYS A WEEK</div>
        <div className="ec-hours-list">
          <div className="ec-hours-row">
            <span>Monday – Saturday</span>
            <strong>9:30am – 6:30pm</strong>
          </div>
          <div className="ec-hours-row">
            <span>Sunday &amp; Bank Hol.</span>
            <strong>11:00am – 5:00pm</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

function SidebarCategoryItems({ categories, expandedIds, onToggle }) {
  return categories.map((cat) => (
    <li key={cat._id}>
      <div className="ec-sidebar-category-row">
        <Link to={catHref(cat)}>
          {cat.name}
        </Link>
        {cat.children?.length > 0 && (
          <button
            type="button"
            className="ec-sidebar-submenu-toggle"
            aria-label={`${expandedIds[cat._id] ? 'Hide' : 'Show'} ${cat.name} subcategories`}
            aria-expanded={Boolean(expandedIds[cat._id])}
            onClick={() => onToggle(cat._id)}
          >
            {expandedIds[cat._id] ? '−' : '+'}
          </button>
        )}
      </div>
      {cat.children?.length > 0 && (
        <ul className={`ec-sidebar-submenu ${expandedIds[cat._id] ? 'expanded' : ''}`}>
          <SidebarCategoryItems categories={cat.children} expandedIds={expandedIds} onToggle={onToggle} />
        </ul>
      )}
    </li>
  ));
}

export default function Layout({ children }) {
  const { homeData, cartCount, cartTotal, user, logoutUser, setServiceModalOpen, storeError } = useStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterMsg, setNewsletterMsg] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [expandedCategoryIds, setExpandedCategoryIds] = useState({});
  const navigate = useNavigate();
  const location = useLocation();

  const handleSearch = (e) => {
    e.preventDefault();
    navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleNewsletter = async (e) => {
    e.preventDefault();
    setNewsletterMsg('');
    try {
      const res = await api.post('/store/newsletter', { email: newsletterEmail });
      if (res.data?.success) {
        setNewsletterMsg('Subscribed!');
        setNewsletterEmail('');
      }
    } catch (err) {
      setNewsletterMsg(err.response?.data?.message || 'Invalid email');
    }
  };

  const sidebarCategories = homeData?.sidebarCategories || [];
  const topSellers = homeData?.topSellers || [];
  const banners = homeData?.banners || [];
  const isHome = location.pathname === '/';
  const isAdmin = location.pathname.startsWith('/admin');
  const toggleCategory = (categoryId) => {
    setExpandedCategoryIds((current) => ({ ...current, [categoryId]: !current[categoryId] }));
  };
  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <>
      <div className={`ec-container ${isAdmin ? 'ec-admin-site' : ''}`}>
        {/* Header */}
        <header className="ec-header">
          <div className="ec-logo">
            <Link to="/">
              <img
                src="/styleImages/logo.png"
                alt="Station Bicycles"
                onError={(e) => { e.currentTarget.src = '/styleImages/adminlogo.png'; }}
              />
            </Link>
          </div>

          <div className="ec-header-right">
            <div className="ec-signin">
              {user ? (
                <>
                  <span>Welcome, <strong>{user.firstName}</strong></span>
                  <span>|</span>
                  <Link to="/account">My Account</Link>
                  {user.role === 'admin' && (
                    <>
                      <span>|</span>
                      <Link to="/admin" style={{ color: '#7f4022', fontWeight: 'bold' }}>Admin Panel</Link>
                    </>
                  )}
                  <span>|</span>
                  <button onClick={logoutUser}>Logout</button>
                </>
              ) : (
                <>
                  <Link to="/login">Login</Link>
                  <span>|</span>
                  <Link to="/register">Register</Link>
                  <span>|</span>
                  <Link to={LEGACY_LINKS.deliveryInformation}>Delivery Information</Link>
                  <span>|</span>
                  <Link to={LEGACY_LINKS.help}>Help</Link>
                </>
              )}
            </div>

            <div className="ec-cart-widget">
              <span><b>{cartCount}</b> Items @ £{cartTotal.toFixed(2)}</span>
              <span>|</span>
              <Link to="/cart">View My Bag</Link>
            </div>
          </div>
        </header>

        {/* Navigation Bar */}
        <button
          className="ec-mobile-nav-toggle"
          onClick={() => setMobileMenuOpen((v) => !v)}
        >
          ☰ MENU
        </button>
        <nav className={`ec-menu ${mobileMenuOpen ? 'open' : ''}`}>
          <Link onClick={closeMobileMenu} to="/" className={location.pathname === '/' ? 'active' : ''}>HOME</Link>
          <Link onClick={closeMobileMenu} to={LEGACY_LINKS.aboutUs}>ABOUT US</Link>
          <Link onClick={closeMobileMenu} to={LEGACY_LINKS.usedBicycles}>USED BICYCLES</Link>
          <Link onClick={closeMobileMenu} to={LEGACY_LINKS.repairServices}>REPAIR / SERVICES</Link>
          <Link onClick={closeMobileMenu} to={LEGACY_LINKS.cashForBikes}>CASH FOR BIKES</Link>
          <Link onClick={closeMobileMenu} to={LEGACY_LINKS.cycleScheme}>CYCLE SCHEME</Link>
          <a href="http://blog.stationbicycles.co.uk/" target="_blank" rel="noreferrer">BLOG</a>
          <Link onClick={closeMobileMenu} to={LEGACY_LINKS.contactUs}>CONTACT US</Link>
        </nav>

        {/* Homepage hero row — 5-part store-hours card on LEFT, banner slider on RIGHT (exact Station PHP match) */}
        {isHome && (
          <div className="ec-hero-row">
            <div className="ec-hero-hours">
              <StoreHoursCard style={{ marginBottom: 0 }} />
            </div>
            <div className="ec-hero-slider-wrap">
              <HeroSlider banners={banners} />
            </div>
          </div>
        )}

        {/* On the homepage the search bar follows the hero, as on the original site. */}
        <form className="ec-search-bar" onSubmit={handleSearch}>
          <input
            type="text"
            className="ec-search-input"
            placeholder=""
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <button type="submit" className="ec-search-btn">SEARCH</button>
        </form>

        {/* Two-Column Content */}
        <div className="ec-center-wrapper">
          <aside className="ec-left-panel">
            {/* Store hours card: in sidebar on NON-home pages only (homepage shows it in hero row) */}
            {!isHome && <StoreHoursCard />}

            {/* Products Offered */}
            <div className="ec-ports-header">
              <h2>Products Offered</h2>
            </div>
            <div className="ec-sidebar-menu">
              <ul>
                <SidebarCategoryItems
                  categories={sidebarCategories}
                  expandedIds={expandedCategoryIds}
                  onToggle={toggleCategory}
                />
                <li>
                  <div className="ec-sidebar-category-row">
                    <Link to={LEGACY_LINKS.giftVoucher}><strong>Gift Certificates</strong></Link>
                  </div>
                </li>
              </ul>
            </div>

            {/* Top Sellers */}
            <div className="ec-topsellers">
              <h2>Top Sellers</h2>
              {topSellers.map((prod) => (
                <div key={prod._id} className="ec-topseller-item">
                  <h4>
                    <Link to={prodHref(prod)}>
                      {prod.name.length > 20 ? prod.name.slice(0, 18) : prod.name}
                    </Link>
                  </h4>
                  <div className="ec-topseller-row">
                    <Link to={prodHref(prod)}>
                      <img
                        src={assetUrl(prod.image)}
                        alt={prod.name}
                        onError={(e) => { e.currentTarget.src = '/styleImages/catnophoto.gif'; }}
                      />
                    </Link>
                    <p>{stripHtml(prod.description).slice(0, 62)}...</p>
                  </div>
                </div>
              ))}
            </div>
          </aside>

          <main className={`ec-right-panel ${isAdmin ? 'ec-admin-panel' : ''}`}>
            {storeError && !isAdmin && <p className="ec-admin-notice error" role="alert">{storeError}</p>}
            {children}
          </main>
        </div>

        {/* Footer matching live stationbicycles.co.uk */}
        <footer className="ec-footer" style={{ marginTop: 10 }}>
          <div className="ec-footer-top" style={{ backgroundImage: 'url("/styleImages/footer_bg.png")', backgroundSize: 'cover' }}>
            <div className="ec-social-links">
              <a href="https://twitter.com/BicyclesStation" target="_blank" rel="noreferrer">
                <img src="/styleImages/X Icon png.png" alt="X" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="https://www.facebook.com/stationbicycles" target="_blank" rel="noreferrer">
                <img src="/styleImages/Facebook Icon PNG.png" alt="Facebook" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="https://www.tiktok.com/@stationbicycles" target="_blank" rel="noreferrer">
                <img src="/styleImages/TIK TOK icon png.png" alt="TikTok" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="http://www.youtube.com/channel/UC0BcFBIu92V37RE3MEaV0ww" target="_blank" rel="noreferrer">
                <img src="/styleImages/Youtube Icon Png.png" alt="YouTube" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="https://www.instagram.com/stationbicyclesuk/" target="_blank" rel="noreferrer">
                <img src="/styleImages/Instagram Icon png.png" alt="Instagram" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="https://www.threads.net/@stationbicyclesuk" target="_blank" rel="noreferrer">
                <img src="/styleImages/Threads Icon png.png" alt="Threads" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
            </div>

            <form className="ec-newsletter-box" onSubmit={handleNewsletter}>
              <strong style={{ fontSize: 12 }}>SIGN UP FOR EMAIL</strong>
              <input
                type="email"
                placeholder="Enter Email Address"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                required
              />
              <button type="submit">Submit &gt;</button>
              {newsletterMsg && <span style={{ color: '#ffd54f', fontSize: 12 }}>{newsletterMsg}</span>}
            </form>
          </div>

          <div className="ec-footer-bottom">
            <div className="ec-footer-links">
              <Link to={LEGACY_LINKS.giftVoucher}>Gift Voucher</Link> |
              <Link to={LEGACY_LINKS.contactUs}>Contact Us</Link> |
              <Link to={LEGACY_LINKS.cycleHire}>Cycle Hire</Link> |
              <Link to={LEGACY_LINKS.termsOfUse}>Terms Of Use</Link> |
              <Link to={LEGACY_LINKS.privacySecurity}>Privacy &amp; Security</Link> |
              <Link to={LEGACY_LINKS.aboutUs}>About Us</Link> |
              <Link to={LEGACY_LINKS.returnPolicy}>Return Policy</Link> |
              <Link to={LEGACY_LINKS.jobs}>Jobs</Link> |
              <Link to={LEGACY_LINKS.usedBicycles}>Used Bicycles</Link> |
              <Link to={LEGACY_LINKS.cashForBikes}>Cash For Bikes</Link> |
              <Link to={LEGACY_LINKS.repairServices}>Repair / Services</Link> |
              <Link to={LEGACY_LINKS.cycleScheme}>Cycle Scheme</Link> |
              <Link to={LEGACY_LINKS.deliveryInformation}>Delivery Information</Link> |
              <Link to={LEGACY_LINKS.help}>Help</Link> |
              <Link to={LEGACY_LINKS.newsArticles}>News &amp; Articals</Link> |
              <Link to={LEGACY_LINKS.videos}>Videos</Link> |
              <Link to={LEGACY_LINKS.customerReviews}>Customer Review</Link> |
              <Link to={LEGACY_LINKS.bikeSizingGuide}>Bike Sizing Guide</Link> |
              <Link to={LEGACY_LINKS.cycleSecurityPledge}>Cycle Security Pledge</Link> |
              <a href={`${api.defaults.baseURL.replace(/\/api$/, '')}/sitemap.xml`}>Sitemap</a> |
              <Link to="/admin">Admin</Link>
            </div>
            <div className="ec-footer-meta">
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                <img src="/styleImages/paypal.png" alt="Visa Mastercard PayPal" style={{ height: 24 }} />
                <span>Copyright © 2026 Station Bicycles.</span>
              </div>
              <a href="http://www.cyclescheme.co.uk" target="_blank" rel="noreferrer">
                <img src="/styleImages/cycscheme.jpg" alt="cyclescheme.co.uk" style={{ height: 42 }} />
              </a>
            </div>
          </div>
        </footer>
      </div>

      {/* Floating Overlays matching live site (hidden on admin dashboard) */}
      { !isAdmin && (
        <>
          <div className="ec-float-service" onClick={() => setServiceModalOpen(true)}>
            Book A Service
          </div>
          <a
            href="https://wa.me/447460306205"
            target="_blank"
            rel="noreferrer"
            className="ec-float-whatsapp"
          >
            +44 7460 306205
          </a>
          <div
            className="ec-float-online"
            onClick={() => navigate(LEGACY_LINKS.contactUs)}
            style={{
              position: 'fixed', right: 16, bottom: 0, background: '#f5c700', color: '#000',
              fontWeight: 'bold', padding: '8px 24px', borderRadius: '6px 6px 0 0',
              boxShadow: '0 -2px 8px rgba(0,0,0,0.2)', cursor: 'pointer', zIndex: 900, fontSize: 13
            }}
          >
            ONLINE — Contact / Chat
          </div>
        </>
      )}

      <ServiceBookingModal />
    </>
  );
}
