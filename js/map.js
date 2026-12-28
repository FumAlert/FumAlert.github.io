/* global L */
import { contextFor } from './context.js';
import { CONFIDENCE, ROMANIA_BOUNDS } from './config.js';
import { loadConditions } from './data.js';
import { radiusFor } from './filters.js';
import { distance, el, localTime, megawatts, number, utcTime } from './format.js';
import { pick, t } from './i18n.js';
import { localityOf, placeName } from './places.js';
import { blowsTo, compass, isSteady, sector } from './wind.js';

const OSM = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_CREDIT = `&copy; ${t('osmCredit')}`;
const yesterday = () => new Date(Date.now() - 864e5).toISOString().slice(0, 10);

let context = null; // news and known sites, once loaded
let map, streets, plain, fires, footprint, smoke, smokeId, closed = 0, areaCircle, searchMarker;
const markers = new Map();
const mobile = () => window.matchMedia('(max-width: 760px)').matches;
// Keep fitted content clear of the side panel.
const padding = () => (mobile() ? { paddingTopLeft: [10, 60], paddingBottomRight: [10, 70] }
  : { paddingTopLeft: [385, 64], paddingBottomRight: [30, 30] });

/** Popups stay clear of the search box, the panel and the credits. */
export const popupOptions = () => ({
  maxWidth: Math.min(330, map.getSize().x - 56), minWidth: 260, maxHeight: Math.max(240, map.getSize().y - (mobile() ? 260 : 190)),
  autoPanPaddingTopLeft: mobile() ? [10, 60] : [385, 64], autoPanPaddingBottomRight: mobile() ? [10, 110] : [60, 30],
});

/** Fit an open popup to new content. update() would build that content again, so only size and position change. */
function resize(popup) { popup._updateLayout(); popup._updatePosition(); popup._adjustPan(); }

/** A popup built on opening. `build(resized)` returns {node, start}; call `resized` when its content changes. */
export function bindBuilt(layer, build) {
  let start;
  const resized = () => { if (layer.isPopupOpen()) resize(layer.getPopup()); };
  layer.bindPopup(() => { const made = build(resized); start = made.start; return made.node; }, popupOptions());
  layer.on('popupopen', ({ popup }) => {
    popup.getElement().querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', t('close'));
    start();
  });
  return layer;
}

/** `showStreets` is the visitor's choice, and `chosen(value)` reports a new one made in the layer list. */
export function createMap(node, showStreets, chosen) {
  map = L.map(node, { zoomControl: false, preferCanvas: true, zoomSnap: 0.5, minZoom: 5, maxZoom: 18 });
  map.fitBounds(ROMANIA_BOUNDS, padding());
  L.control.zoom({ position: 'topright', zoomInTitle: t('zoomIn'), zoomOutTitle: t('zoomOut') }).addTo(map);
  L.control.scale({ position: 'bottomright', imperial: false }).addTo(map);
  map.attributionControl.setPrefix(`<a href="#privacy">${t('privacy')}</a> | <a href="https://leafletjs.com">Leaflet</a>`);
  map.attributionControl.addAttribution(t('firesCredit') + ': <a href="https://firms.modaps.eosdis.nasa.gov/">NASA FIRMS</a>');

  streets = L.tileLayer(OSM, { attribution: OSM_CREDIT, className: 'dark-tiles', maxZoom: 19 });
  plain = L.layerGroup(); // borders and detections only, nothing from outside
  const light = L.tileLayer(OSM, { attribution: OSM_CREDIT, maxZoom: 19 });
  (showStreets ? streets : plain).addTo(map);
  const day = yesterday();
  const layers = L.control.layers({
    [t('darkMap')]: streets,
    [t('standardMap')]: light,
    [t('imagery', { day })]: L.tileLayer(
      `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${day}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`,
      { maxNativeZoom: 9, maxZoom: 18, attribution: t('imageryCredit') + ': <a href="https://www.earthdata.nasa.gov/gibs">NASA GIBS</a>' }),
    [t('plainMap')]: plain,
  }, {}, { position: 'topright' }).addTo(map);

  fires = L.layerGroup().addTo(map);
  layers.addOverlay(fires, t('overlay'));
  node.querySelector('.leaflet-control-layers-toggle').title = t('layers');
  map.on('baselayerchange', ({ layer }) => { if ([streets, light, plain].includes(layer)) chosen(layer !== plain); });
  map.on('popupclose', () => { footprint?.remove(); closed = Date.now(); node.classList.remove('has-popup'); });
  // The popup covers part of the smoke area, so the area stays until the next click or popup.
  map.on('popupopen', () => smoke?.remove());
  map.on('click', () => { if (Date.now() - closed > 300) smoke?.remove(); });
  map.on('popupopen', () => node.classList.add('has-popup')); // on phones the controls would cover its close button
  return map;
}

