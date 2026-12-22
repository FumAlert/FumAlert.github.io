import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { BANDS, POLLUTANTS, band, currentHour, hourAhead, isOld, series } from '../js/air.js';
import { allStrings } from '../js/i18n.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

test('European index bands', () => {
  assert.equal(band('pm25', 0), 'good');
  assert.equal(band('pm25', 5.4), 'good');
  assert.equal(band('pm25', 5.5), 'fair');
  assert.equal(band('pm10', 120), 'moderate');
  assert.equal(band('no2', 101), 'veryPoor');
  assert.equal(band('o3', 500), 'extremelyPoor');
  assert.equal(band('co', 3), 'none');
  assert.equal(band('pm25', null), 'none');
  for (const name of [...BANDS, 'none']) assert.ok(allStrings[name], name);
});

test('old readings and the current model hour', () => {
  const now = Date.parse('2026-12-22T08:30:00Z');
  assert.equal(isOld('2026-12-21T09:00:00Z', now), false);
  assert.equal(isOld('2026-11-23T07:00:00Z', now), true);
  const hours = ['2026-12-22T07:00:00Z', '2026-12-22T08:00:00Z', '2026-12-22T09:00:00Z'];
  assert.equal(currentHour(hours, now), 1);
  assert.equal(currentHour(hours, now + 5 * 3600e3), -1);
  assert.equal(currentHour([], now), -1);
  assert.equal(hourAhead(hours, now, 0), 1);
  assert.equal(hourAhead(hours, now, 1), 2);
  assert.equal(hourAhead(hours, now, 3), -1); // beyond the stored forecast
  assert.equal(hourAhead([], now, 0), -1);
});

test('a station series starts at its first value and keeps later gaps', () => {
  const history = { first_hour_end: '2026-12-01T00:00:00Z', values: { pm25: [null, null, 4, null, 6] } };
  assert.deepEqual(series(history, 'pm25'), { times: [2, 3, 4].map((h) => Date.parse('2026-12-01T00:00:00Z') + h * 3600e3), values: [4, null, 6] });
  assert.deepEqual(series(history, 'o3'), { times: [], values: [] });
});

test('stored files keep measured and modelled data apart', () => {
  const stations = read('data/air/stations.json'), model = read('data/air/model.json');
  assert.equal(stations.evidence, 'measured');
  assert.equal(model.evidence, 'modelled');
  for (const key of Object.keys(POLLUTANTS)) assert.equal(stations.units[key], model.units[key]);
  for (const { place, county, lat, lon } of read('data/reference/air_stations.json').stations) {
    assert.ok(place && county && lat > 43.5 && lat < 48.4 && lon > 20 && lon < 30, place);
  }
});
