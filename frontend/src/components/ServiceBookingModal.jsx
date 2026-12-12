import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api';
import { useStore } from '../context/StoreContext';
import '../styles/booking.css';

// Workshop booking in steps: service, date & time, details, check, done.
// Free slots come from the API, which applies the shop hours, existing bookings and closed dates.

const STEPS = [
  { title: 'Choose a Service', hint: 'Please choose the service your bike needs', heading: 'Service Selection', icon: '🔧' },
  { title: 'Select Date & Time', hint: 'Please select a date and time to bring your bike in', heading: 'Date & Time Selection', icon: '📅' },
  { title: 'Enter Your Information', hint: 'Please enter your contact information', heading: 'Customer Information', icon: '📝' },
  { title: 'Check Your Booking', hint: 'Double-check your booking, then confirm it', heading: 'Booking Details', icon: '✔' }
];
const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const EMPTY_DETAILS = { firstName: '', lastName: '', phone: '', email: '', bikeModel: '', notes: '', whatsapp: false };
const SHOP_PHONE = '020 8520 6988';
const SHOP_WHATSAPP = '+44 7460 306205';
const OPENING_HOURS = [
  ['Monday – Friday', '9:00am – 6:30pm'],
  ['Saturday', '9:00am – 6:00pm'],
  ['Sunday', '11:00am – 5:00pm'],
  ['Bank Holidays', '10:00am – 5:00pm']
];

