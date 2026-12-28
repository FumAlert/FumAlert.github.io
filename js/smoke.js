// Rules for the areas possibly affected by smoke. Pure functions, covered by tests.
import { distanceKm } from './filters.js';
import { HALF_ANGLE, blowsTo, isSteady } from './wind.js';

const HOUR = 3600e3;
export const SPAN = 3; // hours compared before and after a detection
export const AT_SOURCE_KM = 0.5; // closer than this, the pixel is too coarse to tell a direction
export const COMPARE_KM = 50; // how far a comparison station may be

/** Direction from one point to another, in degrees clockwise from north. */
export function bearing(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180, d = (lon2 - lon1) * r;
  const angle = Math.atan2(Math.sin(d) * Math.cos(lat2 * r), Math.cos(lat1 * r) * Math.sin(lat2 * r) - Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos(d));
  return (angle / r + 360) % 360;
}

/** Position of a point against the smoke direction: distance, degrees off the wind, and inside the area or not. */
export function position([lat, lon], wind, point) {
  const km = distanceKm(lat, lon, point.lat, point.lon);
  const off = Math.abs((bearing(lat, lon, point.lat, point.lon) - blowsTo(wind.from) + 540) % 360 - 180);
  return { km, off, inside: isSteady(wind.speed) && km <= wind.speed && (off <= HALF_ANGLE || km <= AT_SOURCE_KM) };
}

/** Localities whose centre is inside the area, nearest first. `places` holds [name, county, lat, lon]. */
export function placesInside(origin, wind, places) {
  return places.map(([name, county, lat, lon]) => ({ name, county, ...position(origin, wind, { lat, lon }) }))
    .filter((p) => p.inside).sort((a, b) => a.km - b.km);
}

/** The nearest station inside the area, and the nearest one that is clearly out of the smoke's way. */
export function stationPair(origin, wind, stations) {
  const all = stations.map((station) => ({ station, ...position(origin, wind, station) })).sort((a, b) => a.km - b.km);
  return { inside: all.find((s) => s.inside) ?? null, outside: all.find((s) => !s.inside && s.off >= 90 && s.km <= COMPARE_KM) ?? null };
}

/** Means of the hours before and after a moment, or null when the hours are not all there. */
export function beforeAfter(history, pollutant, moment) {
  const values = history.values[pollutant] ?? [];
  const first = Date.parse(history.first_hour_end); // each value covers the hour that ends at its time
  const at = Math.ceil((moment - first) / HOUR); // the hour in which the detection falls, in neither mean
  const mean = (from) => {
    const part = from < 0 ? [] : values.slice(from, from + SPAN);
    return part.length === SPAN && part.every((v) => v !== null) ? part.reduce((a, b) => a + b) / SPAN : null;
  };
  const before = mean(at - SPAN), after = mean(at + 1);
  return before === null || after === null ? null : [before, after];
}

/**
 * Sort detections into those that get an area and those that do not, and why.
 * `isKnownSite` tells likely industrial heat apart. Pixels of one pass next to each other share an area.
 */
export function smokeAreas(features, conditions, isKnownSite) {
  const areas = [], calm = [], sites = [], unknown = [];
  features.forEach((feature) => {
    const { id, acquired_at } = feature.properties;
    const [lon, lat] = feature.geometry.coordinates;
    const wind = conditions[id];
    if (isKnownSite(feature)) sites.push(feature);
    else if (!wind) unknown.push(feature);
    else if (!isSteady(wind.speed)) calm.push(feature);
    else {
      const same = areas.find((a) => a.feature.properties.acquired_at === acquired_at && distanceKm(...a.origin, lat, lon) < 1);
      if (same) same.ids.push(id);
      else areas.push({ feature, wind, origin: [lat, lon], ids: [id] });
    }
  });
  return { areas, calm, sites, unknown };
}
