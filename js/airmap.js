/* global L */
// Separate layers: readings from stations (squares), modelled air (shaded cells) and modelled wind (arrows).
import { BAND_COLORS, BANDS, POLLUTANTS, band, currentHour, hourAhead, isOld, series } from './air.js';
import { drawChart } from './chart.js';
import { loadHistory, loadMeteosat, loadModel, loadStations, loadWind } from './data.js';
import { ago, el, localTime, number } from './format.js';
import { t } from './i18n.js';
import { bindBuilt } from './map.js';
import { drawWind } from './windmap.js';

let map, stationLayer, modelLayer, windLayer, measured, model, wind;
let pollutant = 'pm25';
let ahead = 0; // hours from now, for the modelled layers
const chosenHour = (hours) => hourAhead(hours ?? [], Date.now(), ahead);
const amount = (key, value, unit) => `${number(value, key === 'co' ? 2 : key.startsWith('pm') ? 1 : 0)} ${unit}`;
const link = (href, textContent) => el('a', { href, textContent, target: '_blank', rel: 'noopener' });

/** Values, pollutant buttons and a chart. `read(key)` returns {value, note} and `points(key)` the series. */
function details({ units, read, points, resized }) {
  const keys = Object.keys(POLLUTANTS).filter((key) => read(key));
  let shown = keys.includes(pollutant) ? pollutant : keys[0];
  const canvas = el('canvas', { role: 'img' });
  const caption = el('p', { className: 'fine' });
  const buttons = keys.map((key) => {
    const { value, note } = read(key);
    const level = band(key, value);
    return el('button', { type: 'button', value: key, onclick: () => show(key) },
      el('strong', { textContent: POLLUTANTS[key] }), el('span', { textContent: amount(key, value, units[key]) }),
      el('span', { className: 'level' }, el('i', { className: `band ${level}` }), t(level)),
      ...(note ? [el('small', { textContent: note })] : []));
  });
  async function show(key) {
    shown = key;
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.value === key)));
    caption.textContent = t('chartLoading');
    try {
      const data = await points(key);
      if (shown !== key) return;
      await drawChart(canvas, { ...data, unit: units[key] });
      caption.textContent = `${POLLUTANTS[key]}, ${units[key]}. ${data.caption}`;
      canvas.setAttribute('aria-label', caption.textContent);
    } catch (error) {
      console.error(error);
      if (shown === key) caption.textContent = t('chartError');
    }
    resized(); // the caption can take more lines than before
  }
  return { nodes: [el('div', { className: 'readings' }, ...buttons), el('div', { className: 'chart' }, canvas), caption], start: () => show(shown) };
}

function stationPopup(station, latest, resized) {
  const newest = Object.values(latest).map(([, time]) => time).sort().at(-1);
  let history;
  const { nodes, start } = details({
    resized, units: measured.units,
    read: (key) => latest[key] && { value: latest[key][0], note: latest[key][1] === newest ? '' : localTime(latest[key][1]) },
    points: async (key) => {
      history ??= loadHistory(station.code, measured.newest_observation).catch((error) => { history = null; throw error; });
      return { ...series(await history, key), caption: t('chartMeasured') };
    },
  });
  const node = el('div', { className: 'popup' },
    el('h3', { textContent: t('station', { label: station.label }) }),
    el('p', { className: 'where', textContent: `${station.place}, ${station.county}. ${t(station.type)}` }),
    el('p', {}, el('span', { className: 'tag', textContent: t('measured') }), t('unverified')),
    el('p', { className: isOld(newest, Date.now()) ? 'notice' : '', textContent: t(isOld(newest, Date.now()) ? 'oldReading' : 'reading', { time: localTime(newest), ago: ago(newest) }) }),
    ...nodes,
    el('p', { className: 'fine' }, t('stationSource'), link(measured.source_url, t('eea'))));
  return { node, start };
}

function modelPopup(point, i, hour, now, resized) {
  const { nodes, start } = details({
    resized, units: model.units,
    read: (key) => (model.values[key][i][hour] === null ? null : { value: model.values[key][i][hour] }),
    points: async (key) => ({ times: model.hours.map((h) => Date.parse(h)), values: model.values[key][i], forecastFrom: now, caption: t('chartModel') }),
  });
  const node = el('div', { className: 'popup' },
    el('h3', { textContent: t('modelTitle') }),
    el('p', { className: 'where', textContent: `${point[0]}, ${point[1]}. ${localTime(model.hours[hour])}` }),
    el('p', {}, el('span', { className: 'tag modelled', textContent: t(hour > now ? 'forecast' : 'modelled') }), t('modelMeaning')),
    ...nodes,
    el('p', { className: 'fine' }, t('modelSource'), link(model.source_url, 'Open-Meteo')));
  return { node, start };
}

function drawStations() {
  const open = stationLayer.getLayers().find((m) => m.isPopupOpen())?.options.title;
  stationLayer.clearLayers();
  measured.stations.forEach((station) => {
    const latest = measured.latest[station.code];
    if (!latest?.[pollutant]) return;
    const [value, time] = latest[pollutant];
    const old = isOld(time, Date.now());
    const title = `${station.label}, ${station.place}: ${POLLUTANTS[pollutant]} ${amount(pollutant, value, measured.units[pollutant])}, ${localTime(time)}`;
    const icon = L.divIcon({ className: `station ${band(pollutant, value)}${old ? ' old' : ''}`, iconSize: [15, 15] });
    const marker = bindBuilt(L.marker([station.lat, station.lon], { icon, title, alt: title }), (resized) => stationPopup(station, latest, resized));
    stationLayer.addLayer(marker);
    if (title === open) marker.openPopup();
  });
}

