import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { api, assetUrl, stripHtml } from '../services/api';
import ServiceBookingModal from './ServiceBookingModal';
import HeroBanner from './HeroBanner';
import { catHref, LEGACY_LINKS, prodHref } from '../utils/links';

const HOURS = [
  ['Monday – Friday', '9:00am – 6:30pm'],
  ['Saturday', '9:00am – 6:00pm'],
  ['Sunday', '11:00am – 5:00pm'],
  ['Bank Holidays', '10:00am – 5:00pm']
];
// Opening minutes by weekday in London time (0 = Sunday). Bank holidays are not known here.
const OPEN_MINUTES = { 0: [660, 1020], 1: [540, 1110], 2: [540, 1110], 3: [540, 1110], 4: [540, 1110], 5: [540, 1110], 6: [540, 1080] };

function useOpenNow() {
  const calc = () => {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
      const get = (t) => parts.find((p) => p.type === t)?.value;
      const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
      const mins = Number(get('hour')) * 60 + Number(get('minute'));
      const [open, close] = OPEN_MINUTES[day] || [0, 0];
      return mins >= open && mins < close;
    } catch {
      return null;
    }
  };
  const [open, setOpen] = useState(calc);
  useEffect(() => {
    const t = setInterval(() => setOpen(calc()), 60000);
    return () => clearInterval(t);
  }, []);
  return open;
}

