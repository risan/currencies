import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { loadCurrencies } from './data.js';
import { currencyIcon } from './currency-icons.js';

test('every listed currency has a local SVG with an explicit identity', () => {
  for (const currency of loadCurrencies()) {
    const icon = currencyIcon(currency.code);

    assert.notEqual(icon, '/icons/currencies/currency.svg', currency.code);
    assert.ok(icon.startsWith('/icons/currencies/'), currency.code);
    assert.ok(existsSync(`public${icon}`), `${currency.code}: ${icon}`);
    assert.match(readFileSync(`public${icon}`, 'utf8'), /<svg\b/, currency.code);
  }
});

test('shared currencies use regional symbols and the euro uses the EU flag', () => {
  assert.equal(currencyIcon('EUR'), '/icons/currencies/flags/EU.svg');

  for (const code of ['ANG', 'XAF', 'XCD', 'XCG', 'XDR', 'XOF', 'XPF']) {
    assert.ok(!currencyIcon(code).includes('/flags/'), code);
  }
});

test('precious metals and cryptocurrencies use distinct icons', () => {
  assert.equal(currencyIcon('XAU'), '/icons/currencies/gold.svg');
  assert.equal(currencyIcon('XAG'), '/icons/currencies/silver.svg');
  assert.equal(currencyIcon('BTC'), '/icons/currencies/bitcoin.svg');
  assert.equal(currencyIcon('ETH'), '/icons/currencies/ethereum.svg');
});

test('retired currencies retain their country identity', () => {
  assert.equal(currencyIcon('DEM'), currencyIcon('dem'));
  assert.equal(currencyIcon('DEM'), '/icons/currencies/flags/DE.svg');
  assert.equal(currencyIcon('GRD'), '/icons/currencies/flags/GR.svg');
  assert.equal(currencyIcon('NLG'), '/icons/currencies/flags/NL.svg');
});

test('unknown codes use a local fallback without accepting file paths or object properties', () => {
  for (const code of ['UNKNOWN', '../flags/US', 'constructor', '__proto__', '', null, undefined]) {
    assert.equal(currencyIcon(code), '/icons/currencies/currency.svg');
  }

  assert.ok(existsSync(`public${currencyIcon('UNKNOWN')}`));
});
