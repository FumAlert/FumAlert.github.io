/* global L */
// The layer of areas possibly affected by smoke: an estimate from modelled wind, never an observation.
import { POLLUTANTS } from './air.js';
import { loadConditions, loadHistory, loadPlaces, loadSmokeAir, loadStations } from './data.js';
import { distance, el, localTime, number } from './format.js';
import { t } from './i18n.js';
import { bindBuilt, knownSite, setSmokeLayer, showBounds } from './map.js';
import { localityOf, placeName } from './places.js';
import { SPAN, beforeAfter, placesInside, smokeAreas, stationPair } from './smoke.js';
import { blowsTo, compass, sector } from './wind.js';

const LISTED = 10;
const KEYS = ['pm25', 'pm10'];
let layer, input, note, shown = [], drawing = 0;
const drawn = new Map(); // detection id -> polygon

/** Rows of "before" and "after" for places inside and outside the area. */
function table(rows, unit) {
  const cells = (values) => values.map((v) => el('td', { textContent: number(v, 1) }));
  return el('table', { className: 'compare' },
    el('thead', {}, el('tr', {}, el('th', { textContent: unit }), el('th', { textContent: t('beforeHours', { n: SPAN }) }), el('th', { textContent: t('afterHours', { n: SPAN }) }))),
    el('tbody', {}, ...rows.map(({ label, values }) => el('tr', {}, el('th', { scope: 'row', textContent: label }), ...cells(values)))));
}

async function communities({ origin, wind }) {
  const found = placesInside(origin, wind, await loadPlaces());
  if (!found.length) return [el('p', { textContent: t('noCommunities') })];
  const item = ({ name, km }) => el('li', { textContent: t('community', { name, km: distance(km), span: t('minutes', { n: Math.max(1, Math.round(km / wind.speed * 60)) }) }) });
  return [el('ul', {}, ...found.slice(0, LISTED).map(item)),
    ...(found.length > LISTED ? [el('p', { textContent: t('moreCommunities', { n: found.length - LISTED }) })] : []),
    el('p', { className: 'fine', textContent: t('communitiesHelp') })];
}

async function measuredAir({ feature, origin, wind }) {
  const { stations, latest, units, newest_observation: newest } = await loadStations();
  const moment = Date.parse(feature.properties.acquired_at);
  if (!newest) return [el('p', { textContent: t('noMeasurements') })];
  if (Date.parse(newest) < moment) return [el('p', { textContent: t('stationsStop', { time: localTime(newest) }) })];
  const { inside, outside } = stationPair(origin, wind, stations.filter((s) => KEYS.some((key) => latest[s.code]?.[key])));
  if (!inside) return [el('p', { textContent: t('noStationInside') })];
  const read = async (found) => found && { ...found, history: await loadHistory(found.station.code, newest) };
  const [a, b] = await Promise.all([read(inside), read(outside)]);
  const rows = KEYS.flatMap((key) => [[a, 'insideStation'], [b, 'outsideStation']].flatMap(([s, label]) => {
    const values = s && beforeAfter(s.history, key, moment);
    return values ? [{ label: `${POLLUTANTS[key]}, ${t(label, { label: s.station.label, km: distance(s.km) })}`, values }] : [];
  }));
  return rows.length ? [table(rows, units.pm25)] : [el('p', { textContent: t('noStationHours') })];
}

async function modelledAir({ feature }) {
  const { id, acquired_at } = feature.properties;
  const air = (await loadSmokeAir(acquired_at.slice(0, 7)))[id];
  if (!air) return [el('p', { textContent: t(air === null ? 'sameCell' : 'noSmokeAir') })];
  const rows = KEYS.flatMap((key) => ['inside', 'outside'].filter((side) => air[side][key].every((v) => v !== null))
    .map((side) => ({ label: `${POLLUTANTS[key]}, ${t(side === 'inside' ? 'insideArea' : 'outsideArea')}`, values: air[side][key] })));
  return [...(rows.length ? [table(rows, 'µg/m³')] : [el('p', { textContent: t('noSmokeAir') })]), el('p', { className: 'fine', textContent: t('smokeAirLimits') })];
}

