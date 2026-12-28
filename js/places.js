// The locality next to each detection. Pure functions first, covered by tests.
import { loadLocalities, loadPlaces } from './data.js';
import { distanceKm } from './filters.js';

/** The nearest entry of the local list: [name, county, lat, lon]. */
export function nearest(lat, lon, places) {
  let best = null;
  for (const [name, county, a, b] of places) {
    const km = distanceKm(lat, lon, a, b);
    if (!best || km < best.km) best = { name, county, commune: null, lat: a, lon: b, km };
  }
  return best;
}

/** The locality stored for a detection, or else the nearest one in the local list. */
export function findLocality(feature, stored, places) {
  const [lon, lat] = feature.geometry.coordinates;
  const found = stored[feature.properties.id];
  if (found) return { ...found, county: found.county ?? feature.properties.county, km: distanceKm(lat, lon, found.lat, found.lon) };
  return nearest(lat, lon, places);
}

/** "Chișcădaga (Șoimuș)": the commune tells apart villages with the same name. */
export const placeName = ({ name, commune }) => (commune ? `${name} (${commune})` : name);

const known = new Map(); // detection id -> locality
export const localityOf = (feature) => known.get(feature.properties.id) ?? null;

/** Find the localities of the detections about to be shown. Without the files, only the county is shown. */
export async function prepareLocalities(features, stamp) {
  const missing = features.filter((f) => !known.has(f.properties.id));
  if (!missing.length) return;
  const months = [...new Set(missing.map((f) => f.properties.acquired_at.slice(0, 7)))];
  const stored = Object.assign({}, ...await Promise.all(months.map((m) => loadLocalities(m, stamp).catch(() => ({})))));
  const places = missing.every((f) => stored[f.properties.id]) ? [] : await loadPlaces().catch(() => []);
  missing.forEach((f) => {
    const found = findLocality(f, stored, places);
    if (found) known.set(f.properties.id, found);
  });
}
