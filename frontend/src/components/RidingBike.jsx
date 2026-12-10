import React from 'react';

/** Decorative animation: a cyclist riding along a road at the bottom of the homepage banner. */
export default function RidingBike() {
  const wheel = (cx) => (
    <g transform={`translate(${cx} 62)`}><g className="st-wheel">
      <circle r="21" fill="none" stroke="currentColor" strokeWidth="4" />
      <circle r="3" fill="currentColor" />
      {[0, 30, 60, 90, 120, 150].map((a) => (
        <line key={a} x1="0" y1="-19" x2="0" y2="19" stroke="currentColor" strokeWidth="1.2" transform={`rotate(${a})`} />
      ))}
    </g></g>
  );
  return (
    <div className="st-road" aria-hidden="true">
      <div className="st-road-line" />
      <div className="st-rider">
        <svg viewBox="0 -12 150 100" width="150" height="100" focusable="false">
          {wheel(32)}
          {wheel(114)}
          {/* frame */}
          <g fill="none" stroke="#f39200" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M32 62 L60 62 L50 34 Z" />
            <path d="M60 62 L92 34 L50 34" />
            <path d="M92 34 L114 62" />
            <path d="M92 34 L88 24 L98 22" />
            <path d="M50 34 L47 27" />
          </g>
          <path d="M40 26 h14" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          {/* crank and pedals */}
          <g transform="translate(60 62)"><g className="st-crank">
            <line x1="0" y1="-9" x2="0" y2="9" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
            <circle r="4.5" fill="#f39200" />
          </g></g>
          {/* rider */}
          <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M49 25 L76 8" />
            <path d="M76 8 L94 22" strokeWidth="4" />
            <path className="st-leg-a" d="M49 25 L63 44 L60 56" strokeWidth="4.5" />
          </g>
          <circle cx="82" cy="-1" r="7.5" fill="currentColor" />
          <path d="M74 -4 a9 9 0 0 1 17 -1 z" fill="#f39200" />
        </svg>
      </div>
    </div>
  );
}
