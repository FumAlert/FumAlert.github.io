import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { findLocality, nearest, placeName } from '../js/places.js';

const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const fire = (id, lat, lon) => ({ geometry: { coordinates: [lon, lat] }, properties: { id, county: 'Ilfov' } });
const LIST = [['Sintești', 'Ilfov', 44.3005, 26.1213], ['Vidra', 'Ilfov', 44.2606, 26.1697]];

test('nearest locality in the list', () => {
  assert.equal(nearest(44.30, 26.12, LIST).name, 'Sintești');
  assert.equal(nearest(44.26, 26.17, LIST).name, 'Vidra');
  assert.equal(nearest(44.26, 26.17, []), null);
});

test('a stored locality comes before the list, and its distance is computed', () => {
  const stored = { a: { name: 'Crețești', commune: 'Vidra', county: null, lat: 44.31, lon: 26.12 }, b: null };
  const found = findLocality(fire('a', 44.30, 26.12), stored, LIST);
  assert.equal(placeName(found), 'Crețești (Vidra)');
  assert.equal(found.county, 'Ilfov');
  assert.ok(Math.abs(found.km - 1.11) < 0.01);
  assert.equal(findLocality(fire('b', 44.30, 26.12), stored, LIST).name, 'Sintești'); // asked, no locality
  assert.equal(findLocality(fire('c', 44.30, 26.12), stored, []), null);
});

test('every stored detection has a locality within 10 km', () => {
  const { months } = read('data/fires/index.json');
  const list = read('data/reference/places.json').places;
  for (const { month, file } of months) {
    let stored = {};
    try { stored = read(`data/places/${month}.json`).places; } catch { /* not collected yet */ }
    for (const f of read(`data/fires/${file}`).features) assert.ok(findLocality(f, stored, list).km < 10, f.properties.id);
  }
});
