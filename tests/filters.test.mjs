import assert from 'node:assert/strict';
import test from 'node:test';
import * as f from '../js/filters.js';

const fire = (lat, lon, acquired_at, county = 'Ilfov') => ({ geometry: { coordinates: [lon, lat] }, properties: { acquired_at, county } });
const TZ = 'Europe/Bucharest';

test('radius filter around Sintești', () => {
  const area = { center: [44.3005, 26.1213], radiusKm: 5 };
  assert.ok(f.inArea(fire(44.34, 26.1213), area));   // 4.4 km
  assert.ok(!f.inArea(fire(44.35, 26.1213), area));  // 5.5 km
});

test('county filter', () => {
  assert.ok(f.inArea(fire(0, 0, '', 'București'), { counties: ['București', 'Ilfov'] }));
  assert.ok(!f.inArea(fire(0, 0, '', 'București'), { counties: ['Ilfov'] }));
  assert.ok(f.inArea(fire(0, 0), {}));
});

test('custom dates are Romanian calendar days, in winter and summer', () => {
  const now = Date.parse('2026-12-22T08:00:00Z');
  const winter = f.timeWindow('custom', '2026-12-01', '2026-12-01', now, TZ);
  assert.equal(new Date(winter.start).toISOString(), '2026-11-30T22:00:00.000Z');
  assert.equal(new Date(winter.end).toISOString(), '2026-12-01T21:59:59.000Z');
  assert.equal(f.zonedTime('2026-07-01', '00:00:00', TZ), Date.parse('2026-06-30T21:00:00Z'));
  assert.equal(f.zonedTime('2026-10-25', '23:59:59', TZ), Date.parse('2026-10-25T21:59:59Z')); // clocks change
  assert.equal(f.timeWindow('custom', '2026-12-02', '2026-12-01', now, TZ), null);
  assert.equal(f.timeWindow('custom', '', '2026-12-01', now, TZ), null);
});

test('rolling period', () => {
  const now = Date.parse('2026-12-22T08:00:00Z');
  const day = f.timeWindow('24', '', '', now, TZ);
  assert.ok(f.inPeriod(fire(0, 0, '2026-12-21T08:00:00Z'), day));
  assert.ok(!f.inPeriod(fire(0, 0, '2026-12-21T07:59:00Z'), day));
});

test('months touched by a period', () => {
  const months = (a, b) => f.monthsIn({ start: Date.parse(a), end: Date.parse(b) });
  assert.deepEqual(months('2026-11-30T22:00:00Z', '2027-01-01T00:00:00Z'), ['2026-11', '2026-12', '2027-01']);
  assert.deepEqual(months('2026-01-31T10:00:00Z', '2026-03-01T00:00:00Z'), ['2026-01', '2026-02', '2026-03']);
});

test('coverage gaps are noticed', () => {
  const sources = { a: { coverage: [['2026-12-15T00:00:00Z', '2026-12-22T00:00:00Z']] } };
  const range = (a, b) => ({ start: Date.parse(a), end: Date.parse(b) });
  assert.ok(f.isCovered(sources, range('2026-12-16T00:00:00Z', '2026-12-22T00:00:00Z'), 0));
  assert.ok(!f.isCovered(sources, range('2026-11-22T00:00:00Z', '2026-12-22T00:00:00Z'), 0));
});

test('place search ignores diacritics and prefers exact names', () => {
  const places = [['Vidrasău', 'Mureș', 0, 0], ['Vidra', 'Ilfov', 0, 0], ['Sintești', 'Ilfov', 0, 0], ['Vidra', 'Alba', 0, 0]];
  assert.equal(f.searchPlaces(places, 'sintesti')[0][0], 'Sintești');
  assert.deepEqual(f.searchPlaces(places, 'VIDRA').map((p) => p[1]), ['Alba', 'Ilfov', 'Mureș']);
  assert.deepEqual(f.searchPlaces(places, 'v'), []);
});

test('marker size', () => {
  assert.equal(f.radiusFor(null), 4);
  assert.equal(f.radiusFor(1000), 22);
  assert.ok(Math.abs(f.radiusFor(40) / f.radiusFor(10) - 2) < 1e-9);
});