/** Show the street map, or remove every background that comes from outside. */
export function setStreets(show) {
  map.eachLayer((layer) => { if (layer instanceof L.TileLayer) layer.remove(); });
  if (show) plain.remove();
  (show ? streets : plain).addTo(map);
}

export function addCounties(geojson) {
  const style = { interactive: false, fill: false, color: '#7f98a3' };
  L.geoJSON(geojson, { style: (f) => ({ ...style, ...(f.properties.name === 'Ilfov' ? { weight: 1.6, opacity: .9 } : { weight: .8, opacity: .55 }) }), attribution: t('boundariesCredit') })
    .addTo(map).bringToBack();
}

function markerStyle({ confidence, frp_mw }) {
  const { color } = CONFIDENCE[confidence];
  const radius = radiusFor(frp_mw);
  if (confidence === 'high') return { radius, color: '#fff', weight: 1.5, fillColor: color, fillOpacity: .95 };
  if (confidence === 'nominal') return { radius, color: '#1a0f00', weight: 1, fillColor: color, fillOpacity: .85 };
  return { radius, color, weight: 2, fillColor: color, fillOpacity: .08, dashArray: confidence === 'unknown' ? '3 3' : null };
}

const span = (minutes) => (minutes < 90 ? t('minutes', { n: minutes }) : t('hours', { n: Math.round(minutes / 60) }));
const outside = (href, textContent) => el('a', { href, textContent, target: '_blank', rel: 'noopener' });

/** The part of the popup that goes beyond the satellite data. */
function background(feature) {
  const box = el('section', { className: 'background' });
  if (!context) return box;
  const { reports, site, searched } = contextFor(feature, context);
  reports.forEach(({ report, km, minutesBefore: m, strength }) => {
    box.append(
      el('h4', { textContent: t('news', { what: pick(report.what) }) }),
      el('p', { textContent: pick(report.summary) }),
      el('p', { textContent: report.cause ? t('cause', { who: report.cause_source, cause: pick(report.cause) }) : t('noCause') }),
      ...report.links.map((l) => el('p', { className: 'fine' }, outside(l.url, l.title), ` ${l.publisher}, ${localTime(l.published_at)}`)),
      el('p', { className: 'fine', textContent: [t(strength, { km: distance(km), place: report.place }), t(m >= 0 ? 'before' : 'after', { span: span(Math.abs(m)) }), t('notMentioned')].join(' ') }));
  });
  if (site) {
    box.append(
      el('h4', { textContent: t('site', { name: pick(site.name) }) }),
      el('p', {}, t('siteText', { km: distance(site.km) }), outside(site.url, t('siteLink'))),
      el('p', { className: 'fine', textContent: t('interpretation') }));
  }
  if (!reports.length && !site) {
    box.append(el('h4', { textContent: t('unknown') }),
      el('p', { textContent: searched ? t('searched', { time: localTime(searched) }) : t('notSearched') }));
  }
  return box;
}

