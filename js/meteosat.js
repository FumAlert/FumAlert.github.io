/* global L */
// Meteosat detections: seen every 10 minutes, but coarser than NASA's, so they have their own layer and count.
import { loadMeteosat, loadMeteosatMonth, loadPlaces } from './data.js';
import { inArea, monthsIn } from './filters.js';
import { ago, distance, el, localTime, megawatts, number } from './format.js';
import { t } from './i18n.js';
import { bindBuilt, knownSite } from './map.js';
import { nearest } from './places.js';

// A pixel covers about 1 x 2 km in Romania (our estimate from the satellite's position), and the
// published position can be half a pixel off, or more in the mountains.
const RADIUS_KM = 1.5;
const SHAPE = L.divIcon({ className: 'meteosat', html: '<i></i>', iconSize: [24, 24] });

/** The parts of the page that also work for NASA's detections expect this shape. */
const asFeature = (spot) => ({ geometry: { coordinates: [spot.lon, spot.lat] }, properties: { id: spot.id, county: spot.county, acquired_at: spot.last_at } });

/** Spots seen at any moment of the period, newest first. */
export const spotsIn = (spots, { start, end }) => spots
  .filter((s) => Date.parse(s.last_at) >= start && Date.parse(s.first_at) <= end)
  .sort((a, b) => b.last_at.localeCompare(a.last_at));

let layer, footprint, fieldset, input, note, map, shown = [], drawing = 0, last = null;

function popup(spot) {
  const place = el('p', { className: 'place' });
  const site = el('section', { className: 'background' });
  const row = ([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })];
  const node = el('div', { className: 'popup' },
    el('h3', { textContent: t('meteosatSpot') }), place,
    el('p', { className: 'where', textContent: spot.near_border ? t('nearBorder', { county: spot.county }) : spot.county === 'București' ? spot.county : t('inCounty', { county: spot.county }) }),
    site,
    el('dl', {}, ...[
      [t('firstSeen'), localTime(spot.first_at)],
      [t('lastSeen'), localTime(spot.last_at)],
      [t('observations'), number(spot.observations)],
      [t('powerMax'), megawatts(spot.frp_max_mw)],
      [t('powerLast'), megawatts(spot.frp_last_mw)],
      [t('confidenceMax'), `${Math.round(spot.confidence_max * 100)}%`],
      [t('coordinates'), `${spot.lat.toFixed(3)}, ${spot.lon.toFixed(3)}`],
    ].flatMap(row)),
    el('p', { className: 'fine', textContent: t('meteosatInside') }),
    el('p', { className: 'fine', textContent: t('meteosatLimits') }),
    el('p', {}, t('meteosatSource'), el('a', { href: 'https://lsa-saf.eumetsat.int/en/data/products/fire-products/mtfrp/', target: '_blank', rel: 'noopener', textContent: 'EUMETSAT LSA SAF' })));
  const start = async () => {
    footprint?.remove();
    footprint = L.circle([spot.lat, spot.lon], { radius: RADIUS_KM * 1000, color: '#fff', weight: 1.5, dashArray: '5 5', fill: false, interactive: false }).addTo(map);
    const [places, isSite] = await Promise.allSettled([loadPlaces(), knownSite()]);
    if (places.value) {
      const found = nearest(spot.lat, spot.lon, places.value);
      place.textContent = t('fromPlace', { km: distance(found.km), place: found.name });
    }
    if (isSite.value?.(asFeature(spot))) site.append(el('p', { textContent: t('meteosatSite') }));
  };
  return { node, start };
}

/** Load and draw the spots of a period and area. Without an account for the source, the layer stays hidden. */
export async function drawMeteosat(range, area) {
  last = { range, area };
  const id = ++drawing;
  let index, spots;
  try {
    index = await loadMeteosat();
    if (!index.last_success && !index.months.length) { shown = []; return; }
    const wanted = range ? monthsIn({ start: range.start - 864e5, end: range.end }) : []; // a spot is filed under its first day
    spots = (await Promise.all(index.months.filter((m) => wanted.includes(m)).map((m) => loadMeteosatMonth(m, index.newest_slot)))).flat();
  } catch (error) {
    console.error(error);
    if (id === drawing) { shown = []; layer.clearLayers(); note.textContent = t('meteosatError'); }
    return;
  }
  if (id !== drawing) return;
  fieldset.hidden = false;
  layer.addTo(map); // only now, because it also adds the credit
  shown = range ? spotsIn(spots, range) : [];
  const here = shown.filter((s) => inArea(asFeature(s), area));
  let open = null;
  layer.eachLayer((marker) => { if (marker.isPopupOpen()) open = marker.spotId; });
  layer.clearLayers();
  if (input.checked) {
    here.forEach((spot) => {
      const marker = bindBuilt(L.marker([spot.lat, spot.lon], { icon: SHAPE, title: t('meteosatSpot'), alt: t('meteosatSpot') }), (resized) => {
        const made = popup(spot);
        return { node: made.node, start: () => made.start().then(resized) };
      });
      marker.on('popupclose', () => footprint?.remove());
      marker.spotId = spot.id;
      layer.addLayer(marker);
      if (spot.id === open) marker.openPopup();
    });
  }
  const old = index.newest_slot && Date.now() - Date.parse(index.newest_slot) > 3 * 3600e3;
  note.textContent = [t('meteosatCount', { n: here.length }),
    ...(index.newest_slot ? [t(old ? 'meteosatOld' : 'meteosatNewest', { time: localTime(index.newest_slot), ago: ago(index.newest_slot) })] : []),
    t('meteosatNote')].join(' ');
}

/** The number of spots at a watched place and a sentence about them, or null while the source is not connected. */
export function meteosatNear(area) {
  if (fieldset.hidden) return null;
  const inside = shown.filter((s) => inArea(asFeature(s), area));
  return { n: inside.length, text: inside.length ? t('meteosatWatch', { n: inside.length, time: localTime(inside[0].last_at) }) : t('meteosatWatchNone') };
}

export function initMeteosat(leaflet, box) {
  map = leaflet;
  fieldset = box;
  input = box.querySelector('input');
  note = box.querySelector('p');
  layer = L.layerGroup([], { attribution: 'Meteosat: <a href="https://lsa-saf.eumetsat.int/">EUMETSAT LSA SAF</a>' });
  input.addEventListener('change', () => { if (last) drawMeteosat(last.range, last.area); });
}
