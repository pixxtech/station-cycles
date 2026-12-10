import React from 'react';

/** Grey placeholder shapes shown while a page loads (screen readers hear the label instead). */
export default function Skeleton({ variant = 'list', label = 'Loading…' }) {
  if (variant === 'product') {
    return (
      <div className="st-skel-wrap" role="status" aria-label={label}>
        <div className="st-skel-product">
          <div className="st-skeleton st-skel-img" />
          <div className="st-skel-lines">
            <div className="st-skeleton st-skel-line w60 tall" />
            <div className="st-skeleton st-skel-line w40" />
            <div className="st-skeleton st-skel-line w30 tall" />
            <div className="st-skeleton st-skel-line w90" />
            <div className="st-skeleton st-skel-line w80" />
          </div>
        </div>
      </div>
    );
  }
  if (variant === 'page') {
    return (
      <div className="st-skel-wrap" role="status" aria-label={label}>
        <div className="st-skeleton st-skel-line w50 tall" />
        {[90, 95, 85, 92, 70, 88, 60].map((w, i) => <div key={i} className={`st-skeleton st-skel-line w${Math.round(w / 10) * 10}`} />)}
      </div>
    );
  }
  return (
    <div className="st-skel-wrap" role="status" aria-label={label}>
      <div className="st-skeleton st-skel-line w40 tall" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="st-skel-row">
          <div className="st-skeleton st-skel-thumb" />
          <div className="st-skel-lines">
            <div className="st-skeleton st-skel-line w60" />
            <div className="st-skeleton st-skel-line w90" />
            <div className="st-skeleton st-skel-line w30" />
          </div>
        </div>
      ))}
    </div>
  );
}
