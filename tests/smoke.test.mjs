import assert from 'node:assert/strict';
import test from 'node:test';
import { bearing, beforeAfter, placesInside, position, smokeAreas, stationPair } from '../js/smoke.js';
import { destination } from '../js/wind.js';

const ORIGIN = [44.3, 26.12];
const WIND = { speed: 10, from: 270 }; // from the west, so smoke goes east
const at = (degrees, km) => { const [lat, lon] = destination(...ORIGIN, degrees, km); return { lat, lon }; };

test('bearing agrees with destination', () => {
  for (const angle of [0, 45, 133, 270, 359]) {
    const { lat, lon } = at(angle, 12);
    assert.ok(Math.abs(bearing(...ORIGIN, lat, lon) - angle) < 0.01, String(angle));
  }
});

test('inside means downwind and within an hour of travel', () => {
  assert.equal(position(ORIGIN, WIND, at(90, 9)).inside, true);
  assert.equal(position(ORIGIN, WIND, at(119, 9)).inside, true);
  assert.equal(position(ORIGIN, WIND, at(121, 9)).inside, false);
  assert.equal(position(ORIGIN, WIND, at(90, 11)).inside, false);
  assert.equal(position(ORIGIN, WIND, at(270, 5)).inside, false);
  assert.equal(position(ORIGIN, WIND, at(270, 0.3)).inside, true); // at the source
  assert.equal(position(ORIGIN, { speed: 3, from: 270 }, at(90, 1)).inside, false); // calm
  assert.equal(position(ORIGIN, { speed: 10, from: 185 }, at(359, 5)).inside, true); // across north
});

test('localities inside the area, nearest first', () => {
  const place = (name, p) => [name, 'Ilfov', p.lat, p.lon];
  const found = placesInside(ORIGIN, WIND, [place('Far', at(90, 8)), place('Behind', at(270, 2)), place('Near', at(80, 3))]);
  assert.deepEqual(found.map((p) => p.name), ['Near', 'Far']);
});

test('the comparison station is upwind, not beside the area', () => {
  const station = (code, p) => ({ code, ...p });
  const pair = stationPair(ORIGIN, WIND, [station('beside', at(130, 4)), station('in', at(90, 5)), station('up', at(280, 20)), station('remote', at(270, 80))]);
  assert.equal(pair.inside.station.code, 'in');
  assert.equal(pair.outside.station.code, 'up');
  assert.deepEqual(stationPair(ORIGIN, WIND, []), { inside: null, outside: null });
});

test('means before and after leave out the hour of the detection', () => {
  const history = { first_hour_end: '2026-12-20T01:00:00Z', values: { pm25: [1, 2, 3, 99, 10, 20, 30] } };
  assert.deepEqual(beforeAfter(history, 'pm25', Date.parse('2026-12-20T03:30:00Z')), [2, 20]);
  assert.equal(beforeAfter(history, 'pm25', Date.parse('2026-12-20T05:30:00Z')), null); // hours after are missing
  assert.equal(beforeAfter(history, 'pm25', Date.parse('2026-12-20T01:30:00Z')), null);
  assert.equal(beforeAfter({ ...history, values: { pm25: [1, null, 3, 99, 10, 20, 30] } }, 'pm25', Date.parse('2026-12-20T03:30:00Z')), null);
  assert.equal(beforeAfter(history, 'pm10', 0), null);
});

test('no area for known sites, calm air or missing wind, and one area per place and pass', () => {
  const fire = (id, lon = 26.12) => ({ geometry: { coordinates: [lon, 44.3] }, properties: { id, acquired_at: '2026-12-20T10:00:00Z' } });
  const wind = { a: WIND, b: WIND, far: WIND, plant: WIND, calm: { speed: 5, from: 90 } };
  const result = smokeAreas([fire('a'), fire('b', 26.125), fire('far', 26.3), fire('plant'), fire('calm'), fire('none')], wind, (f) => f.properties.id === 'plant');
  assert.deepEqual(result.areas.map((a) => a.ids), [['a', 'b'], ['far']]);
  assert.deepEqual([result.calm, result.sites, result.unknown].map((l) => l.map((f) => f.properties.id)), [['calm'], ['plant'], ['none']]);
});