/** A part of the popup that fills in once its data has arrived. */
function part(title, tag, load, resized) {
  const body = el('div', {}, el('p', { textContent: t('loading') }));
  const node = el('section', { className: 'background' }, el('h4', { textContent: title }),
    ...(tag ? [el('p', {}, el('span', { className: `tag${tag === 'measured' ? '' : ' modelled'}`, textContent: t(tag) }))] : []), body);
  const start = async () => {
    try { body.replaceChildren(...await load()); } catch (error) {
      console.error(error);
      body.replaceChildren(el('p', { textContent: t('airError') }));
    }
    resized();
  };
  return { node, start };
}

function popup(area, resized) {
  const { feature, wind } = area;
  const place = localityOf(feature);
  const parts = [
    part(t('communities'), null, () => communities(area), resized),
    part(t('airMeasured'), 'measured', () => measuredAir(area), resized),
    part(t('airModelled'), 'modelled', () => modelledAir(area), resized),
  ];
  const node = el('div', { className: 'popup' },
    el('h3', { textContent: t('smokeArea') }),
    el('p', { className: 'where', textContent: `${place ? t('nearPlace', { place: placeName(place), county: feature.properties.county }) : feature.properties.county}. ${localTime(feature.properties.acquired_at)}` }),
    el('p', {}, el('span', { className: 'tag modelled', textContent: t('estimated') }), t('smokeAreaMeaning', { speed: wind.speed, from: t(compass(wind.from)), to: t(compass(blowsTo(wind.from))) })),
    ...parts.map((p) => p.node),
    el('p', { className: 'fine', textContent: t('smokeAreaLimits') }));
  return { node, start: () => parts.forEach((p) => p.start()) };
}

/** Draw the areas of the detections that the map shows. */
export async function drawSmoke(features = shown) {
  shown = features;
  const id = ++drawing;
  note.hidden = !input.checked;
  if (!input.checked) { layer.clearLayers(); drawn.clear(); layer.remove(); return; }
  const months = [...new Set(features.map((f) => f.properties.acquired_at.slice(0, 7)))];
  let conditions, isKnownSite;
  try {
    [isKnownSite, ...conditions] = await Promise.all([knownSite(), ...months.map((m) => loadConditions(m))]);
  } catch (error) {
    console.error(error);
    if (id === drawing) { layer.clearLayers(); drawn.clear(); note.textContent = t('airError'); }
    return;
  }
  if (id !== drawing) return;
  const { areas, calm, sites, unknown } = smokeAreas(features, Object.assign({}, ...conditions), isKnownSite);
  const open = areas.find((a) => drawn.get(a.ids[0])?.isPopupOpen()); // a redraw would close it
  if (!open) {
    layer.clearLayers();
    drawn.clear();
    areas.forEach((area) => {
      const recent = Date.now() - Date.parse(area.feature.properties.acquired_at) < 24 * 3600e3;
      const polygon = bindBuilt(L.polygon(sector(...area.origin, area.wind), { color: '#ffd166', weight: 1.5, dashArray: '6 5', opacity: recent ? 1 : .6, fillColor: '#ffd166', fillOpacity: recent ? .22 : .1 }), (resized) => popup(area, resized));
      area.ids.forEach((key) => drawn.set(key, polygon));
      layer.addLayer(polygon);
    });
  }
  layer.addTo(input.map);
  layer.eachLayer((polygon) => polygon.bringToBack()); // detections stay clickable
  const reasons = [[calm, 'smokeCalmCount'], [sites, 'smokeSiteCount'], [unknown, 'smokeUnknownCount']].filter(([list]) => list.length);
  note.textContent = [t('smokeCount', { n: areas.length }), t('smokeNote'), ...reasons.map(([list, key]) => t(key, { n: list.length }))].join(' ');
}

export function initSmoke(map, checkbox, status) {
  layer = L.layerGroup();
  input = checkbox;
  input.map = map;
  note = status;
  input.addEventListener('change', () => drawSmoke());
  setSmokeLayer({
    has: (id) => drawn.has(id),
    open: (id) => {
      const bounds = drawn.get(id)?.getBounds();
      if (!bounds) return;
      showBounds(bounds);
      drawn.get(id).openPopup(bounds.getCenter());
    },
  });
}
