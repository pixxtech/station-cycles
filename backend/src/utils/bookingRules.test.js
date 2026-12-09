import test from 'node:test';
import assert from 'node:assert/strict';
import { availability, slotsForDate, slotProblem, londonNow, isValidBlockedDates, addDays, BOOK_AHEAD_DAYS } from './bookingRules.js';

// Wednesday 9 December 2026, 08:00 in London (GMT in winter).
const NOW = new Date('2026-12-09T08:00:00Z');

test('slots follow the opening hours for each weekday', () => {
  const weekday = slotsForDate('2026-12-10'); // Thursday 9:00–18:30
  assert.equal(weekday[0], '09:00');
  assert.equal(weekday.at(-1), '18:00');
  assert.equal(weekday.length, 19);
  const saturday = slotsForDate('2026-12-12'); // 9:00–18:00
  assert.equal(saturday.at(-1), '17:30');
  const sunday = slotsForDate('2026-12-13'); // 11:00–17:00
  assert.deepEqual([sunday[0], sunday.at(-1), sunday.length], ['11:00', '16:30', 12]);
  assert.deepEqual(slotsForDate('2026-02-30'), []);
});

test('London time is used, including summer time', () => {
  assert.deepEqual(londonNow(new Date('2026-07-01T08:15:00Z')), { date: '2026-07-01', minutes: 9 * 60 + 15 });
  assert.deepEqual(londonNow(new Date('2026-12-31T23:30:00Z')), { date: '2026-12-31', minutes: 23 * 60 + 30 });
});

test('today only offers slots at least an hour away', () => {
  const late = new Date('2026-12-09T14:10:00Z');
  const today = availability({ from: '2026-12-09', to: '2026-12-09', now: late })['2026-12-09'];
  assert.equal(today[0], '15:30');
});

test('booked slots, blocked dates and the past are left out', () => {
  const dates = availability({
    from: '2026-12-01', to: '2026-12-11', now: NOW,
    booked: ['2026-12-10 09:00'], blockedDates: ['2026-12-11']
  });
  assert.equal(dates['2026-12-08'], undefined);
  assert.equal(dates['2026-12-10'].includes('09:00'), false);
  assert.equal(dates['2026-12-10'].includes('09:30'), true);
  assert.deepEqual(dates['2026-12-11'], []);
});

test('bookings stop after the booking window', () => {
  const last = addDays('2026-12-09', BOOK_AHEAD_DAYS);
  const dates = availability({ from: last, to: addDays(last, 5), now: NOW });
  assert.deepEqual(Object.keys(dates), [last]);
});

test('slotProblem rejects bad, closed and past slots', () => {
  assert.equal(slotProblem('2026-12-10', '09:30', { now: NOW }), '');
  assert.notEqual(slotProblem('2026-12-10', '09:15', { now: NOW }), '');
  assert.notEqual(slotProblem('2026-12-08', '10:00', { now: NOW }), '');
  assert.notEqual(slotProblem('2026-12-10', '09:30', { now: NOW, blockedDates: ['2026-12-10'] }), '');
  assert.notEqual(slotProblem('nope', '09:30', { now: NOW }), '');
});

test('blocked dates must be real dates', () => {
  assert.equal(isValidBlockedDates(['2026-12-25', '2026-12-26']), true);
  assert.equal(isValidBlockedDates(['2026-13-01']), false);
  assert.equal(isValidBlockedDates('2026-12-25'), false);
});
