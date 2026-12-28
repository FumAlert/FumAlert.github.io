import { AIR_URL, DATA_URL, REFERENCE_URL } from './config.js';

const WEATHER_URL = 'data/weather/';
const months = new Map(); // month -> {stamp, promise}

async function getJson(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

export const loadIndex = () => getJson(`${DATA_URL}index.json`, { cache: 'no-cache' });
export const loadCounties = () => getJson(`${REFERENCE_URL}counties.geojson`);
export const loadContext = () => Promise.all(['news.json', 'heat_sites.json']
  .map((name) => getJson(`${REFERENCE_URL}${name}`, { cache: 'no-cache' })))
  .then(([news, { sites }]) => ({ news, sites }));
export const loadAreaNews = () => getJson(`${REFERENCE_URL}area_news.json`, { cache: 'no-cache' });
export const loadStations = () => Promise.all([getJson(`${AIR_URL}stations.json`, { cache: 'no-cache' }), getJson(`${REFERENCE_URL}air_stations.json`)])
  .then(([measured, { stations }]) => ({ latest: {}, ...measured, stations }));
export const loadHistory = (code, version) => getJson(`${AIR_URL}history/${code}.json?v=${encodeURIComponent(version)}`);
export const loadModel = () => getJson(`${AIR_URL}model.json`, { cache: 'no-cache' });
export const loadWind = () => getJson(`${WEATHER_URL}wind.json`, { cache: 'no-cache' });
/** Conditions by detection id, for one UTC month. */
export const loadConditions = (month) => getJson(`${WEATHER_URL}detections-${month}.json`, { cache: 'no-cache' }).then((d) => d.conditions);
/** Modelled air downwind and upwind of detections, by detection id, for one UTC month. */
export const loadSmokeAir = (month) => getJson(`${AIR_URL}detections-${month}.json`, { cache: 'no-cache' }).then((d) => d.air);
/** Localities by detection id, for one UTC month. `stamp` changes with every collection. */
export const loadLocalities = (month, stamp) => getJson(`data/places/${month}.json?v=${encodeURIComponent(stamp)}`).then((d) => d.places);
/** Meteosat: the state of the source, and the spots of one UTC month. */
export const loadMeteosat = () => getJson('data/geostationary/index.json', { cache: 'no-cache' });
export const loadMeteosatMonth = (month, stamp) => getJson(`data/geostationary/${month}.json?v=${encodeURIComponent(stamp)}`).then((d) => d.spots);
export const loadPlaces = () => getJson(`${REFERENCE_URL}places.json`).then((d) => d.places);

/** Features of the wanted months. Files are refetched only after a new collection. */
export async function loadMonths(index, wanted) {
  const lists = await Promise.all(index.months.filter((m) => wanted.includes(m.month)).map(({ month, file }) => {
    if (months.get(month)?.stamp !== index.generated_at) {
      const promise = getJson(`${DATA_URL}${file}?v=${encodeURIComponent(index.generated_at)}`).then((d) => d.features);
      promise.catch(() => months.delete(month));
      months.set(month, { stamp: index.generated_at, promise });
    }
    return months.get(month).promise;
  }));
  return lists.flat();
}
