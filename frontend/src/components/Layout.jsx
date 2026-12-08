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
      <div className="ec-hero-slider ec-hero-slider-loading" style={{ height: 308, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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
          alt={banner.title && banner.title.trim().length > 2 ? banner.title : 'Station Bicycles offers'}
          width="717"
          height="308"
          fetchpriority={current === 0 ? 'high' : undefined}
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

/** Store hours card: the old skin's four timing images and links (skins/Station_Cycles .timing). */
function StoreHoursCard({ style }) {
  return (
    <div className="ec-hours-board timing" style={style}>
      <a title="Find Us" href="https://goo.gl/maps/r1MeaehDUwz" target="_blank" rel="noreferrer">
        <img src="/styleImages/timing_part_1.png" alt="Find us: 1 Upper Walthamstow Road, Walthamstow, London E17 3QG" width="256" height="97" />
      </a>
      <a title="Call Us" href="tel:02085206988">
        <img src="/styleImages/timing_part_2.png" alt="Call us: 020 8520 6988" width="256" height="21" />
      </a>
      <a title="Contact Us" href="mailto:info@stationbicycles.co.uk">
        <img src="/styleImages/timing_part_3.png" alt="Email us: info@stationbicycles.co.uk" width="256" height="18" />
      </a>
      <img src="/styleImages/timing_part_4.png" alt="Open 7 days a week. Opening hours: Monday to Friday 9:00am to 6:30pm, Saturday 9:00am to 6:00pm, Sunday 11:00am to 5:00pm, Bank Holidays 10:00am to 5:00pm" width="256" height="172" />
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
                width="599"
                height="103"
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
                        width="62"
                        height="50"
                        loading="lazy"
                        decoding="async"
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
                <img src="/styleImages/X Icon png.png" alt="X" width="34" height="34" loading="lazy" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="https://www.facebook.com/stationbicycles" target="_blank" rel="noreferrer">
                <img src="/styleImages/Facebook Icon PNG.png" alt="Facebook" width="34" height="34" loading="lazy" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="https://www.tiktok.com/@stationbicycles" target="_blank" rel="noreferrer">
                <img src="/styleImages/TIK TOK icon png.png" alt="TikTok" width="34" height="34" loading="lazy" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="http://www.youtube.com/channel/UC0BcFBIu92V37RE3MEaV0ww" target="_blank" rel="noreferrer">
                <img src="/styleImages/Youtube Icon Png.png" alt="YouTube" width="34" height="34" loading="lazy" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="https://www.instagram.com/stationbicyclesuk/" target="_blank" rel="noreferrer">
                <img src="/styleImages/Instagram Icon png.png" alt="Instagram" width="34" height="34" loading="lazy" style={{ width: 34, height: 34, borderRadius: '50%' }} />
              </a>
              <a href="https://www.threads.net/@stationbicyclesuk" target="_blank" rel="noreferrer">
                <img src="/styleImages/Threads Icon png.png" alt="Threads" width="34" height="34" loading="lazy" style={{ width: 34, height: 34, borderRadius: '50%' }} />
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
              <Link to={LEGACY_LINKS.newsArticles}>News &amp; Articles</Link> |
              <Link to={LEGACY_LINKS.videos}>Videos</Link> |
              <Link to={LEGACY_LINKS.secondhandWalthamstow}>Secondhand bicycles in walthamstow</Link> |
              <Link to={LEGACY_LINKS.customerReviews}>Customer Review</Link> |
              <Link to={LEGACY_LINKS.bikeSizingGuide}>Bike Sizing Guide</Link> |
              {/* "Cycle Security Pledge" (info_114) removed: the page is not in the database. Restore if the latest IONOS export contains it. */}
              <Link to="/faq/">FAQ</Link> |{' '}
              <Link to={LEGACY_LINKS.siteMap}>Sitemap</Link>
            </div>
            <div className="ec-footer-meta">
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                <img src="/styleImages/paypal.png" alt="Visa Mastercard PayPal" loading="lazy" style={{ height: 24 }} />
                <span>Copyright © 2026 Station Bicycles.</span>
              </div>
              <a href="http://www.cyclescheme.co.uk" target="_blank" rel="noreferrer">
                <img src="/styleImages/cycscheme.jpg" alt="cyclescheme.co.uk" loading="lazy" style={{ height: 42 }} />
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