/** Modelled wind at the time of a detection, and where smoke would have gone. */
async function windAt(feature, box) {
  const { id, acquired_at } = feature.properties;
  let found;
  try { found = (await loadConditions(acquired_at.slice(0, 7)))[id]; } catch (error) { console.error(error); }
  box.append(el('h4', { textContent: t('windThen') }));
  if (!found) {
    box.append(el('p', { textContent: t('windMissing') }));
    return null;
  }
  const { speed, from, gust, temperature, humidity, hour } = found;
  const text = [t(isSteady(speed) ? 'windValues' : 'windCalm', { speed, from: t(compass(from)) }),
    ...(gust === null ? [] : [t('gustValue', { gust })]), ...(temperature === null ? [] : [`${number(temperature)} °C`]),
    ...(humidity === null ? [] : [t('humidityValue', { humidity })])].join(', ');
  box.append(
    el('p', {}, el('span', { className: 'tag modelled', textContent: t('modelled') }), `${text}. ${localTime(hour)}.`),
    el('p', {}, el('span', { className: 'tag modelled', textContent: t('estimated') }), isSteady(speed) ? t('smokeTowards', { to: t(compass(blowsTo(from))) }) : t('smokeCalm')),
    ...(smokeLayer.has(id) ? [el('p', {}, el('button', { type: 'button', className: 'link', textContent: t('smokeMore'), onclick: () => smokeLayer.open(id) }))] : []),
    el('p', { className: 'fine' }, `${t('smokeLimits')} ${t('windSource')}`, outside('https://open-meteo.com/', 'Open-Meteo')));
  return found;
}

/** Short label for the list, or an empty string. */
export function contextLabel(feature) {
  if (!context) return '';
  const { reports, site } = contextFor(feature, context);
  return reports.length ? t('news', { what: pick(reports[0].report.what) }) : site ? pick(site.name) : '';
}
let contextReady;
const contextLoaded = new Promise((resolve, reject) => { contextReady = { resolve, reject }; });
contextLoaded.catch(() => {}); // reported by whoever loads it
export const setContext = (value) => { context = value; contextReady.resolve(); };
export const contextFailed = (error) => contextReady.reject(error);
/** Resolves to a test for detections at a known hot site. Without the list of sites it fails: guessing would call a plant a fire. */
export const knownSite = () => contextLoaded.then(() => (feature) => Boolean(contextFor(feature, context).site));

let smokeLayer = { has: () => false, open: () => {} }; // set by smokemap.js
export const setSmokeLayer = (value) => { smokeLayer = value; };

function popup(feature) {
  const p = feature.properties;
  const [lon, lat] = feature.geometry.coordinates;
  const place = localityOf(feature);
  const rows = [
    [t('detected'), localTime(p.acquired_at)],
    ['', utcTime(p.acquired_at)],
    [t('coordinates'), `${lat.toFixed(5)}, ${lon.toFixed(5)}`],
    [t('satellite'), `${p.satellite} (${p.sensor})`],
    [t('power'), megawatts(p.frp_mw)],
    [t('confidence'), pick(CONFIDENCE[p.confidence].label) + (p.confidence_pct === null ? '' : ` (${p.confidence_pct}%)`)],
    [t('pass'), t(p.daynight ?? 'notGiven')],
    [t('pixel'), p.scan_km && p.track_km ? `${number(p.scan_km)} × ${number(p.track_km)} km` : t('notGiven')],
    [t('retrieved'), localTime(p.retrieved_at)],
  ];
  const list = el('dl');
  rows.forEach(([k, v]) => list.append(el('dt', { textContent: k }), el('dd', { textContent: v })));
  const link = el('a', {
    href: `https://firms.modaps.eosdis.nasa.gov/map/#d:${p.acquired_at.slice(0, 10)};@${lon},${lat},13.0z`,
    target: '_blank', rel: 'noopener', textContent: t('check'),
  });
  return el('div', { className: 'popup' },
    el('h3', { textContent: t('anomaly') }),
    ...(place ? [el('p', { className: 'place', textContent: t('fromPlace', { km: distance(place.km), place: placeName(place) }) })] : []),
    el('p', { className: 'where', textContent: p.near_border ? t('nearBorder', { county: p.county }) : p.county === 'București' ? p.county : t('inCounty', { county: p.county }) }),
    background(feature),
    el('section', { className: 'background wind-then' }),
    list,
    el('p', { className: 'fine', textContent: t('inside') }),
    el('p', {}, t('source'), link));
}

