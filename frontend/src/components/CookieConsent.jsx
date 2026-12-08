import React, { useEffect, useState } from 'react';
import { getConsent, hasAnyTag, setConsent } from '../utils/tracking';

/**
 * Cookie choice bar. Fixed to the bottom of the screen so it never moves page content (no layout shift).
 * Shown only while the visitor has not chosen and only if marketing/analytics tags are configured.
 */
export default function CookieConsent() {
  const [choice, setChoice] = useState(() => getConsent());

  useEffect(() => {
    const sync = () => setChoice(getConsent());
    window.addEventListener('sb-consent-change', sync);
    return () => window.removeEventListener('sb-consent-change', sync);
  }, []);

  if (!hasAnyTag() || choice) return null;

  return (
    <div className="ec-cookie-bar" role="dialog" aria-live="polite" aria-label="Cookie choice">
      <p>
        We use cookies to measure visits and to show relevant adverts (Google and Facebook).
        Essential cookies needed for the shop and your basket are always on.
      </p>
      <div className="ec-cookie-actions">
        <button type="button" className="ec-cookie-reject" onClick={() => setConsent('denied')}>
          Reject
        </button>
        <button type="button" className="ec-cookie-accept" onClick={() => setConsent('granted')}>
          Accept
        </button>
      </div>
    </div>
  );
}