/** Shop details: address, phone, email and opening hours (same details as the old timing card images). */
function StoreHoursCard({ compact = false }) {
  const open = useOpenNow();
  return (
    <div className={`st-hours-card ${compact ? 'compact' : ''}`}>
      <div className="st-hours-head">
        <span className="st-hours-title">Open 7 days a week</span>
        {open !== null && <span className={`st-open-pill ${open ? 'open' : 'closed'}`}><i aria-hidden="true" />{open ? 'Open now' : 'Closed now'}</span>}
      </div>
      <dl className="st-hours-list">
        {HOURS.map(([d, h]) => (<div key={d}><dt>{d}</dt><dd>{h}</dd></div>))}
      </dl>
      <ul className="st-contact-list">
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
          <a title="Find Us" href="https://goo.gl/maps/r1MeaehDUwz" target="_blank" rel="noreferrer">1 Upper Walthamstow Road, Walthamstow, London E17 3QG</a>
        </li>
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>
          <a title="Call Us" href="tel:02085206988">020 8520 6988</a>
        </li>
        <li>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>
          <a title="Contact Us" href="mailto:info@stationbicycles.co.uk">info@stationbicycles.co.uk</a>
        </li>
      </ul>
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

  // Page blocks slide in from the side as they scroll into view (cards side by side come from alternate
  // sides, a little one after the other). Content is in the page from the start (search engines read it):
  // only blocks still below the screen are moved, only once this script runs, and never for visitors who
  // ask their device for less motion.
  useEffect(() => {
    if (isAdmin || !('IntersectionObserver' in window)) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    document.documentElement.classList.add('st-js');
    const BLOCKS = '.ec-section-heading, .ec-welcome, .ec-cat-card, .ec-prod-card, .ec-product-list-row, .st-side-card, .ec-topseller-item, .ec-rich-text > *';
    const done = (el) => {
      el.classList.remove('st-reveal', 'st-from-left', 'st-from-right', 'st-from-up', 'st-in');
      el.style.removeProperty('--st-d');
    };
    const waiting = new Set();
    const show = (el) => {
      if (!waiting.delete(el)) return;
      io.unobserve(el);
      el.classList.add('st-in');
      // Afterwards the block goes back to its normal styles (hover effects etc.).
      setTimeout(() => done(el), 1500);
    };
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => { if (en.isIntersecting) show(en.target); });
    }, { rootMargin: '0px 0px -6% 0px' });
    // A quick jump down the page (End key, fast flick) passes blocks that never touched the screen:
    // anything already above the bottom of the screen is shown at once.
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const bottom = window.innerHeight * 0.94;
        waiting.forEach((el) => { if (el.getBoundingClientRect().top < bottom) show(el); });
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    const seen = new WeakSet();
    let rowCount = 0;
    const tag = () => {
      const screen = window.innerHeight;
      let rowTop = null;
      let col = 0;
      document.querySelectorAll(BLOCKS).forEach((el) => {
        if (seen.has(el) || el.closest('.st-hero, header, nav, footer')) return;
        seen.add(el);
        const r = el.getBoundingClientRect();
        if (r.height === 0 || r.top < screen * 0.9) return; // already on screen: leave it as it is
        const card = el.matches('.ec-cat-card, .ec-prod-card');
        if (card && rowTop !== null && Math.abs(r.top - rowTop) < 4) col += 1;
        else { rowTop = r.top; col = 0; }
        let side = 'st-from-up';
        if (card) side = col % 2 ? 'st-from-right' : 'st-from-left';
        else if (el.matches('.ec-product-list-row')) side = (rowCount++ % 2) ? 'st-from-right' : 'st-from-left';
        else if (el.matches('.ec-section-heading, .st-side-card, .ec-topseller-item')) side = 'st-from-left';
        el.classList.add('st-reveal', side);
        if (card) el.style.setProperty('--st-d', `${Math.min(col, 3) * 90}ms`);
        waiting.add(el);
        io.observe(el);
      });
    };
    tag();
    // Pages fill in after their data arrives: tag the new blocks too.
    let wait;
    const mo = new MutationObserver(() => { clearTimeout(wait); wait = setTimeout(tag, 60); });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      clearTimeout(wait);
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(frame);
      // Leaving the page: nothing may stay hidden.
      waiting.forEach(done);
    };
  }, [isAdmin, location.pathname]);
  // Opens the Tawk.to chat window; if Tawk has not loaded (blocked or offline), go to the contact page.
  const openChat = () => {
    const tawk = window.Tawk_API;
    if (tawk && typeof tawk.maximize === 'function') { tawk.showWidget?.(); tawk.maximize(); }
    else navigate(LEGACY_LINKS.contactUs);
  };

  return (
    <>
      <div className={`ec-container st-site ${isAdmin ? 'ec-admin-site' : ''} ${isHome ? 'st-home' : ''}`}>
        {/* Top bar: contact details and account links */}
        <div className="st-topbar">
          <div className="st-wrap st-topbar-inner">
            <div className="st-topbar-contact">
              <a href="tel:02085206988"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>020 8520 6988</a>
              <a href="https://goo.gl/maps/r1MeaehDUwz" target="_blank" rel="noreferrer" className="st-hide-sm">1 Upper Walthamstow Road, E17 3QG</a>
              <span className="st-hide-sm">Open 7 days a week</span>
            </div>
            <div className="ec-signin st-topbar-links">
              {user ? (
                <>
                  <span>Welcome, <strong>{user.firstName}</strong></span>
                  <Link to="/account">My Account</Link>
                  {user.role === 'admin' && <Link to="/admin" className="st-admin-link">Admin Panel</Link>}
                  <button type="button" onClick={logoutUser}>Logout</button>
                </>
              ) : (
                <>
                  <Link to="/login">Login</Link>
                  <Link to="/register">Register</Link>
                  <Link to={LEGACY_LINKS.deliveryInformation} className="st-hide-sm">Delivery Information</Link>
                  <Link to={LEGACY_LINKS.help} className="st-hide-sm">Help</Link>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Header: logo, search, bag */}
        <header className="ec-header st-header">
          <div className="st-wrap st-header-inner">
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

            <form className="ec-search-bar st-search" onSubmit={handleSearch} role="search">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
              <input
                type="search"
                className="ec-search-input"
                placeholder="Search bikes, parts and accessories…"
                aria-label="Search products"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button type="submit" className="ec-search-btn">SEARCH</button>
            </form>

            <div className="ec-header-right">
              <Link to="/cart" className="ec-cart-widget st-bag" aria-label={`View My Bag: ${cartCount} items, £${cartTotal.toFixed(2)}`}>
                <span className="st-bag-icon">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1 12H7L6 8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></svg>
                  <b>{cartCount}</b>
                </span>
                <span className="st-bag-text"><small>View My Bag</small>£{cartTotal.toFixed(2)}</span>
              </Link>
              <button
                type="button"
                className="ec-mobile-nav-toggle st-burger"
                aria-label="Menu"
                aria-expanded={mobileMenuOpen}
                onClick={() => setMobileMenuOpen((v) => !v)}
              >
                <span /><span /><span />
              </button>
            </div>
          </div>
        </header>

        {/* Navigation Bar */}
        <nav className={`ec-menu st-nav ${mobileMenuOpen ? 'open' : ''}`} aria-label="Main">
          <div className="st-wrap st-nav-inner">
            <Link onClick={closeMobileMenu} to="/" className={location.pathname === '/' ? 'active' : ''}>HOME</Link>
            <Link onClick={closeMobileMenu} to={LEGACY_LINKS.aboutUs}>ABOUT US</Link>
            <Link onClick={closeMobileMenu} to={LEGACY_LINKS.usedBicycles}>USED BICYCLES</Link>
            <Link onClick={closeMobileMenu} to={LEGACY_LINKS.repairServices}>REPAIR / SERVICES</Link>
            <Link onClick={closeMobileMenu} to={LEGACY_LINKS.cashForBikes}>CASH FOR BIKES</Link>
            <Link onClick={closeMobileMenu} to={LEGACY_LINKS.cycleScheme}>CYCLE SCHEME</Link>
            <a href="http://blog.stationbicycles.co.uk/" target="_blank" rel="noreferrer">BLOG</a>
            <Link onClick={closeMobileMenu} to={LEGACY_LINKS.contactUs}>CONTACT US</Link>
            <button type="button" className="st-nav-cta" onClick={() => { closeMobileMenu(); setServiceModalOpen(true); }}>Book A Service</button>
          </div>
        </nav>

        {/* Homepage: full-screen banner, then shop details */}
        {isHome && <HeroBanner banners={banners} onBookService={() => setServiceModalOpen(true)} />}
        {isHome && (
          <div className="st-wrap st-home-info">
            <StoreHoursCard />
            <Link to={LEGACY_LINKS.cashForBikes} className="st-feature">
              <span className="st-feature-icon">£</span>
              <span><strong>Cash For Bikes</strong><small>We buy used bikes</small></span>
            </Link>
            <Link to={LEGACY_LINKS.repairServices} className="st-feature">
              <span className="st-feature-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z" /></svg>
              </span>
              <span><strong>Repair / Services</strong><small>Workshop in Walthamstow</small></span>
            </Link>
            <Link to={LEGACY_LINKS.cycleScheme} className="st-feature">
              <span className="st-feature-icon">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="16" r="4" /><circle cx="18" cy="16" r="4" /><path d="M6 16l4-7h5l3 7M10 9l-1-3H7m8 3l-2 7" /></svg>
              </span>
              <span><strong>Cycle Scheme</strong><small>Ride to work and save</small></span>
            </Link>
          </div>
        )}

        {/* Two-Column Content */}
        <div className="st-wrap">
          <div className="ec-center-wrapper">
            <aside className="ec-left-panel">
              {/* Products Offered */}
              <div className="st-side-card">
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
              </div>

              {/* Top Sellers */}
              <div className="ec-topsellers st-side-card">
                <h2>Top Sellers</h2>
                {topSellers.map((prod) => (
                  <div key={prod._id} className="ec-topseller-item">
                    <Link to={prodHref(prod)} className="st-topseller-img">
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
                    <div className="ec-topseller-row">
                      <h4>
                        <Link to={prodHref(prod)}>
                          {prod.name.length > 20 ? prod.name.slice(0, 18) : prod.name}
                        </Link>
                      </h4>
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
        </div>

        {/* Footer */}
        <footer className="ec-footer st-footer">
          <div className="st-footer-wave" aria-hidden="true" />
          <div className="st-wrap st-footer-main">
            <div className="st-footer-brand">
              <img src="/styleImages/logo.png" alt="Station Bicycles" width="599" height="103" loading="lazy" className="st-footer-logo" />
              <div className="ec-social-links">
                <a href="https://twitter.com/BicyclesStation" target="_blank" rel="noreferrer">
                  <img src="/styleImages/X Icon png.png" alt="X" width="34" height="34" loading="lazy" />
                </a>
                <a href="https://www.facebook.com/stationbicycles" target="_blank" rel="noreferrer">
                  <img src="/styleImages/Facebook Icon PNG.png" alt="Facebook" width="34" height="34" loading="lazy" />
                </a>
                <a href="https://www.tiktok.com/@stationbicycles" target="_blank" rel="noreferrer">
                  <img src="/styleImages/TIK TOK icon png.png" alt="TikTok" width="34" height="34" loading="lazy" />
                </a>
                <a href="http://www.youtube.com/channel/UC0BcFBIu92V37RE3MEaV0ww" target="_blank" rel="noreferrer">
                  <img src="/styleImages/Youtube Icon Png.png" alt="YouTube" width="34" height="34" loading="lazy" />
                </a>
                <a href="https://www.instagram.com/stationbicyclesuk/" target="_blank" rel="noreferrer">
                  <img src="/styleImages/Instagram Icon png.png" alt="Instagram" width="34" height="34" loading="lazy" />
                </a>
                <a href="https://www.threads.net/@stationbicyclesuk" target="_blank" rel="noreferrer">
                  <img src="/styleImages/Threads Icon png.png" alt="Threads" width="34" height="34" loading="lazy" />
                </a>
              </div>
              <form className="ec-newsletter-box" onSubmit={handleNewsletter}>
                <strong>SIGN UP FOR EMAIL</strong>
                <div className="st-newsletter-row">
                  <input
                    type="email"
                    placeholder="Enter Email Address"
                    aria-label="Email address"
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    required
                  />
                  <button type="submit">Submit &gt;</button>
                </div>
                {newsletterMsg && <span className="st-newsletter-msg">{newsletterMsg}</span>}
              </form>
            </div>

            <div className="ec-footer-links">
              <Link to={LEGACY_LINKS.giftVoucher}>Gift Voucher</Link>
              <Link to={LEGACY_LINKS.contactUs}>Contact Us</Link>
              <Link to={LEGACY_LINKS.cycleHire}>Cycle Hire</Link>
              <Link to={LEGACY_LINKS.termsOfUse}>Terms Of Use</Link>
              <Link to={LEGACY_LINKS.privacySecurity}>Privacy &amp; Security</Link>
              <Link to={LEGACY_LINKS.aboutUs}>About Us</Link>
              <Link to={LEGACY_LINKS.returnPolicy}>Return Policy</Link>
              <Link to={LEGACY_LINKS.jobs}>Jobs</Link>
              <Link to={LEGACY_LINKS.usedBicycles}>Used Bicycles</Link>
              <Link to={LEGACY_LINKS.cashForBikes}>Cash For Bikes</Link>
              <Link to={LEGACY_LINKS.repairServices}>Repair / Services</Link>
              <Link to={LEGACY_LINKS.cycleScheme}>Cycle Scheme</Link>
              <Link to={LEGACY_LINKS.deliveryInformation}>Delivery Information</Link>
              <Link to={LEGACY_LINKS.help}>Help</Link>
              <Link to={LEGACY_LINKS.newsArticles}>News &amp; Articles</Link>
              <Link to={LEGACY_LINKS.videos}>Videos</Link>
              <Link to={LEGACY_LINKS.secondhandWalthamstow}>Secondhand bicycles in walthamstow</Link>
              <Link to={LEGACY_LINKS.customerReviews}>Customer Review</Link>
              <Link to={LEGACY_LINKS.bikeSizingGuide}>Bike Sizing Guide</Link>
              {/* "Cycle Security Pledge" (info_114) removed: the page is not in the database. Restore if the latest IONOS export contains it. */}
              <Link to="/faq/">FAQ</Link>
              <Link to={LEGACY_LINKS.siteMap}>Sitemap</Link>
            </div>

            <div className="st-footer-visit">
              <StoreHoursCard compact />
            </div>
          </div>

          <div className="ec-footer-bottom">
            <div className="st-wrap ec-footer-meta">
              <img src="/styleImages/paypal.png" alt="Visa Mastercard PayPal" loading="lazy" height="24" />
              <span>Copyright © 2026 Station Bicycles.</span>
              <a href="http://www.cyclescheme.co.uk" target="_blank" rel="noreferrer">
                <img src="/styleImages/cycscheme.jpg" alt="cyclescheme.co.uk" loading="lazy" height="42" />
              </a>
            </div>
          </div>
        </footer>
      </div>

      {/* Floating Overlays matching live site (hidden on admin dashboard) */}
      { !isAdmin && (
        <>
          <button type="button" className="ec-float-service" onClick={() => setServiceModalOpen(true)}>
            Book A Service
          </button>
          <a
            href="https://wa.me/447460306205"
            target="_blank"
            rel="noreferrer"
            className="ec-float-whatsapp"
            aria-label="WhatsApp us on +44 7460 306205"
          >
            <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true" focusable="false">
              <path fill="currentColor" d="M16.04 3C8.86 3 3.02 8.83 3.02 16c0 2.3.6 4.54 1.74 6.52L3 29l6.65-1.74A13 13 0 0 0 16.04 29C23.2 29 29 23.17 29 16S23.2 3 16.04 3Zm0 23.8c-2 0-3.95-.54-5.65-1.55l-.4-.24-3.95 1.03 1.05-3.84-.26-.4A10.76 10.76 0 0 1 5.2 16c0-5.96 4.86-10.8 10.84-10.8 5.97 0 10.8 4.84 10.8 10.8 0 5.97-4.84 10.8-10.8 10.8Zm5.93-8.09c-.33-.16-1.93-.95-2.23-1.06-.3-.11-.52-.16-.73.16-.22.33-.84 1.06-1.03 1.27-.19.22-.38.25-.7.08-.33-.16-1.38-.5-2.62-1.6-.97-.87-1.62-1.93-1.81-2.26-.19-.33-.02-.5.14-.66.15-.15.33-.38.49-.57.16-.19.22-.33.33-.54.11-.22.05-.41-.03-.57-.08-.16-.73-1.77-1-2.42-.27-.64-.54-.55-.73-.56h-.63c-.22 0-.57.08-.87.41-.3.33-1.14 1.11-1.14 2.71s1.17 3.15 1.33 3.37c.16.22 2.3 3.5 5.57 4.91.78.34 1.39.54 1.86.69.78.25 1.5.21 2.06.13.63-.09 1.93-.79 2.2-1.55.27-.76.27-1.41.19-1.55-.08-.14-.3-.22-.62-.38Z" />
            </svg>
            <span className="ec-float-whatsapp-number">+44 7460 306205</span>
          </a>
          <button type="button" className="ec-float-online" onClick={openChat}>
            <span className="ec-float-online-dot" aria-hidden="true" />
            <span className="ec-float-online-long">ONLINE — Contact / Chat</span>
            <span className="ec-float-online-short">Live Chat</span>
          </button>
        </>
      )}

      <ServiceBookingModal />
    </>
  );
}
