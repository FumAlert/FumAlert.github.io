import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { distanceKm } from '../js/filters.js';
import { allStrings } from '../js/i18n.js';
import { HALF_ANGLE, blowsTo, compass, destination, sector } from '../js/wind.js';

test('wind from the west carries smoke east', () => {
  assert.equal(blowsTo(270), 90);
  assert.equal(blowsTo(90), 270);
  assert.equal(compass(blowsTo(225)), 'northEast');
  assert.equal(compass(0), 'north');
  assert.equal(compass(350), 'north');
  assert.equal(compass(360), 'north');
  for (let d = 0; d < 360; d += 45) assert.ok(allStrings[compass(d)], compass(d));
});

test('distances and bearings on the map', () => {
  const [lat, lon] = destination(44.3, 26.1, 90, 20);
  assert.ok(lon > 26.1 && Math.abs(lat - 44.3) < 0.01);
  assert.ok(Math.abs(distanceKm(44.3, 26.1, lat, lon) - 20) < 0.01);
  assert.ok(destination(44.3, 26.1, 180, 20)[0] < 44.3);
});

test('the smoke area lies downwind and disappears in light wind', () => {
  assert.equal(sector(44.3, 26.1, { speed: 5, from: 90 }), null);
  const [start, ...arc] = sector(44.3, 26.1, { speed: 12, from: 180 }); // southerly wind
  assert.deepEqual(start, [44.3, 26.1]);
  assert.equal(arc.length, 2 * HALF_ANGLE / 5 + 1);
  for (const [lat, lon] of arc) {
    assert.ok(lat > 44.3);
    assert.ok(Math.abs(distanceKm(44.3, 26.1, lat, lon) - 12) < 0.01);
  }
});

test('stored wind is marked as modelled', () => {
  const folder = new URL('../data/weather/', import.meta.url);
  const files = readdirSync(folder).filter((name) => name.endsWith('.json'));
  assert.ok(files.length);
  for (const name of files) assert.equal(JSON.parse(readFileSync(new URL(name, folder), 'utf8')).evidence, 'modelled', name);
});
