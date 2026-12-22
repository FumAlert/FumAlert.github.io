// Pure functions: no DOM, no network. Covered by tests/filters.test.mjs.
const HOUR = 3600e3;

export function distanceKm(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2
    + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** UTC timestamp of a wall-clock time in a time zone, daylight saving included. */
export function zonedTime(date, time, timeZone) {
  const wanted = Date.parse(`${date}T${time}Z`);
  const offset = (t) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    }).formatToParts(t).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  return wanted - offset(wanted - offset(wanted));
}

/** The selected period as {start, end} in ms, or null while custom dates are invalid. */
export function timeWindow(period, from, to, now, timeZone) {
  if (period !== 'custom') return { start: now - Number(period) * HOUR, end: now };
  if (!from || !to || from > to) return null;
  return {
    start: zonedTime(from, '00:00:00', timeZone),
    end: Math.min(now, zonedTime(to, '23:59:59', timeZone)),
  };
}

/** UTC months ("2026-12") that a period touches. */
export function monthsIn({ start, end }) {
  const months = [];
  const d = new Date(start);
  d.setUTCDate(1); d.setUTCHours(0, 0, 0, 0);
  for (; d.getTime() <= end; d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  return months;
}

export function inArea(feature, area) {
  if (area.counties) return area.counties.includes(feature.properties.county);
  if (area.center) {
    const [lon, lat] = feature.geometry.coordinates;
    return distanceKm(area.center[0], area.center[1], lat, lon) <= area.radiusKm;
  }
  return true;
}

export function inPeriod(feature, { start, end }) {
  const t = Date.parse(feature.properties.acquired_at);
  return t >= start && t <= end;
}

/** True when at least one instrument's collected data spans the whole period. */
export function isCovered(sources, { start, end }, toleranceMs) {
  return Object.values(sources).some((s) => s.coverage.some(([a, b]) =>
    Date.parse(a) <= start + toleranceMs && Date.parse(b) >= end - toleranceMs));
}

/** Marker radius in px. Area grows with FRP, so a 4x stronger fire looks 4x larger. */
export function radiusFor(frp) {
  if (frp === null || frp === undefined) return 4;
  return Math.min(22, Math.max(4, 2.6 * Math.sqrt(frp)));
}

/** Lower case without diacritics, so "sintesti" finds "Sintești". */
export function fold(text) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function searchPlaces(places, query, limit = 7) {
  const q = fold(query);
  if (q.length < 2) return [];
  const rank = (p) => { const n = fold(p[0]); return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(q) ? 2 : 9; };
  return places.map((p) => [rank(p), p]).filter(([r]) => r < 9)
    .sort((a, b) => a[0] - b[0] || a[1][0].length - b[1][0].length || a[1][1].localeCompare(b[1][1]))
    .slice(0, limit).map(([, p]) => p);
}
