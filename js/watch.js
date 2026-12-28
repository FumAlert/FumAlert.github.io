// What we know about each watched place, also when no satellite has detected anything there.
import { POLLUTANTS, isOld } from './air.js';
import { AREAS } from './config.js';
import { loadAreaNews, loadStations } from './data.js';
import { distanceKm, inArea } from './filters.js';
import { ago, distance, el, localDay, localTime, number } from './format.js';
import { pick, t } from './i18n.js';
import { localityOf, placeName } from './places.js';

/** Detections inside the area, and the closest one outside it. */
export function around(area, features) {
  const [lat, lon] = area.center;
  const inside = features.filter((f) => inArea(f, area));
  const closest = features.filter((f) => !inside.includes(f))
    .map((feature) => ({ feature, km: distanceKm(lat, lon, feature.geometry.coordinates[1], feature.geometry.coordinates[0]) }))
    .sort((a, b) => a.km - b.km)[0] ?? null;
  return { inside, closest };
}

/** The station nearest to the area's centre that has particle readings. */
export function nearestStation(area, { stations, latest }) {
  return stations.filter((s) => latest[s.code]?.pm25 || latest[s.code]?.pm10)
    .map((station) => ({ station, latest: latest[station.code], km: distanceKm(...area.center, station.lat, station.lon) }))
    .sort((a, b) => a.km - b.km)[0] ?? null;
}

function stationText(area, measured) {
  const found = measured && nearestStation(area, measured);
  if (!found) return t('watchNoStation');
  const { station, latest, km } = found;
  const keys = ['pm25', 'pm10'].filter((key) => latest[key]);
  const time = keys.map((key) => latest[key][1]).sort()[0]; // the older one, so that the age is never flattered
  const values = keys.map((key) => `${POLLUTANTS[key]} ${number(latest[key][0], 1)} ${measured.units[key]}`).join(', ');
  return [t('watchStation', { label: station.label, km: distance(km), values, time: localTime(time) }),
    ...(isOld(time, Date.now()) ? [t('watchStationOld', { ago: ago(time) })] : [])].join(' ');
}

/** Dated reports about the place. They are not tied to any detection. */
function newsList(area, news) {
  const reports = news?.reports.filter((r) => r.area === area.id) ?? [];
  if (!reports.length) return [];
  return [el('h4', { textContent: t('areaNews') }), el('p', { textContent: t('areaNewsMeaning') }),
    ...reports.map((r) => el('p', {}, `${localDay(r.published_at)}. ${pick(r.summary)} `, el('a', { href: r.url, textContent: r.publisher, target: '_blank', rel: 'noopener' }))),
    el('p', { textContent: t('areaNewsSearched', { time: localDay(news.searched_at) }) })];
}

let measured = null, news = null, asked = 0;

/** `newest` is the time of the newest satellite observation received, `open` the id of the selected area. */
export async function drawWatch(box, features, { newest, open, show, also }) {
  const id = ++asked;
  const cards = AREAS.filter((a) => a.center).map((area) => {
    const { inside, closest } = around(area, features);
    const meteosat = also(area);
    const station = el('p', { textContent: measured ? stationText(area, measured) : '' });
    const reports = el('div', {}, ...newsList(area, news));
    const node = el('details', { open: area.id === open || (box.querySelector(`[data-area=${area.id}]`)?.open ?? false) },
      el('summary', {}, el('strong', { textContent: area.name }), ` ${inside.length ? t('detections', { n: inside.length }) : t('watchNone')}${meteosat?.n ? `, ${t('meteosatAlso', { n: meteosat.n })}` : ''}`),
      el('p', { textContent: t('watchScope', { km: area.radiusKm }) }),
      ...(inside.length ? [] : [el('p', { textContent: t('watchZero') })]),
      ...(newest ? [el('p', { textContent: t('watchNewest', { time: localTime(newest) }) })] : []),
      ...(meteosat ? [el('p', { textContent: meteosat.text })] : []),
      closest ? el('p', {}, el('button', { type: 'button', className: 'link', onclick: () => show(closest.feature), textContent: closestText(closest) })) : el('p', { textContent: t('watchNoOther') }),
      station, reports);
    node.dataset.area = area.id;
    return { area, node, station, reports };
  });
  box.replaceChildren(...cards.map((c) => c.node));
  await Promise.all([loadStations().then((data) => { measured = data; }), loadAreaNews().then((data) => { news = data; })].map((job) => job.catch(console.error)));
  if (id !== asked) return;
  cards.forEach(({ area, station, reports }) => { station.textContent = stationText(area, measured); reports.replaceChildren(...newsList(area, news)); });
}

function closestText({ feature, km }) {
  const place = localityOf(feature);
  return t('watchClosest', { km: distance(km), place: place ? placeName(place) : feature.properties.county, time: localTime(feature.properties.acquired_at) });
}
