import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.L = { divIcon: () => ({}) }; // the module draws with Leaflet, which needs a browser
const { spotsIn } = await import('../js/meteosat.js');

test('a spot counts when any part of it falls in the period, newest first', () => {
  const spot = (id, first, last) => ({ id, first_at: `2026-12-28T${first}:00Z`, last_at: `2026-12-28T${last}:00Z` });
  const range = { start: Date.parse('2026-12-28T06:00:00Z'), end: Date.parse('2026-12-28T10:00:00Z') };
  const spots = [spot('before', '04:00', '05:50'), spot('across', '05:00', '06:10'), spot('whole', '05:00', '11:00'), spot('after', '10:10', '10:20')];
  assert.deepEqual(spotsIn(spots, range).map((s) => s.id), ['whole', 'across']);
});