export function drawFires(features) {
  const open = [...markers].find(([, m]) => m.isPopupOpen())?.[0];
  fires.clearLayers();
  markers.clear();
  if (!features.some((f) => f.properties.id === smokeId)) smoke?.remove();
  // Strongest first, so that small markers stay clickable on top.
  [...features].sort((a, b) => (b.properties.frp_mw ?? 0) - (a.properties.frp_mw ?? 0)).forEach((feature) => {
    const p = feature.properties;
    const [lon, lat] = feature.geometry.coordinates;
    const marker = L.circleMarker([lat, lon], markerStyle(p))
      .bindPopup(() => popup(feature), popupOptions());
    marker.on('popupopen', async ({ popup: opened }) => {
      opened.getElement().querySelector('.leaflet-popup-close-button')?.setAttribute('aria-label', t('close'));
      footprint?.remove();
      const size = Math.max(p.scan_km ?? 0, p.track_km ?? 0) || (p.sensor === 'MODIS' ? 1 : .375);
      footprint = L.circle([lat, lon], { radius: size * 500, color: '#fff', weight: 1.5, dashArray: '5 5', fill: false, interactive: false }).addTo(map);
      const box = opened.getElement().querySelector('.wind-then');
      const wind = await windAt(feature, box);
      if (!box.isConnected) return; // closed or replaced in the meantime
      const site = context && contextFor(feature, context).site; // probably a plant, so no smoke area
      const outline = wind && !site && !smokeLayer.has(p.id) && sector(lat, lon, wind);
      smoke?.remove();
      if (outline) {
        smokeId = p.id;
        smoke = L.polygon(outline, { color: '#ffd166', weight: 1.5, dashArray: '6 5', fillColor: '#ffd166', fillOpacity: .13, interactive: false })
          .bindTooltip(t('smokeLabel'), { permanent: true, direction: 'center' }).addTo(map);
      }
      resize(opened);
    });
    markers.set(p.id, marker);
    fires.addLayer(marker);
  });
  if (open) markers.get(open)?.openPopup();
}

export function showFire(feature) {
  const [lon, lat] = feature.geometry.coordinates;
  if (!map.hasLayer(fires)) map.addLayer(fires);
  map.setView([lat, lon], Math.max(map.getZoom(), 13), { animate: false });
  markers.get(feature.properties.id)?.openPopup();
}

export function showArea(area, counties) {
  areaCircle?.remove();
  areaCircle = null;
  if (area.center) {
    areaCircle = L.circle(area.center, { radius: area.radiusKm * 1000, color: '#8fd0e6', weight: 1.5, fillOpacity: .04, interactive: false }).addTo(map);
    map.fitBounds(areaCircle.getBounds(), { ...padding(), animate: false });
  } else if (area.counties && counties) {
    const selected = counties.features.filter((f) => area.counties.includes(f.properties.name));
    map.fitBounds(L.geoJSON({ type: 'FeatureCollection', features: selected }).getBounds(), { ...padding(), animate: false });
  } else {
    map.fitBounds(ROMANIA_BOUNDS, { ...padding(), animate: false });
  }
}

export function showPlace(lat, lon, label, zoom = 13) {
  searchMarker?.remove();
  searchMarker = L.circleMarker([lat, lon], { radius: 7, color: '#8fd0e6', weight: 3, fill: false, interactive: false })
    .bindTooltip(el('span', { textContent: label }), { permanent: true, direction: 'top', offset: [0, -8] }).addTo(map);
  map.setView([lat, lon], zoom);
}

export const showBounds = (bounds) => map.fitBounds(bounds, { ...padding(), animate: false });
export const refreshSize = () => map.invalidateSize();
