// Wind rules: directions, calm air and the smoke sector. Pure functions, covered by tests.
// "from" is the direction the wind comes from, in degrees clockwise from north.
export const STEADY_KMH = 6; // Beaufort 2. Below it the wind has no dependable direction
export const HALF_ANGLE = 30; // degrees on each side: our own margin, not a model result
const NAMES = ['north', 'northEast', 'east', 'southEast', 'south', 'southWest', 'west', 'northWest'];

export const blowsTo = (from) => (from + 180) % 360;
export const compass = (degrees) => NAMES[Math.round(degrees / 45) % 8];
export const isSteady = (speed) => speed >= STEADY_KMH;

/** The point `km` away from a place, towards a bearing. */
export function destination(lat, lon, bearing, km) {
  const r = Math.PI / 180, d = km / 6371.0088, a = lat * r, b = bearing * r;
  const lat2 = Math.asin(Math.sin(a) * Math.cos(d) + Math.cos(a) * Math.sin(d) * Math.cos(b));
  return [lat2 / r, lon + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(a), Math.cos(d) - Math.sin(a) * Math.sin(lat2)) / r];
}

/** Outline of the area downwind of a place, as far as the air travels in an hour. Null in calm air. */
export function sector(lat, lon, { speed, from }) {
  if (!isSteady(speed)) return null;
  const outline = [[lat, lon]];
  for (let angle = -HALF_ANGLE; angle <= HALF_ANGLE; angle += 5) outline.push(destination(lat, lon, blowsTo(from) + angle, speed));
  return outline;
}
