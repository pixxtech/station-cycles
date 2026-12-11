import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { assetUrl } from '../services/api';
import RidingBike from './RidingBike';

const SLIDE_MS = 3800;

/**
 * Full-screen homepage banner. The admin banners are 717x308 artwork with text in the picture, so the
 * banner is shown whole (never cropped) and large, with a blurred copy of it filling the screen behind.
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
  // The offer leaving the screen and the direction of travel, for the change animation.
  const [leaving, setLeaving] = useState(-1);
  const [back, setBack] = useState(false);
  const [loaded, setLoaded] = useState(() => new Set([0, 1]));
  const [paused, setPaused] = useState(false);
  const touchX = useRef(null);

  const go = useCallback((i, backwards = false) => {
    if (!count) return;
    const next = (i + count) % count;
    if (next === current) return;
    setLeaving(current);
    setBack(backwards);
    setCurrent(next);
    setLoaded((s) => new Set([...s, next, (next + 1) % count]));
  }, [count, current]);

  useEffect(() => {
    if (count < 2 || paused) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;
    const t = setTimeout(() => { if (!document.hidden) go(current + 1); }, SLIDE_MS);
    return () => clearTimeout(t);
  }, [current, count, paused, go]);

  const alt = (b) => (b.title && b.title.trim().length > 2 ? b.title : 'Station Bicycles offers');

  return (
    <section
      className="st-hero"
      aria-roledescription="carousel"
      aria-label="Offers"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') go(current - 1, true);
        if (e.key === 'ArrowRight') go(current + 1);
      }}
    >
      <div className="st-hero-bg" aria-hidden="true">
        {slides.map((b, i) => (loaded.has(i) ? (
          <div key={b.image} className={`st-hero-bg-layer ${i === current ? 'on' : ''}`} style={{ backgroundImage: `url("${assetUrl(b.image)}")` }} />
        ) : null))}
      </div>
      <div className="st-hero-glow" aria-hidden="true" />

      <div className="st-hero-inner">
        <div
          className={`st-hero-stage ${back ? 'back' : ''}`}
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => {
            if (touchX.current == null) return;
            const dx = e.changedTouches[0].clientX - touchX.current;
            if (Math.abs(dx) > 40) go(current + (dx < 0 ? 1 : -1), dx > 0);
            touchX.current = null;
          }}
        >
          {count === 0 && <div className="st-hero-loading"><span className="st-spinner" aria-hidden="true" /> Loading offers…</div>}
          {slides.map((b, i) => (
            <div
              key={b.image}
              className={`st-hero-slide ${i === current ? 'on' : ''} ${i === leaving && i !== current ? 'out' : ''}`}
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
              <button type="button" className="st-hero-arrow prev" aria-label="Previous offer" onClick={() => go(current - 1, true)}>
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
                onClick={() => go(i, i < current)}
              >
                <i style={{ animationDuration: `${SLIDE_MS}ms` }} />
              </button>
            ))}
          </div>
        )}

        <div className="st-hero-actions">
          <Link to="/used-bicycles/cat_45.html" className="st-btn st-btn-primary">Shop Used Bicycles</Link>
          <button type="button" className="st-btn st-btn-ghost" onClick={onBookService}>Book A Service</button>
        </div>
      </div>

      <RidingBike />
    </section>
  );
}
