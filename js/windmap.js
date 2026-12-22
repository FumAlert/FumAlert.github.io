/* global L */
// Wind arrows over the map, from a weather model.
import { drawChart } from './chart.js';
import { el, localTime, number } from './format.js';
import { t } from './i18n.js';
import { bindBuilt } from './map.js';
import { blowsTo, compass, isSteady } from './wind.js';

const SVG = 'http://www.w3.org/2000/svg';

/** An arrow along the wind, longer when it is stronger. A dot when there is no clear direction. */
function shape({ speed, from }) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '-18 -18 36 36');
  const part = document.createElementNS(SVG, isSteady(speed) ? 'path' : 'circle');
  if (isSteady(speed)) {
    const half = Math.min(16, 6 + speed / 4);
    part.setAttribute('d', `M0 ${half}V${-half}M-5 ${6 - half}L0 ${-half}L5 ${6 - half}`);
    part.setAttribute('transform', `rotate(${blowsTo(from)})`);
  } else part.setAttribute('r', 2.5);
  svg.append(part.cloneNode(), part); // the first copy is a dark outline
  return svg;
}

function popup(wind, i, hour, now, resized) {
  const at = (key) => wind.values[key][i][hour];
  const row = (key, value) => [el('dt', { textContent: t(key) }), el('dd', { textContent: value })];
  const canvas = el('canvas', { role: 'img' });
  const caption = el('p', { className: 'fine', textContent: t('chartLoading') });
  const node = el('div', { className: 'popup' },
    el('h3', { textContent: t('windTitle') }),
    el('p', { className: 'where', textContent: `${wind.points[i].map((n) => number(n)).join('; ')}. ${localTime(wind.hours[hour])}` }),
    el('p', {}, el('span', { className: 'tag modelled', textContent: t(hour > now ? 'forecast' : 'modelled') }), t('windMeaning')),
    el('dl', {},
      ...row('windSpeed', `${number(at('speed'))} km/h`),
      ...row('windFrom', isSteady(at('speed')) ? t(compass(at('from'))) : t('unsteady')),
      ...row('windGust', at('gust') === null ? t('notGiven') : `${number(at('gust'))} km/h`),
      ...row('temperature', at('temperature') === null ? t('notGiven') : `${number(at('temperature'))} °C`),
      ...row('humidity', at('humidity') === null ? t('notGiven') : `${number(at('humidity'))}%`)),
    el('div', { className: 'chart' }, canvas), caption,
    el('p', { className: 'fine' }, t('windSource'), el('a', { href: wind.source_url, textContent: 'Open-Meteo', target: '_blank', rel: 'noopener' })));
  async function start() {
    try {
      await drawChart(canvas, { times: wind.hours.map((h) => Date.parse(h)), values: wind.values.speed[i], unit: 'km/h', forecastFrom: now });
      caption.textContent = `${t('windSpeed')}, km/h. ${t('chartModel')}`;
      canvas.setAttribute('aria-label', caption.textContent);
    } catch (error) {
      console.error(error);
      caption.textContent = t('chartError');
    }
    resized();
  }
  return { node, start };
}

/** Draw the hour at position `hour`. `now` is the position of the current hour. */
export function drawWind(layer, wind, hour, now) {
  layer.clearLayers();
  if (hour < 0) return;
  wind.points.forEach((point, i) => {
    const [speed, from] = ['speed', 'from'].map((key) => wind.values[key][i][hour]);
    if (speed === null || from === null) return;
    const title = isSteady(speed) ? t('windArrow', { speed, from: t(compass(from)) }) : t('windCalm', { speed });
    const icon = L.divIcon({ className: 'wind', html: shape({ speed, from }), iconSize: [36, 36] });
    layer.addLayer(bindBuilt(L.marker(point, { icon, title, alt: title, zIndexOffset: -1000 }), (resized) => popup(wind, i, hour, now, resized)));
  });
}