const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const monthName = (y, m) => new Date(Date.UTC(y, m, 1)).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' });
const niceDate = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const niceTime = (t) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${pad(m)}${h < 12 ? 'am' : 'pm'}`;
};
const price = (s) => (s?.price == null ? 'Quote' : `£${s.price.toFixed(2)}`);

function Summary({ service, date, time }) {
  return (
    <aside className="sb-summary">
      <h3>Summary</h3>
      {service ? (
        <>
          <p className="sb-summary-service">{service.title}</p>
          {date && <p className="sb-summary-when">{niceDate(date)}{time ? `, ${niceTime(time)}` : ''}</p>}
          <div className="sb-summary-costs">
            <p className="sb-summary-label">Cost breakdown</p>
            <div><span>{service.title}</span><span>{price(service)}</span></div>
            <div className="sb-summary-total"><span>Total</span><span>{price(service)}</span></div>
            <p className="sb-summary-note">Labour only, parts extra. Pay in the shop when you collect your bike.</p>
          </div>
        </>
      ) : <p className="sb-summary-empty">Choose a service to start.</p>}
    </aside>
  );
}

export default function ServiceBookingModal() {
  const { serviceModalOpen, setServiceModalOpen } = useStore();
  const [step, setStep] = useState(0);
  const [services, setServices] = useState([]);
  const [service, setService] = useState(null);
  const [month, setMonth] = useState(null); // { y, m } with m 0–11
  const [dates, setDates] = useState({});
  const [today, setToday] = useState('');
  const [lastDate, setLastDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const loadMonth = useCallback(async (y, m) => {
    setLoading(true);
    setLoadError('');
    try {
      const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      const res = await api.get('/store/booking/availability', { params: { from: ymd(y, m, 1), to: ymd(y, m, lastDay) } });
      setDates(res.data.dates || {});
      setToday(res.data.today);
      setLastDate(res.data.lastDate);
      setServices(res.data.services || []);
    } catch {
      setLoadError(`Booking times could not be loaded. Please try again, or call us on ${SHOP_PHONE}.`);
    } finally {
      setLoading(false);
    }
  }, []);

  // Each time the booker opens, show the current month (in London time once the API has answered).
  useEffect(() => {
    if (!serviceModalOpen) return undefined;
    const now = new Date();
    setMonth({ y: now.getFullYear(), m: now.getMonth() });
    loadMonth(now.getFullYear(), now.getMonth());
    document.body.style.overflow = 'hidden';
    // The Tawk.to chat bubble sits above everything and would cover the Next button.
    const tawk = window.Tawk_API;
    if (typeof tawk?.hideWidget === 'function') tawk.hideWidget();
    return () => {
      document.body.style.overflow = '';
      if (typeof tawk?.showWidget === 'function') tawk.showWidget();
    };
  }, [serviceModalOpen, loadMonth]);

  const reset = () => {
    setDone(false); setStep(0); setService(null); setDate(''); setTime(''); setDetails(EMPTY_DETAILS); setFormError('');
  };
  const close = () => {
    setServiceModalOpen(false);
    if (done) reset();
  };

  useEffect(() => {
    if (!serviceModalOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const changeMonth = (delta) => {
    let { y, m } = month;
    m += delta;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    setMonth({ y, m });
    loadMonth(y, m);
  };

  const calendar = useMemo(() => {
    if (!month) return [];
    const { y, m } = month;
    const blanks = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7; // weeks start on Monday
    const days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return [...Array(blanks).fill(null), ...Array.from({ length: days }, (_, i) => ymd(y, m, i + 1))];
  }, [month]);

  const monthKey = month ? `${month.y}-${pad(month.m + 1)}` : '';
  const canPrev = Boolean(today) && monthKey > today.slice(0, 7);
  const canNext = Boolean(lastDate) && monthKey < lastDate.slice(0, 7);

  const validateDetails = () => {
    if (!details.firstName.trim()) return 'Please enter your first name.';
    if (!/^[0-9+().\s-]{6,25}$/.test(details.phone.trim())) return 'Please enter a valid phone number.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.email.trim())) return 'Please enter a valid email address.';
    return '';
  };

  const next = () => {
    setFormError('');
    if (step === 2) {
      const problem = validateDetails();
      if (problem) { setFormError(problem); return; }
    }
    setStep((s) => s + 1);
  };

  const submit = async () => {
    setSubmitting(true);
    setFormError('');
    try {
      await api.post('/store/service-booking', {
        name: `${details.firstName.trim()} ${details.lastName.trim()}`.trim(),
        email: details.email.trim(),
        phone: details.phone.trim(),
        bikeModel: details.bikeModel,
        notes: details.notes,
        servicePackage: service.name,
        bookingDate: date,
        bookingTime: time,
        whatsappOptIn: details.whatsapp === true
      });
      setDone(true);
    } catch (err) {
      const data = err.response?.data;
      setFormError(data?.message || `Your booking could not be sent. Please try again, or call us on ${SHOP_PHONE}.`);
      if (data?.slotTaken) {
        // Someone else took the time: go back to the calendar with fresh times.
        setTime('');
        setStep(1);
        const [y, m] = date.split('-').map(Number);
        setMonth({ y, m: m - 1 });
        loadMonth(y, m - 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!serviceModalOpen) return null;

  const current = STEPS[step];
  const set = (field) => (e) => setDetails({ ...details, [field]: e.target.value });
  const nextDisabled = (step === 0 && !service) || (step === 1 && (!date || !time || !dates[date]?.includes(time)));

  return (
    <div className="sb-overlay" role="dialog" aria-modal="true" aria-label="Book a bike service" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sb-modal">
        <button type="button" className="sb-close" onClick={close} aria-label="Close">✕</button>

        {done ? (
          <div className="sb-done">
            <div className="sb-done-icon" aria-hidden="true">✔</div>
            <h2>Thank you, your booking is confirmed</h2>
            <p><strong>{service.title}</strong></p>
            <p>{niceDate(date)} at {niceTime(time)}</p>
            <p>Please bring your bike to Station Bicycles, 1 Upper Walthamstow Road, London E17 3QG.</p>
            <p>We have emailed the details to <strong>{details.email}</strong>.</p>
            <div className="sb-done-contact">
              <p>To change or cancel your booking:</p>
              <a className="sb-done-call" href="tel:02085206988">📞 Call {SHOP_PHONE}</a>
              <a className="sb-done-wa" href={`https://wa.me/${SHOP_WHATSAPP.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp {SHOP_WHATSAPP}</a>
            </div>
            <div className="sb-done-hours">
              <h3>Shop opening hours</h3>
              <dl>
                {OPENING_HOURS.map(([days, hours]) => (
                  <React.Fragment key={days}><dt>{days}</dt><dd>{hours}</dd></React.Fragment>
                ))}
              </dl>
            </div>
            <button type="button" className="sb-btn sb-btn-primary" onClick={close}>Close</button>
          </div>
        ) : (
          <div className="sb-grid">
            <div className="sb-intro">
              <div className="sb-step-icon" aria-hidden="true">{current.icon}</div>
              <h2>{current.title}</h2>
              <p>{current.hint}</p>
              <ol className="sb-progress" aria-label="Booking steps">
                {STEPS.map((s, i) => (
                  <li key={s.title} className={i === step ? 'current' : i < step ? 'done' : ''}>{s.title}</li>
                ))}
              </ol>
              <p className="sb-help">Questions?<br />Call <a href="tel:02085206988">{SHOP_PHONE}</a> for help</p>
            </div>

            <div className="sb-main">
              <h3 className="sb-main-title"><span className="sb-step-no">Step {step + 1} of 4</span>{current.heading}</h3>
              <div className="sb-main-body">
                {loadError && <p className="sb-error" role="alert">{loadError}</p>}

                {step === 0 && (
                  <div className="sb-services">
                    {services.length === 0 && loading && <p className="sb-muted">Loading…</p>}
                    {services.map((s) => (
                      <button type="button" key={s.name} className={`sb-service ${service?.name === s.name ? 'selected' : ''}`} onClick={() => setService(s)} aria-pressed={service?.name === s.name}>
                        <span className="sb-service-head"><strong>{s.title}</strong><span className="sb-service-price">{price(s)}</span></span>
                        <span className="sb-service-desc">{s.description}</span>
                      </button>
                    ))}
                  </div>
                )}

                {step === 1 && month && (
                  <div>
                    <div className="sb-cal-head">
                      <h4>{monthName(month.y, month.m)} <span>{month.y}</span></h4>
                      <div>
                        <button type="button" onClick={() => changeMonth(-1)} disabled={!canPrev || loading} aria-label="Previous month">‹</button>
                        <button type="button" onClick={() => changeMonth(1)} disabled={!canNext || loading} aria-label="Next month">›</button>
                      </div>
                    </div>
                    <div className={`sb-cal ${loading ? 'loading' : ''}`}>
                      {WEEKDAYS.map((w, i) => <div key={i} className="sb-cal-wd">{w}</div>)}
                      {calendar.map((d, i) => {
                        if (!d) return <div key={`blank${i}`} />;
                        const free = dates[d]?.length || 0;
                        return (
                          <button
                            type="button"
                            key={d}
                            className={`sb-day ${free ? 'open' : 'closed'} ${d === date ? 'selected' : ''} ${d === today ? 'today' : ''}`}
                            disabled={!free}
                            onClick={() => setDate(d)}
                            aria-label={`${niceDate(d)}: ${free ? `${free} times free` : 'not available'}`}
                          >
                            {Number(d.slice(8))}
                          </button>
                        );
                      })}
                    </div>
                    {date && dates[date] ? (
                      <>
                        <p className="sb-slots-title">Pick a time for <strong>{niceDate(date)}</strong></p>
                        <div className="sb-slots">
                          {dates[date].map((t) => (
                            <button type="button" key={t} className={`sb-slot ${t === time ? 'selected' : ''}`} onClick={() => setTime(t)} aria-pressed={t === time}>{niceTime(t)}</button>
                          ))}
                        </div>
                      </>
                    ) : (!loading && <p className="sb-muted">Choose a day with a green line to see the free times.</p>)}
                  </div>
                )}

                {step === 2 && (
                  <div className="sb-form">
                    <input aria-label="First name" placeholder="First Name *" value={details.firstName} onChange={set('firstName')} autoComplete="given-name" maxLength={60} />
                    <input aria-label="Last name" placeholder="Last Name" value={details.lastName} onChange={set('lastName')} autoComplete="family-name" maxLength={60} />
                    <input aria-label="Phone number" placeholder="Phone Number *" type="tel" value={details.phone} onChange={set('phone')} autoComplete="tel" maxLength={25} />
                    <input aria-label="Email address" placeholder="Email Address *" type="email" value={details.email} onChange={set('email')} autoComplete="email" maxLength={200} />
                    <input aria-label="Your bicycle" className="sb-wide" placeholder="Your Bicycle (make / model)" value={details.bikeModel} onChange={set('bikeModel')} maxLength={200} />
                    <textarea aria-label="Comments" className="sb-wide" rows={3} placeholder="Anything else we should know? (e.g. puncture, noisy gears)" value={details.notes} onChange={set('notes')} maxLength={2000} />
                    <label className="sb-wide sb-check">
                      <input type="checkbox" checked={details.whatsapp} onChange={(e) => setDetails((d) => ({ ...d, whatsapp: e.target.checked }))} />
                      <span>Also send my booking confirmation on WhatsApp to this phone number</span>
                    </label>
                  </div>
                )}

                {step === 3 && (
                  <dl className="sb-review">
                    <dt>Service</dt><dd>{service.title} ({price(service)})</dd>
                    <dt>Date &amp; time</dt><dd>{niceDate(date)}, {niceTime(time)}</dd>
                    <dt>Name</dt><dd>{`${details.firstName} ${details.lastName}`.trim()}</dd>
                    <dt>Phone</dt><dd>{details.phone}</dd>
                    <dt>Email</dt><dd>{details.email}</dd>
                    {details.whatsapp && <><dt>WhatsApp</dt><dd>Confirmation also sent to {details.phone}</dd></>}
                    {details.bikeModel && <><dt>Bicycle</dt><dd>{details.bikeModel}</dd></>}
                    {details.notes && <><dt>Notes</dt><dd>{details.notes}</dd></>}
                    <dt>Payment</dt><dd>Pay in the shop when you collect your bike. No payment is taken online.</dd>
                  </dl>
                )}

                {formError && <p className="sb-error" role="alert">{formError}</p>}
              </div>

              <div className="sb-actions">
                {step > 0 ? <button type="button" className="sb-btn sb-btn-back" onClick={() => { setFormError(''); setStep(step - 1); }}>← Back</button> : <span />}
                {step < 3 && <button type="button" className="sb-btn sb-btn-primary" onClick={next} disabled={nextDisabled}>Next →</button>}
                {step === 3 && <button type="button" className="sb-btn sb-btn-primary" onClick={submit} disabled={submitting}>{submitting ? 'Booking…' : 'Confirm Booking'}</button>}
              </div>
            </div>

            <Summary service={service} date={date} time={time} />
          </div>
        )}
      </div>
    </div>
  );
}
