// Workshop booking: opening hours, time slots and the checks a booking must pass.
// Times are shop (London) local time. Change the hours or slot length here.

export const SLOT_MINUTES = 30;
export const BOOK_AHEAD_DAYS = 60;
// A same-day slot must start at least this long from now, so the workshop can see the booking.
export const SAME_DAY_NOTICE_MINUTES = 60;

// 0 = Sunday … 6 = Saturday. [open, close] in minutes after midnight; the last slot starts SLOT_MINUTES before closing.
export const OPENING_HOURS = {
  0: [11 * 60, 17 * 60],
  1: [9 * 60, 18 * 60 + 30],
  2: [9 * 60, 18 * 60 + 30],
  3: [9 * 60, 18 * 60 + 30],
  4: [9 * 60, 18 * 60 + 30],
  5: [9 * 60, 18 * 60 + 30],
  6: [9 * 60, 18 * 60]
};

// Prices from the Repair / Services page (labour only; parts extra). Keep both in step.
export const SERVICE_PACKAGES = [
  { name: 'Service A - Standard Service (£30)', title: 'Service A: Standard Service', price: 30, description: '32-point safety check (bicycle MOT); brakes and gears adjusted; chain lubricated; tyres inflated.' },
  { name: 'Service B - General Service (£45)', title: 'Service B: General Service', price: 45, description: 'Everything in Service A, plus both wheels trued, and brake pads, cables, tyres or tubes replaced if needed.' },
  { name: 'Service C - Full Service (£70)', title: 'Service C: Full Service', price: 70, description: 'Everything in Service B, plus bottom bracket, headset and hubs stripped and regreased; drivetrain cleaned; full bike clean.' },
  { name: 'Other Repair / Quote', title: 'Other Repair / Quote', price: null, description: 'Puncture, brakes, gears, wheel or anything else. Tell us what you need and we will quote.' }
];

// Packages the old booking form used; kept so older bookings stay valid.
export const LEGACY_PACKAGES = ['Basic Service (£45)', 'General Service (£65)', 'Full Service (£90)', 'Custom Repair / Quote'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

const pad = (n) => String(n).padStart(2, '0');
export const toTime = (minutes) => `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// The shop's local date (YYYY-MM-DD) and minutes after midnight for an instant.
export function londonNow(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(now).map((p) => [p.type, p.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

export function addDays(date, days) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function isRealDate(date) {
  if (typeof date !== 'string' || !DATE_RE.test(date)) return false;
  const d = new Date(`${date}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === date;
}

// Every slot start time on a date, ignoring bookings.
export function slotsForDate(date) {
  if (!isRealDate(date)) return [];
  const [open, close] = OPENING_HOURS[new Date(`${date}T12:00:00Z`).getUTCDay()] || [];
  if (open === undefined) return [];
  const out = [];
  for (let m = open; m + SLOT_MINUTES <= close; m += SLOT_MINUTES) out.push(toTime(m));
  return out;
}

// Free slots per date from `from` to `to` (inclusive), leaving out blocked dates, booked slots and the past.
export function availability({ from, to, booked = [], blockedDates = [], now = new Date() }) {
  const today = londonNow(now);
  const last = addDays(today.date, BOOK_AHEAD_DAYS);
  const start = from < today.date ? today.date : from;
  const end = to > last ? last : to;
  const taken = new Set(booked);
  const blocked = new Set(blockedDates);
  const dates = {};
  for (let date = start; date <= end; date = addDays(date, 1)) {
    if (blocked.has(date)) { dates[date] = []; continue; }
    dates[date] = slotsForDate(date).filter((time) =>
      !taken.has(`${date} ${time}`) &&
      (date !== today.date || toMinutes(time) >= today.minutes + SAME_DAY_NOTICE_MINUTES));
  }
  return dates;
}

// Checks a requested slot. Returns an error message, or '' when the slot can be booked (bookings aside).
export function slotProblem(date, time, { blockedDates = [], now = new Date() } = {}) {
  if (!isRealDate(date) || typeof time !== 'string' || !TIME_RE.test(time)) return 'Please choose a date and time.';
  const free = availability({ from: date, to: date, blockedDates, now })[date];
  if (!free || !free.includes(time)) return 'That time is not available. Please choose another time.';
  return '';
}

export function isValidBlockedDates(list) {
  return Array.isArray(list) && list.length <= 366 && list.every(isRealDate);
}
