import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { allStrings, pickLanguage, translate } from '../js/i18n.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('Romanian is the default, the address wins over the saved choice', () => {
  assert.equal(pickLanguage('', null), 'ro');
  assert.equal(pickLanguage('', 'en'), 'en');
  assert.equal(pickLanguage('?lang=ro', 'en'), 'ro');
  assert.equal(pickLanguage('?lang=xx', null), 'ro');
});

test('Romanian plurals', () => {
  const say = (n) => translate('ro', 'detections', { n });
  assert.equal(say(0), '0 detecții termice');
  assert.equal(say(1), '1 detecție termică');
  assert.equal(say(19), '19 detecții termice');
  assert.equal(say(20), '20 de detecții termice');
  assert.equal(say(101), '101 detecții termice');
  assert.equal(say(1234), '1.234 de detecții termice');
});

test('both languages use the same placeholders', () => {
  const names = (v) => [...new Set((typeof v === 'object' ? v.other : v).match(/\{\w+\}/g))].sort().join();
  for (const [key, [ro, en]] of Object.entries(allStrings)) assert.equal(names(ro), names(en), key);
});

test('no Turkish cedillas in Romanian text', () => {
  const files = ['index.html', 'js/i18n.js', 'js/config.js', 'data/reference/news.json', 'data/reference/heat_sites.json', 'data/reference/places.json', 'data/reference/air_stations.json'];
  for (const file of files) assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8'), /[şţŞŢ]/, file);
});

test('every page exists in both languages', () => {
  assert.equal(html.match(/<article lang="ro">/g).length, html.match(/<article lang="en" hidden>/g).length);
});

test('the privacy page names every outside host the browser may contact', () => {
  const policy = html.match(/Content-Security-Policy" content="([^"]*)"/)[1];
  const hosts = [...new Set(policy.match(/https:\/\/[^\s;]+/g))].sort();
  // Adding a host means updating the privacy page, in both languages, and MANUAL.md first.
  assert.deepEqual(hosts, ['https://gibs.earthdata.nasa.gov', 'https://nominatim.openstreetmap.org', 'https://tile.openstreetmap.org']);
  const page = html.slice(html.indexOf('id="view-privacy"'));
  for (const name of ['GitHub Pages', 'OpenStreetMap', 'Nominatim', 'NASA']) assert.equal(page.split('<article lang="en"').filter((part) => part.includes(name)).length, 2, name);
});
