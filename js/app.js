import { AREAS, CONFIDENCE, OPERATOR, REFRESH_MINUTES, SENSORS, SOURCES, STALE_HOURS, TIME_ZONE } from './config.js';
import { initConsent, saveChoice, streetMapChoice } from './consent.js';
import { loadContext, loadCounties, loadIndex, loadMonths } from './data.js';
import { inArea, inPeriod, isCovered, monthsIn, radiusFor, timeWindow } from './filters.js';
import { ago, dayIn, el, localTime, megawatts, number } from './format.js';
import { airSources, initAir } from './airmap.js';
import { applyLanguage, pick, t } from './i18n.js';
import { addCounties, contextFailed, contextLabel, createMap, drawFires, refreshSize, setContext, setStreets, showArea, showFire } from './map.js';
import { drawMeteosat, initMeteosat, meteosatNear } from './meteosat.js';
import { localityOf, placeName, prepareLocalities } from './places.js';
import { initSearch } from './search.js';
import { drawSmoke, initSmoke } from './smokemap.js';
import { drawWatch } from './watch.js';

const $ = (id) => document.getElementById(id);
const LATEST = 30;
const VIEWS = ['map', 'sources', 'about', 'privacy'];
let index = null, counties = null, renderId = 0;

const checked = (id) => new Set([...$(id).querySelectorAll('input:checked')].map((i) => i.value));
const period = () => document.querySelector('input[name=period]:checked').value;
const area = () => AREAS.find((a) => a.id === $('area').value);

function buildControls() {
  $('area').append(...AREAS.map((a) => el('option', { value: a.id, textContent: pick(a.label) })));
  const check = (value, label, swatch) => el('label', {},
    el('input', { type: 'checkbox', value, checked: true }),
    ...(swatch ? [el('span', { className: `swatch ${value}` })] : []),
    el('span', { textContent: label }), el('span', { className: 'n' }));
  $('confidence').append(...Object.entries(CONFIDENCE).map(([k, v]) => check(k, pick(v.label), true)));
  $('sensors').append(...Object.entries(SENSORS).map(([k, v]) => check(k, pick(v))));
  $('sizes').append(...[2, 10, 40].map((frp) => {
    const dot = el('i'); dot.style.width = dot.style.height = `${radiusFor(frp) * 2}px`;
    return el('div', {}, dot, String(frp));
  }));
  const today = Date.now();
  $('to').value = $('to').max = $('from').max = dayIn(today);
  $('from').value = dayIn(today - 6 * 864e5);
}

function count(groupId, property, features) {
  $(groupId).querySelectorAll('label').forEach((label) => {
    const { value } = label.querySelector('input');
    const n = features.filter((f) => f.properties[property] === value).length;
    label.querySelector('.n').textContent = number(n);
    if (value === 'unknown') label.hidden = n === 0;
  });
}

function notice(range) {
  const messages = [];
  const newest = Object.values(index.sources).map((s) => s.last_success).filter(Boolean).sort().at(-1);
  const failing = Object.entries(index.sources).filter(([, s]) => s.ok === false).map(([id]) => pick(SOURCES[id]));
  if (!newest) messages.push(t('noData'));
  else {
    if (Date.now() - Date.parse(newest) > STALE_HOURS * 3600e3 && range.end > Date.parse(newest)) {
      messages.push(t('stale', { ago: ago(newest) }));
    }
    // The end is judged against the last collection: its age is reported above.
    const collected = { start: range.start, end: Math.min(range.end, Date.parse(newest)) };
    if (collected.end > collected.start && !isCovered(index.sources, collected, 3 * 3600e3)) {
      messages.push(t('gap'));
    }
  }
  if (failing.length) messages.push(t('failing', { list: failing.join(', ') }));
  return messages.join(' ');
}

async function render() {
  const id = ++renderId;
  if (!index) return;
  const range = timeWindow(period(), $('from').value, $('to').value, Date.now(), TIME_ZONE);
  if (!range) {
    drawFires([]);
    drawSmoke([]);
    drawMeteosat(null, area());
    $('count').textContent = t('chooseDates');
    $('summary').textContent = t('chooseDatesHelp');
    $('notice').hidden = true;
    $('latest').replaceChildren();
    $('watch').replaceChildren();
    return;
  }
  let loaded;
  try {
    loaded = await loadMonths(index, monthsIn(range));
  } catch {
    if (id === renderId) showError();
    return;
  }
  const all = loaded.filter((f) => inPeriod(f, range));
  const here = all.filter((f) => inArea(f, area()));
  await Promise.all([prepareLocalities(all, index.generated_at), drawMeteosat(range, area())]);
  if (id !== renderId) return; // a newer selection is already being drawn

  const confidence = checked('confidence'), sensors = checked('sensors');
  const shown = here.filter((f) => confidence.has(f.properties.confidence) && sensors.has(f.properties.sensor))
    .sort((a, b) => b.properties.acquired_at.localeCompare(a.properties.acquired_at));
  count('confidence', 'confidence', here);
  count('sensors', 'sensor', here);
  drawFires(shown);
  drawSmoke(shown);

  $('count').textContent = t('detections', { n: shown.length });
  const newest = Object.values(index.sources).map((s) => s.last_success).filter(Boolean).sort().at(-1);
  $('summary').textContent = `${pick(area().label)}. ${newest ? t('collected', { time: localTime(newest) }) : ''}`;
  const text = notice(range);
  $('notice').textContent = text;
  $('notice').hidden = !text;

  drawWatch($('watch'), all, {
    newest: Object.values(index.sources).map((s) => s.newest_observation).filter(Boolean).sort().at(-1),
    open: area().id,
    show: openAnywhere,
    also: meteosatNear,
  });

  $('latest').replaceChildren(...(shown.length ? shown.slice(0, LATEST).map((f) => {
    const p = f.properties;
    return el('li', {}, el('button', { type: 'button', onclick: () => open(f) },
      el('span', { className: `swatch ${p.confidence}` }), el('strong', { textContent: where(f) }), el('em', { textContent: megawatts(p.frp_mw) }),
      el('small', { textContent: `${localTime(p.acquired_at)}, ${p.satellite}` }),
      ...(contextLabel(f) ? [el('small', { className: 'context', textContent: contextLabel(f) })] : [])));
  }) : [el('li', {}, el('p', { className: 'empty', textContent: t(here.length ? 'allHidden' : 'empty') }))]));
}

