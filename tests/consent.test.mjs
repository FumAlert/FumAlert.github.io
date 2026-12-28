import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('the prompt offers yes and no, and so does each privacy page', () => {
  const prompt = html.slice(html.indexOf('id="consent"'), html.indexOf('<div id="map">'));
  const privacy = html.slice(html.indexOf('id="view-privacy"'));
  for (const value of ['yes', 'no']) {
    assert.equal(prompt.split(`data-choice="${value}"`).length, 2, value);
    assert.equal(privacy.split(`data-choice="${value}"`).length, 3, value);
  }
  assert.match(prompt, /href="#privacy"/);
});

test('the privacy page names both stored choices in both languages', () => {
  const articles = html.slice(html.indexOf('id="view-privacy"')).split('<article lang="en"');
  assert.equal(articles.length, 2);
  for (const article of articles) for (const key of ['lang', 'streetMap']) assert.ok(article.includes(`<code>${key}</code>`), key);
  const stored = ['i18n.js', 'consent.js', 'app.js', 'map.js', 'airmap.js'].flatMap((file) =>
    readFileSync(new URL(`../js/${file}`, import.meta.url), 'utf8').match(/localStorage\.setItem\([^,]+/g) ?? []);
  assert.deepEqual(stored, ["localStorage.setItem('lang'", 'localStorage.setItem(KEY']); // a new one needs the privacy page first
});
