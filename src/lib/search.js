import Fuse from 'fuse.js';

// A word with two neighbouring letters swapped is a worse match than the word itself, and better than other mistakes.
const SWAP_PENALTY = 0.1;

const normalize = (text) => text.normalize('NFKC').toLowerCase();

// Fuse counts swapped letters as two mistakes, which is too many for a short word such as "eruo".
function withSwaps(term) {
  const swaps = Array.from(
    { length: term.length - 1 },
    (_, index) => term.slice(0, index) + term[index + 1] + term[index] + term.slice(index + 2),
  );

  return [...new Set([term, ...swaps])];
}

export function createCurrencySearch(currencies) {
  const index = new Fuse(currencies, {
    keys: [{ name: 'code', weight: 3 }, { name: 'name', weight: 2 }, 'kind'],
    threshold: 0.34,
    ignoreLocation: true,
    ignoreDiacritics: true,
    includeScore: true,
  });

  const wordsOf = new Map(
    currencies.map((currency) => [
      currency,
      normalize(`${currency.code} ${currency.name} ${currency.kind}`).split(/[^\p{L}\p{N}]+/u),
    ]),
  );

  // How far each matching currency is from the term. 0 is a whole word or code.
  function distances(term) {
    const best = new Map();
    const note = (currency, distance) => best.set(currency, Math.min(distance, best.get(currency) ?? Infinity));

    for (const { item, score } of index.search(term)) {
      note(item, 0.3 + score);
    }

    for (const variant of term.length > 3 ? withSwaps(term) : [term]) {
      const penalty = variant === term ? 0 : SWAP_PENALTY;

      for (const [currency, words] of wordsOf) {
        if (words.includes(variant)) {
          note(currency, penalty);
        } else if (words.some((word) => word.startsWith(variant))) {
          note(currency, 0.1 + penalty);
        }
      }
    }

    return best;
  }

  return (query) => {
    const terms = normalize(query)
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);

    if (!terms.length) {
      return currencies;
    }

    const isCode = (currency, text) => currency.code.toLowerCase() === text;
    // A full code means that currency, not every name close to it.
    const exact = currencies.find((currency) => isCode(currency, terms.join(' ')));

    if (exact) {
      return [exact];
    }

    const byTerm = terms.map(distances);

    // The start of a code is the most likely intent: "us" means USD before the currencies with "us" in their name.
    function rank(currency) {
      if (terms.some((term) => isCode(currency, term))) {
        return -2;
      }

      if (currency.code.toLowerCase().startsWith(terms.join(' '))) {
        return -1 + currency.code.length / 100;
      }

      return byTerm.reduce((total, found) => total + found.get(currency), 0);
    }

    return currencies
      .filter((currency) => byTerm.every((found) => found.has(currency)))
      .sort((a, b) => rank(a) - rank(b));
  };
}
