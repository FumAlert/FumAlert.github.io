// Air quality rules: index bands, ages and hours. Pure functions, covered by tests.
export const POLLUTANTS = { pm25: 'PM2.5', pm10: 'PM10', no2: 'NO₂', so2: 'SO₂', o3: 'O₃', co: 'CO' };

// European Air Quality Index, hourly values in µg/m³. The upper limit of each band except the last:
// https://airindex.eea.europa.eu/. The index has no bands for carbon monoxide.
export const BANDS = ['good', 'fair', 'moderate', 'poor', 'veryPoor', 'extremelyPoor'];
const LIMITS = {
  pm25: [5, 15, 50, 90, 140],
  pm10: [15, 45, 120, 195, 270],
  no2: [10, 25, 60, 100, 150],
  so2: [20, 40, 125, 190, 275],
  o3: [60, 100, 120, 160, 180],
};
export const BAND_COLORS = { good: '#50f0e6', fair: '#50ccaa', moderate: '#f0e641', poor: '#ff5050', veryPoor: '#960032', extremelyPoor: '#7d2181', none: '#a3b5bc' };
export const OLD_HOURS = 24;

/** Index band of an hourly value, or 'none' when the index does not cover the pollutant. */
export function band(pollutant, value) {
  if (!LIMITS[pollutant] || value === null || value === undefined) return 'none';
  const i = LIMITS[pollutant].findIndex((limit) => Math.round(value) <= limit);
  return BANDS[i < 0 ? BANDS.length - 1 : i];
}

/** A reading older than a day says nothing about the air now. */
export const isOld = (iso, now) => now - Date.parse(iso) > OLD_HOURS * 3600e3;

/** Position of the current hour in the model, or -1 when the stored model does not cover it. */
export function currentHour(hours, now) {
  const i = hours.findLastIndex((h) => Date.parse(h) <= now);
  return i >= 0 && now - Date.parse(hours[i]) < 3600e3 ? i : -1;
}

/** Position of the hour `ahead` hours from now, or -1 when the stored model does not reach it. */
export function hourAhead(hours, now, ahead) {
  const i = currentHour(hours, now);
  return i >= 0 && i + ahead < hours.length ? i + ahead : -1;
}

/** Turn a stored station series into {times, values}, without the empty start. */
export function series(history, pollutant) {
  const all = history.values[pollutant] ?? [];
  const from = Math.max(0, all.findIndex((v) => v !== null));
  const first = Date.parse(history.first_hour_end);
  return { times: all.slice(from).map((_, i) => first + (from + i) * 3600e3), values: all.slice(from) };
}
