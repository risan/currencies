function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function editDistance(left, right) {
  const rows = Array.from({ length: left.length + 1 }, (_, index) => [index]);
  rows[0] = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + Number(left[i - 1] !== right[j - 1]),
      );

      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }

  return rows[left.length][right.length];
}

function tokenScore(token, words) {
  let best = Infinity;

  for (const word of words) {
    if (word === token) {
      return 0;
    }

    if (word.startsWith(token)) {
      best = Math.min(best, 1);
    } else if (word.includes(token)) {
      best = Math.min(best, 2);
    } else if (token.length >= 3) {
      const tolerance = token.length >= 5 ? 2 : 1;

      if (Math.abs(word.length - token.length) <= tolerance) {
        const distance = editDistance(token, word);

        if (distance <= tolerance) {
          best = Math.min(best, 3 + distance);
        }
      }
    }
  }

  return best;
}

export function searchCurrencies(currencies, query) {
  const normalized = normalize(query);

  if (!normalized) {
    return [...currencies];
  }

  const exact = currencies.find((currency) => normalize(currency.code) === normalized);

  if (exact) {
    return [exact];
  }

  const tokens = normalized.split(' ');

  return currencies
    .map((currency, index) => {
      const code = normalize(currency.code);
      const name = normalize(currency.name);
      const words = `${code} ${name} ${normalize(currency.kind)}`.split(' ');
      let score = tokens.reduce((total, token) => total + tokenScore(token, words), 0);

      if (code.startsWith(normalized)) {
        score = -3 + (code.length - normalized.length) / 100;
      } else if (name.includes(normalized)) {
        score -= 1;
      }

      return { currency, score, index };
    })
    .filter((match) => Number.isFinite(match.score))
    .sort((left, right) => left.score - right.score || left.index - right.index)
    .map((match) => match.currency);
}
