// The columns that a reader can hide, and the width in pixels from which each one shows by itself.
const OPTIONAL = { trend: 0, change: 0, date: 960, kind: 1180, start: 1180 };
// Below this width every row is a card, so the width does not decide about columns.
const CARD_WIDTH = 720;

export const OPTIONAL_COLUMNS = Object.keys(OPTIONAL);

export const columnsForWidth = (width) => OPTIONAL_COLUMNS.filter((id) => width < CARD_WIDTH || width >= OPTIONAL[id]);

// The columns that the reader chose before, or null for the ones that fit the screen.
export function parseColumns(text) {
  try {
    const saved = JSON.parse(text);

    return Array.isArray(saved) ? OPTIONAL_COLUMNS.filter((id) => saved.includes(id)) : null;
  } catch {
    return null;
  }
}

const csvCell = (value) => {
  const text = String(value ?? '');

  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

// The change is a fraction: 0.05 is 5%. Without `official`, a file could pass off a calculated rate as an official one.
const CSV_FIELDS = {
  change: { change_1y: (currency) => currency.change },
  date: { date: (currency) => currency.latest.date },
  kind: { kind: (currency) => currency.kind },
  start: { start: (currency) => currency.start, end: (currency) => currency.end },
};

export function currenciesToCsv(currencies, base, columns) {
  const fields = {
    code: (currency) => currency.code,
    name: (currency) => currency.name,
    base: () => base.code,
    rate: (currency) => currency.latest.value / base.latest.value,
    official: (currency) => currency.official && base.official,
    ...Object.assign({}, ...columns.map((id) => CSV_FIELDS[id])),
  };
  const rows = currencies.map((currency) => Object.values(fields).map((field) => csvCell(field(currency))));

  return `${[Object.keys(fields), ...rows].map((row) => row.join(',')).join('\n')}\n`;
}
