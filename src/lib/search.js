import Fuse from 'fuse.js';

export function createCurrencySearch(currencies) {
  const index = new Fuse(currencies, {
    keys: [{ name: 'code', weight: 3 }, { name: 'name', weight: 2 }, 'kind'],
    threshold: 0.34,
    ignoreLocation: true,
    ignoreDiacritics: true,
  });

  return (query) => {
    const terms = query.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

    if (!terms.length) {
      return currencies;
    }

    // A full code means that currency, not every name close to it.
    const exact = currencies.find((currency) => currency.code === terms.join(' ').toUpperCase());

    if (exact) {
      return [exact];
    }

    const [first, ...rest] = terms.map((term) => index.search(term).map(({ item }) => item));
    const matches = rest.map((items) => new Set(items));

    const found = first.filter((item) => matches.every((set) => set.has(item)));
    const prefix = terms[0].toUpperCase();
    // The start of a code is the most likely intent: "us" means USD before the currencies with "us" in their name.
    const startsCode = found
      .filter((item) => item.code.startsWith(prefix))
      .sort((a, b) => a.code.length - b.code.length);

    return [...startsCode, ...found.filter((item) => !item.code.startsWith(prefix))];
  };
}
