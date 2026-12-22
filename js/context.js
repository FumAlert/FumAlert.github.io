// Links detections to news reports and known hot sites. Pure functions, covered by tests.
import { distanceKm } from './filters.js';

const HOUR = 3600e3;
export const STRONG = { km: 2, hours: 2 };
export const POSSIBLE = { km: 5, hours: 12 };

/** Compare one report with one detection. Returns null when they do not fit together. */
export function matchReport(feature, report) {
  const [lon, lat] = feature.geometry.coordinates;
  const t = Date.parse(feature.properties.acquired_at);
  const km = distanceKm(lat, lon, report.lat, report.lon);
  const hours = Math.max(0, Date.parse(report.start) - t, t - Date.parse(report.end)) / HOUR;
  const minutesBefore = Math.round((Date.parse(report.start) - t) / 60e3); // negative once reported
  const within = (limit) => km <= limit.km && hours <= limit.hours;
  if (within(STRONG)) return { report, km, minutesBefore, strength: 'strong' };
  if (within(POSSIBLE)) return { report, km, minutesBefore, strength: 'possible' };
  return null;
}

/** Everything known about a detection beyond the satellite data. */
export function contextFor(feature, { news, sites }) {
  const [lon, lat] = feature.geometry.coordinates;
  const reports = news.reports.map((r) => matchReport(feature, r)).filter(Boolean).sort((a, b) => a.km - b.km);
  const site = sites.map((s) => ({ ...s, km: distanceKm(lat, lon, s.lat, s.lon) }))
    .filter((s) => s.km <= s.radius_km).sort((a, b) => a.km - b.km)[0] ?? null;
  return { reports, site, searched: news.searched_detections.includes(feature.properties.id) ? news.searched_at : null };
}
