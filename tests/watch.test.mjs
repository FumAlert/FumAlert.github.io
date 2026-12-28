import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { AREAS } from '../js/config.js';
import { around, nearestStation } from '../js/watch.js';

const area = AREAS.find((a) => a.id === 'sintesti');
const fire = (lat, lon) => ({ geometry: { coordinates: [lon, lat] }, properties: {} });

test('counts detections inside the circle and finds the closest one outside', () => {
  const near = fire(44.31, 26.12), far = fire(44.6, 26.1), further = fire(45.6, 26.1);
  const result = around(area, [further, near, far]);
  assert.deepEqual(result.inside, [near]);
  assert.equal(result.closest.feature, far);
  assert.ok(result.closest.km > 33 && result.closest.km < 34);
  assert.deepEqual(around(area, []), { inside: [], closest: null });
});

test('nearest station with particle readings', () => {
  const stations = [{ code: 'gas', lat: 44.3, lon: 26.12 }, { code: 'dust', lat: 44.35, lon: 26.12 }, { code: 'silent', lat: 44.3, lon: 26.12 }];
  const latest = { gas: { no2: [1, ''] }, dust: { pm10: [20, ''] } };
  assert.equal(nearestStation(area, { stations, latest }).station.code, 'dust');
  assert.equal(nearestStation(area, { stations: [], latest }), null);
});

test('every report about a place has a source, a date and both languages', () => {
  const { reports, searched_at } = JSON.parse(readFileSync(new URL('../data/reference/area_news.json', import.meta.url)));
  for (const r of reports) {
    assert.ok(AREAS.some((a) => a.id === r.area && a.center));
    assert.ok(r.publisher && r.url.startsWith('https://') && r.summary.ro && r.summary.en);
    assert.ok(Date.parse(r.published_at) < Date.parse(searched_at));
  }
});

test('Sintești and Vidra are watched', () => {
  assert.deepEqual(AREAS.filter((a) => a.center).map((a) => a.name), ['Sintești', 'Vidra']);
});