function open(feature) {
  if (matchMedia('(max-width: 760px)').matches) togglePanel(false);
  showFire(feature);
}

/** Open a detection that the chosen area or filters may be hiding. */
async function openAnywhere(feature) {
  $('area').value = 'ro';
  document.querySelectorAll('#confidence input, #sensors input').forEach((input) => { input.checked = true; });
  await render();
  open(feature);
}

/** "Lângă Fieni, Dâmbovița", or only the county when no locality is known. */
function where(feature) {
  const found = localityOf(feature);
  return found ? t('nearPlace', { place: placeName(found), county: feature.properties.county }) : feature.properties.county;
}

function showError() {
  $('count').textContent = t('loadError');
  $('summary').textContent = t('loadErrorHelp');
}

function renderSources() {
  const rows = Object.entries(index.sources).map(([id, s]) => el('tr', {},
    el('td', { textContent: pick(SOURCES[id]) }), el('td', { textContent: `${number(s.resolution_m)} m` }),
    el('td', { textContent: s.newest_observation ? localTime(s.newest_observation) : t('none') }),
    el('td', { textContent: s.last_success ? localTime(s.last_success) : t('never') }),
    el('td', { textContent: s.ok ? t('working') : t('failed', { error: s.error }) })));
  document.querySelectorAll('.source-rows').forEach((body) => body.replaceChildren(...rows.map((r) => r.cloneNode(true))));
  const routes = [...new Set(Object.values(index.sources).map((s) => t(s.route.includes('API') ? 'routeApi' : 'routePublic')))].join(', ');
  const text = index.latest_detection
    ? t('stored', { count: t('detections', { n: index.total }), time: localTime(index.latest_detection), route: routes })
    : t('storedNone', { route: routes });
  document.querySelectorAll('.source-route').forEach((p) => { p.textContent = text; });
}

function renderOperator() {
  const { name, email, address } = OPERATOR;
  document.querySelectorAll('.operator').forEach((p) => {
    p.classList.toggle('missing', !name || !email);
    if (!name || !email) p.textContent = t('operatorMissing');
    else p.replaceChildren(t('operator', { name: address ? `${name}, ${address}` : name }), el('a', { href: `mailto:${email}`, textContent: email }), '.');
  });
}

function togglePanel(open = $('panel').classList.contains('closed')) {
  $('panel').classList.toggle('closed', !open);
  $('panel-toggle').setAttribute('aria-expanded', String(open));
}

function route() {
  const name = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'map';
  VIEWS.forEach((v) => { $(`view-${v}`).hidden = v !== name; });
  document.querySelectorAll('nav a').forEach((a) => {
    if (a.hash === `#${name}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  if (name === 'map') refreshSize();
  if (name === 'sources') airSources().then((state) => Object.entries(state).forEach(([id, text]) => document.querySelectorAll(`.${id}-state`).forEach((p) => { p.textContent = text; })));
}

async function refresh() {
  try {
    const next = await loadIndex();
    if (index && next.generated_at === index.generated_at) return render(); // the window still moves
    index = next;
    renderSources();
    await render();
  } catch (error) {
    console.error(error);
    if (!index) showError();
  }
}

applyLanguage();
buildControls();
renderOperator();
const map = createMap($('map'), streetMapChoice() === true, saveChoice);
initSmoke(map, $('smoke'), $('smoke-note'));
initMeteosat(map, $('meteosat'));
const refreshAir = initAir(map, $('air'), $('air-note'));
initConsent(setStreets);
initSearch($('search'));
$('panel').addEventListener('change', (event) => {
  if ($('air').contains(event.target) || ['smoke', 'meteosat-on'].includes(event.target.id)) return; // handled by their own files
  if (event.target.name === 'period') $('custom').hidden = period() !== 'custom';
  if (event.target.id === 'area') showArea(area(), counties);
  render();
});
$('panel-toggle').addEventListener('click', () => togglePanel());
if (matchMedia('(max-width: 760px)').matches) togglePanel(false);
window.addEventListener('hashchange', route);
route();
loadCounties().then((data) => { counties = data; addCounties(data); }).catch(console.error);
loadContext().then((data) => { setContext(data); return render(); }).catch((error) => { console.error(error); contextFailed(error); });
refresh();
setInterval(() => { refresh(); refreshAir(); }, REFRESH_MINUTES * 60e3);
