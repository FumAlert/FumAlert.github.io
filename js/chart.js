// Line chart of one pollutant. Chart.js is loaded only when somebody opens a chart.
import { TIME_ZONE } from './config.js';
import { locale } from './i18n.js';

const day = new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, day: 'numeric', month: 'short' });
const full = new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const hour = new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, weekday: 'short', hour: '2-digit', minute: '2-digit' });
let library;

function load() {
  library ??= new Promise((resolve, reject) => {
    const script = Object.assign(document.createElement('script'), { src: 'vendor/chart/chart.umd.js', onload: () => resolve(window.Chart), onerror: () => { library = null; reject(new Error('Chart.js did not load')); } });
    document.head.append(script);
  });
  return library;
}

/** Draw or redraw a chart. `forecastFrom` is the index where a dashed line starts. */
export async function drawChart(canvas, { times, values, unit, forecastFrom = Infinity }) {
  const Chart = await load();
  if (!canvas.isConnected) return; // the popup was closed while the library was loading
  Chart.getChart(canvas)?.destroy();
  const tick = times.at(-1) - times[0] < 4 * 864e5 ? hour : day;
  const color = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const axis = { ticks: { color: color('--muted'), maxRotation: 0, font: { size: 11 } }, grid: { color: color('--line') } };
  new Chart(canvas, {
    type: 'line',
    data: {
      labels: times,
      datasets: [{ data: values, borderColor: color('--link'), borderWidth: 1.5, pointRadius: 0, pointHitRadius: 8, spanGaps: false,
        segment: { borderDash: ({ p0DataIndex }) => (p0DataIndex >= forecastFrom ? [4, 3] : undefined) } }],
    },
    options: {
      animation: false, responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: false }, tooltip: { displayColors: false, callbacks: { title: ([item]) => full.format(times[item.dataIndex]), label: ({ parsed }) => `${parsed.y.toLocaleString(locale)} ${unit}` } } },
      scales: {
        x: { ...axis, ticks: { ...axis.ticks, autoSkip: true, maxTicksLimit: tick === hour ? 4 : 5, callback: (_, i) => tick.format(times[i]) } },
        y: { ...axis, beginAtZero: true, ticks: { ...axis.ticks, maxTicksLimit: 5 } },
      },
    },
  });
}