function drawModel() {
  modelLayer.clearLayers();
  const hour = chosenHour(model.hours), now = currentHour(model.hours ?? [], Date.now());
  if (hour < 0) return;
  const [dy, dx] = model.step.map((s) => s / 2);
  model.points.forEach((point, i) => {
    const value = model.values[pollutant][i][hour];
    if (value === null) return;
    const [lat, lon] = point;
    const cell = L.rectangle([[lat - dy, lon - dx], [lat + dy, lon + dx]], { stroke: false, fillColor: BAND_COLORS[band(pollutant, value)], fillOpacity: .4 });
    modelLayer.addLayer(bindBuilt(cell, (resized) => modelPopup(point, i, hour, now, resized)));
  });
  if (map.hasLayer(modelLayer)) modelLayer.eachLayer((cell) => cell.bringToBack());
}

/** Text for the panel: how current each visible layer is. */
function status(showStations, showModel, showWind) {
  const modelled = (data, key, missing) => {
    const hour = chosenHour(data?.hours);
    return hour < 0 ? t(missing) : t(key, { kind: t(ahead ? 'forecastFor' : 'estimateFor'), time: localTime(data.hours[hour]) });
  };
  const lines = [];
  if (showStations) {
    const newest = measured?.newest_observation;
    lines.push(!newest ? t('noMeasurements') : isOld(newest, Date.now()) ? t('oldMeasurements', { time: localTime(newest), ago: ago(newest) }) : t('newMeasurements', { time: localTime(newest) }));
  }
  if (showModel) lines.push(modelled(model, 'modelStatus', 'noModel'));
  if (showWind) lines.push(modelled(wind, 'windStatus', 'noWind'));
  return lines;
}

export function initAir(leafletMap, box, note) {
  map = leafletMap;
  stationLayer = L.layerGroup();
  modelLayer = L.layerGroup([], { attribution: `<a href="https://open-meteo.com/">Open-Meteo</a>, <a href="https://atmosphere.copernicus.eu/">CAMS</a>` });
  windLayer = L.layerGroup([], { attribution: `<a href="https://open-meteo.com/">Open-Meteo</a>, <a href="https://www.dwd.de/">DWD</a>` });
  const input = (name) => box.querySelector(`[value=${name}]`);
  const select = box.querySelector('.pollutant'), hours = box.querySelector('.hours');
  const legend = box.querySelector('.bands');
  select.append(...Object.entries(POLLUTANTS).map(([value, textContent]) => el('option', { value, textContent })));
  hours.append(...[0, 3, 6, 12].map((n) => el('option', { value: n, textContent: n ? t('hoursAhead', { n }) : t('now') })));
  legend.append(...BANDS.map((name) => el('span', {}, el('i', { className: `band ${name}` }), t(name))));

  async function update(reload) {
    const [showStations, showModel, showWind] = ['stations', 'model', 'wind'].map((name) => input(name).checked);
    pollutant = select.value;
    ahead = Number(hours.value);
    box.querySelector('.air-options').hidden = !(showStations || showModel || showWind);
    hours.parentElement.hidden = !(showModel || showWind);
    select.parentElement.hidden = !(showStations || showModel);
    legend.hidden = select.parentElement.hidden || pollutant === 'co';
    if (!showStations) stationLayer.remove();
    if (!showModel) modelLayer.remove();
    if (!showWind) windLayer.remove();
    const jobs = [
      showStations && (async () => { if (reload || !measured) measured = await loadStations(); drawStations(); if (input('stations').checked) stationLayer.addTo(map); })(),
      showModel && (async () => {
        if (reload || !model) model = await loadModel();
        if (input('model').checked) modelLayer.addTo(map);
        drawModel();
      })(),
      showWind && (async () => {
        if (reload || !wind) wind = await loadWind();
        drawWind(windLayer, wind, chosenHour(wind.hours), currentHour(wind.hours ?? [], Date.now()));
        if (input('wind').checked) windLayer.addTo(map);
      })(),
    ];
    const failed = (await Promise.allSettled(jobs)).filter((r) => r.status === 'rejected');
    failed.forEach((r) => console.error(r.reason));
    const lines = [...(failed.length ? [t('airError')] : []), ...status(input('stations').checked && (measured || !failed.length), input('model').checked && (model || !failed.length), input('wind').checked && (wind || !failed.length))];
    if (select.value === 'co' && !select.parentElement.hidden) lines.push(t('noBands'));
    note.replaceChildren(...lines.map((textContent) => el('p', { textContent })));
  }
  box.addEventListener('change', () => update(false));
  return () => (box.querySelector('input:checked') ? update(true) : undefined);
}

/** Status lines for the data sources page. */
export async function airSources() {
  const answers = await Promise.allSettled([loadStations(), loadModel(), loadWind(), loadMeteosat()]);
  const text = (data, time, key) => (data ? t(key, { time: data[time] ? localTime(data[time]) : t('never'), state: data.ok ? t('working') : t('failed', { error: data.error }) }) : t('airError'));
  const meteosat = answers[3].value;
  return { meteosat: meteosat && meteosat.ok === null ? t('notConnected') : text(meteosat, 'newest_slot', 'meteosatState'), stations: text(answers[0].value, 'newest_observation', 'stationsState'), model: text(answers[1].value, 'last_success', 'modelState'), wind: text(answers[2].value, 'last_success', 'modelState') };
}
