import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { assetUrl } from '../services/api';

const SLIDE_MS = 5500;

/**
 * Homepage hero: the real shop front behind, the shop's own sign wording on the left and the admin
 * offer banners (717x308 artwork with text in the picture, shown whole) in a card on the right.
 */
export default function HeroBanner({ banners, onBookService }) {
  // The same picture is sometimes uploaded twice: show it once.
  const slides = [];
  const seenImages = new Set();
  for (const b of banners || []) {
    if (b.image && !seenImages.has(b.image)) {
      seenImages.add(b.image);
      slides.push(b);
    }
  }
  const count = slides.length;
  const [current, setCurrent] = useState(0);
  const [loaded, setLoaded] = useState(() => new Set([0, 1]));
  const [paused, setPaused] = useState(false);
  const touchX = useRef(null);

  const go = useCallback((i) => {
    if (!count) return;
    const next = (i + count) % count;
    setCurrent(next);
    setLoaded((s) => new Set([...s, next, (next + 1) % count]));
  }, [count]);

  useEffect(() => {
    if (count < 2 || paused) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;
    const t = setTimeout(() => { if (!document.hidden) go(current + 1); }, SLIDE_MS);
    return () => clearTimeout(t);
  }, [current, count, paused, go]);

  const alt = (b) => (b.title && b.title.trim().length > 2 ? b.title : 'Station Bicycles offers');

  return (
    <section className="st-hero" aria-label="Station Bicycles">
      <img
        className="st-hero-photo"
        src="/styleImages/storefront-1400.jpg"
        srcSet="/styleImages/storefront-800.jpg 800w, /styleImages/storefront-1400.jpg 1400w"
        sizes="100vw"
        alt=""
        aria-hidden="true"
        width="1400"
        height="651"
        fetchpriority="high"
        decoding="async"
      />
      <div className="st-hero-shade" aria-hidden="true" />

      <div className="st-wrap st-hero-grid">
        <div className="st-hero-copy">
          <p className="st-hero-kicker"><span className="st-hero-dot-live" aria-hidden="true" />Walthamstow, East London · Open 7 days a week</p>
          <p className="st-hero-title">New &amp; Reconditioned <em>Bikes</em></p>
          <p className="st-hero-sub">Sales · Repairs · Spares</p>
          <p className="st-hero-text">
            Second hand bicycles, new bicycles, electric bikes, kids bikes, accessories, and bicycle repair
            and servicing. We also buy used bikes for cash.
          </p>
          <div className="st-hero-actions">
            <Link to="/used-bicycles/cat_45.html" className="st-btn st-btn-primary">
              Shop Bicycles
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </Link>
            <Link to="/repair-/-services/info_9.html" className="st-btn st-btn-ghost">Explore Services</Link>
          </div>
          <p className="st-hero-call">
            <button type="button" className="st-hero-link" onClick={onBookService}>Book A Service</button>
            <span aria-hidden="true">·</span>
            <a href="tel:02085206988">020 8520 6988</a>
          </p>
        </div>

        <div
          className="st-hero-offers"
          aria-roledescription="carousel"
          aria-label="Offers"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') go(current - 1);
            if (e.key === 'ArrowRight') go(current + 1);
          }}
        >
          <div
            className="st-hero-stage"
            onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
            onTouchEnd={(e) => {
              if (touchX.current == null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              if (Math.abs(dx) > 40) go(current + (dx < 0 ? 1 : -1));
              touchX.current = null;
            }}
          >
            {count === 0 && <div className="st-hero-loading st-skeleton" aria-label="Loading offers" />}
            {slides.map((b, i) => (
              <div
                key={b.image}
                className={`st-hero-slide ${i === current ? 'on' : ''}`}
                role="group"
                aria-roledescription="slide"
                aria-label={`${i + 1} of ${count}`}
                aria-hidden={i !== current}
              >
                {loaded.has(i) && (
                  <img
                    src={assetUrl(b.image)}
                    alt={alt(b)}
                    width="717"
                    height="308"
                    fetchpriority={i === 0 ? 'high' : undefined}
                    decoding="async"
                    onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }}
                  />
                )}
              </div>
            ))}
            {count > 1 && (
              <>
                <button type="button" className="st-hero-arrow prev" aria-label="Previous offer" onClick={() => go(current - 1)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
                </button>
                <button type="button" className="st-hero-arrow next" aria-label="Next offer" onClick={() => go(current + 1)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                </button>
              </>
            )}
          </div>

          {count > 1 && (
            <div className="st-hero-dots" role="tablist" aria-label="Choose an offer">
              {slides.map((b, i) => (
                <button
                  key={b.image}
                  type="button"
                  role="tab"
                  aria-selected={i === current}
                  aria-label={`Offer ${i + 1}`}
                  className={`st-hero-dot ${i === current ? 'on' : ''} ${paused ? 'paused' : ''}`}
                  onClick={() => go(i)}
                >
                  <i style={{ animationDuration: `${SLIDE_MS}ms` }} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
