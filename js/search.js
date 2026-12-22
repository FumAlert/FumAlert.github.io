import { loadPlaces } from './data.js';
import { searchPlaces } from './filters.js';
import { el } from './format.js';
import { t } from './i18n.js';
import { showPlace } from './map.js';

// Suggestions come from a local list. Nominatim forbids autocomplete, so it is
// asked only when the user presses Enter and the local list has no exact match.
let places;
let lastRequest = 0;

async function nominatim(query) {
  const wait = lastRequest + 1100 - Date.now(); // policy: at most 1 request per second
  lastRequest = Date.now() + Math.max(0, wait);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const params = new URLSearchParams({ q: query, format: 'jsonv2', countrycodes: 'ro', limit: 5, 'accept-language': 'ro' });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function initSearch(form) {
  const input = form.querySelector('input');
  const list = form.querySelector('ul');
  const close = () => { list.hidden = true; list.replaceChildren(); };
  const message = (text) => { list.replaceChildren(el('li', {}, el('p', { textContent: text }))); list.hidden = false; };
  const choose = (lat, lon, label) => { input.value = label; close(); showPlace(lat, lon, label); };
  const offer = (items) => {
    list.replaceChildren(...items.map(({ name, detail, lat, lon }) => el('li', {},
      el('button', { type: 'button', onclick: () => choose(lat, lon, name) }, name, el('span', { textContent: detail ? `, ${detail}` : '' })))));
    list.hidden = !items.length;
  };
  const local = async (query) => {
    places ??= loadPlaces().catch(() => { places = null; return []; });
    return searchPlaces(await places, query).map(([name, detail, lat, lon]) => ({ name, detail, lat, lon }));
  };

  input.addEventListener('input', async () => {
    const query = input.value;
    const found = await local(query);
    if (query !== input.value) return;
    offer(found);
    if (!found.length && query.trim().length > 2) message(t('askOutside')); // tell people before anything is sent
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (query.length < 2) return;
    const found = await local(query);
    if (found.length) {
      if (found.length === 1) choose(found[0].lat, found[0].lon, found[0].name);
      else { offer(found); list.querySelector('button').focus(); }
      return;
    }
    message(t('searching'));
    try {
      const results = await nominatim(query);
      if (!results.length) message(t('nothing', { query }));
      else offer(results.map((r) => ({ name: r.name || r.display_name.split(',')[0], detail: r.display_name.split(', ').slice(1, 4).join(', '), lat: Number(r.lat), lon: Number(r.lon) })));
    } catch {
      message(t('searchDown'));
    }
  });
  form.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { close(); input.focus(); }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const items = [input, ...list.querySelectorAll('button')];
    const next = items[items.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) { event.preventDefault(); next.focus(); }
  });
  document.addEventListener('click', (event) => { if (!form.contains(event.target)) close(); });
}
