import { TIME_ZONE } from './config.js';
import { locale, t } from './i18n.js';

const local = new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const localTime = (iso) => local.format(new Date(iso));
const day = new Intl.DateTimeFormat(locale, { timeZone: TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric' });
export const localDay = (iso) => day.format(new Date(iso));
export const utcTime = (iso) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
export const dayIn = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(ms); // YYYY-MM-DD
export const number = (value, digits) => value.toLocaleString(locale, digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const distance = (km) => (km < 1 ? `${Math.round(km * 100) * 10} m` : `${number(km, 1)} km`);
export const megawatts = (frp) => (frp === null ? t('notGiven') : `${number(frp, 1)} MW`);

export function ago(iso, now = Date.now()) {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60e3));
  if (minutes < 60) return t('minutesAgo', { n: minutes });
  if (minutes < 48 * 60) return t('hoursAgo', { n: Math.round(minutes / 60) });
  return t('daysAgo', { n: Math.round(minutes / 1440) });
}

/** Create an element. Text is always set as text, never as HTML. */
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
