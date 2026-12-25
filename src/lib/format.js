import { intlLocale } from './i18n.js';

export function formatDate(isoDate, locale) {
  if (!isoDate) {
    return '–';
  }

  return new Intl.DateTimeFormat(intlLocale(locale), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`));
}

export const formatNumber = (value, locale) => new Intl.NumberFormat(intlLocale(locale)).format(value);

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

// Tabular figures give the decimal comma and the thousands period the width of a digit, which reads as gaps in "16 , 9".
// Setting those marks in a span with normal widths keeps the digits in their columns without the gaps. Text inside tags is left alone.
export function tightenSeparators(html) {
  return html
    .split(/(<[^>]*>)/)
    .map((part) => (part.startsWith('<') ? part : part.replace(/(\d)([.,])(?=\d)/g, '$1<span class="sep">$2</span>')))
    .join('');
}
