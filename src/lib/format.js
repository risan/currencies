import { intlLocale } from './i18n.js';

export function formatDate(isoDate, locale) {
  if (!isoDate) {
    return '–';
  }

  return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`));
}

// Six significant digits keep a rate like 0.0000156 and 18430 both readable.
export function formatRate(value, locale) {
  if (!Number.isFinite(value)) {
    return '–';
  }

  return new Intl.NumberFormat(intlLocale(locale), { maximumSignificantDigits: 6 }).format(value);
}

export function formatBytes(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}
