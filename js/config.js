// Everything you are likely to want to change lives here.
// Who runs the site, shown on the privacy page. Name and email are required by law.
// `python3 -m pipeline.check_publish` fails until both are filled in. Address is optional.
export const OPERATOR = {
  name: 'Mike',
  email: 'BestiaCarpatina@proton.me',
  address: '',
};

export const DATA_URL = 'data/fires/';
export const AIR_URL = 'data/air/';
export const REFERENCE_URL = 'data/reference/';
export const REFRESH_MINUTES = 5;
export const STALE_HOURS = 6;
export const TIME_ZONE = 'Europe/Bucharest';
export const ROMANIA_BOUNDS = [[43.6, 20.2], [48.3, 29.8]];

// An area is a list of counties or a circle. Circles have a `name` and their own status in the panel.
export const AREAS = [
  { id: 'ro', label: { ro: 'Toată România', en: 'All of Romania' } },
  { id: 'bif', label: { ro: 'București și Ilfov', en: 'Bucharest and Ilfov' }, counties: ['București', 'Ilfov'] },
  { id: 'if', label: { ro: 'Doar Ilfov', en: 'Ilfov only' }, counties: ['Ilfov'] },
  { id: 'sintesti', name: 'Sintești', label: { ro: 'Sintești, pe o rază de 5 km', en: 'Sintești, 5 km radius' }, center: [44.3005, 26.1213], radiusKm: 5 },
  { id: 'vidra', name: 'Vidra', label: { ro: 'Vidra, pe o rază de 5 km', en: 'Vidra, 5 km radius' }, center: [44.2606, 26.1697], radiusKm: 5 },
];

export const CONFIDENCE = {
  high: { label: { ro: 'Ridicată', en: 'High' }, color: '#ff4326' },
  nominal: { label: { ro: 'Nominală', en: 'Nominal' }, color: '#ff9d2e' },
  low: { label: { ro: 'Scăzută', en: 'Low' }, color: '#ffe9a3' },
  unknown: { label: { ro: 'Nespecificată', en: 'Not given' }, color: '#c5ced2' },
};
export const SENSORS = {
  VIIRS: { ro: 'VIIRS, pixeli de 375 m', en: 'VIIRS, 375 m pixels' },
  MODIS: { ro: 'MODIS, pixeli de 1 km', en: 'MODIS, 1 km pixels' },
};
// Names of the collected streams, by their id in data/fires/index.json.
export const SOURCES = {
  VIIRS_NOAA20: { ro: 'VIIRS pe NOAA-20', en: 'VIIRS on NOAA-20' },
  VIIRS_NOAA21: { ro: 'VIIRS pe NOAA-21', en: 'VIIRS on NOAA-21' },
  VIIRS_SNPP: { ro: 'VIIRS pe Suomi NPP', en: 'VIIRS on Suomi NPP' },
  MODIS: { ro: 'MODIS pe Aqua (și pe Terra, până la 1 decembrie 2026)', en: 'MODIS on Aqua (and Terra until 1 December 2026)' },
};
