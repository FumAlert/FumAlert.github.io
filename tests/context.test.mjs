import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { contextFor, matchReport } from '../js/context.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url)));
const report = { lat: 45, lon: 25, start: '2026-12-21T10:00:00Z', end: '2026-12-21T13:00:00Z' };
const fire = (lat, lon, acquired_at, id = 'x') => ({ geometry: { coordinates: [lon, lat] }, properties: { acquired_at, id } });

test('match strength depends on both distance and time', () => {
  const strength = (lat, time) => matchReport(fire(lat, 25, time), report)?.strength ?? null;
  assert.equal(strength(45.01, '2026-12-21T11:00:00Z'), 'strong');    // 1.1 km, during the fire
  assert.equal(strength(45.03, '2026-12-21T11:00:00Z'), 'possible');  // 3.3 km
  assert.equal(strength(45.01, '2026-12-21T20:00:00Z'), 'possible');  // 7 h later
  assert.equal(strength(45.06, '2026-12-21T11:00:00Z'), null);        // 6.7 km
  assert.equal(strength(45.01, '2026-12-23T11:00:00Z'), null);        // two days later
});

test('an unsearched detection is not reported as "nothing found"', () => {
  const data = { news: { reports: [], searched_at: 'S', searched_detections: ['a'] }, sites: [] };
  assert.equal(contextFor(fire(45, 25, report.start, 'a'), data).searched, 'S');
  assert.equal(contextFor(fire(45, 25, report.start, 'b'), data).searched, null);
});

test('every report has a source, and every cause names who stated it', () => {
  for (const r of read('reference/news.json').reports) {
    assert.ok(r.links.length && r.links.every((l) => l.url.startsWith('https://') && l.publisher && l.published_at));
    assert.ok(!r.cause || r.cause_source);
  }
});

test('researched detections of December 2026', () => {
  const data = { news: read('reference/news.json'), sites: read('reference/heat_sites.json').sites };
  const checked = read('fires/2026-12.geojson').features.filter((f) => data.news.searched_detections.includes(f.properties.id));
  const found = checked.map((f) => contextFor(f, data));
  assert.equal(found.filter((c) => c.reports.length).length, 1);
  assert.equal(found.filter((c) => c.site).length, 11);
  assert.equal(found.filter((c) => !c.site && !c.reports.length).length, 7);
});
