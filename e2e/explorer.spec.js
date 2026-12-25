import { readFile } from 'node:fs/promises';
import { PHONE, expect, test } from './fixtures.js';

const rows = (page) => page.locator('.tbl tbody tr');
const head = (page) => page.locator('.tbl thead');
const codes = (page) => page.locator('tbody .item-line a').allTextContents();
const heads = async (page) => (await page.locator('.tbl thead th').allInnerTexts()).map((text) => text.trim());
const toggle = async (page, name) => {
  await page.locator('#columns-btn').click();
  await page.locator('.columns-pop').getByLabel(name, { exact: true }).click();
  await page.keyboard.press('Escape');
};

async function downloadCsv(page) {
  const waiting = page.waitForEvent('download');

  await page.locator('#export').click();

  const download = await waiting;
  const lines = (await readFile(await download.path(), 'utf8')).trim().split('\n');

  return { name: download.suggestedFilename(), fields: lines[0], lines: lines.slice(1) };
}

test('a shared link restores the search, the kind, the base and the sorting', async ({ page, open }) => {
  await open('/?q=dollar&kind=fiat&base=EUR&sort=rate&direction=desc&size=10');
  await expect(page.locator('#q')).toHaveValue('dollar');
  await expect(page.locator('.toolbar .seg [aria-pressed="true"]')).toHaveText('Fiat');
  await expect(page.locator('.strip-item[aria-pressed="true"]')).toContainText('EUR');
  await expect(page.locator('th[aria-sort="descending"]')).toContainText('EUR', { ignoreCase: true });
  await expect(rows(page)).toHaveCount(10);
  await expect(page).toHaveURL('/?q=dollar&kind=fiat&base=EUR&sort=rate&direction=desc&size=10');
});

// Opens a page, and types before its scripts start, as on a slow phone.
async function typeEarly(page, path, words) {
  let start;
  const held = new Promise((resolve) => {
    start = resolve;
  });

  await page.route(/\/_astro\/Explorer[^/]*\.js$/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(path, { waitUntil: 'commit' });
  await page.locator('#q').fill(words);
  await expect(page.locator('astro-island[ssr]')).not.toHaveCount(0);
  start();
  await expect(page.locator('astro-island[ssr]')).toHaveCount(0);
}

test('words typed before the scripts start are searched', async ({ page }) => {
  await typeEarly(page, '/?base=EUR', 'yen');
  await expect(page.locator('#q')).toHaveValue('yen');
  await expect(page).toHaveURL('/?base=EUR&q=yen');
  await expect(rows(page).first()).toContainText('JPY');
});

test('words typed before the scripts start replace the words of the address', async ({ page }) => {
  await typeEarly(page, '/?q=dollar&base=EUR&size=10&page=2', 'yen');
  await expect(page.locator('#q')).toHaveValue('yen');
  await expect(page).toHaveURL('/?q=yen&base=EUR&size=10');
  await expect(rows(page).first()).toContainText('JPY');
});

test('words that the browser restores with the address keep the page', async ({ page }) => {
  await typeEarly(page, '/?q=dollar&size=10&page=2', 'dollar');
  await expect(page.locator('.pager .mono')).toHaveText(/^2 \/ /);
  await expect(page.locator('#q')).toHaveValue('dollar');
  await expect(page).toHaveURL('/?q=dollar&size=10&page=2');
});

test('the kind buttons filter, and the reset of an empty list clears them', async ({ page, open }) => {
  await open();
  await page.locator('.toolbar .seg button', { hasText: 'Metal' }).click();
  expect((await codes(page)).sort()).toEqual(['XAG', 'XAU']);
  await page.locator('#q').fill('dollar');
  await page.locator('td.empty button').click();
  await expect(rows(page)).toHaveCount(50);
});

test('another base changes the rates and the links', async ({ page, open }) => {
  await open('/?q=USD');

  const rate = rows(page)
    .filter({ has: page.locator('a[href^="/currency/usd/"]') })
    .locator('td.num')
    .first();

  await expect(rate).toHaveText(/^1$/);
  await page.locator('.strip-item', { hasText: 'IDR' }).click();
  await expect(page).toHaveURL(/base=IDR/);
  await expect(page.locator('a[href="/currency/usd/?base=IDR"]')).toBeVisible();
  await expect(head(page)).toContainText('IDR');
  await expect(rate).not.toHaveText(/^1$/);
});

test('the columns fit the screen until the reader chooses, and the choice stays', async ({ page, open }) => {
  await open('/', { width: 1024, height: 800 });
  expect(await heads(page)).toHaveLength(5);
  await toggle(page, 'Kind');
  await toggle(page, 'As of');
  await expect(head(page)).toContainText(/kind/i);
  await expect(head(page)).not.toContainText(/as of/i);
  await page.reload();
  await expect(head(page)).toContainText(/kind/i);
  await expect(head(page)).not.toContainText(/as of/i);
});

test('on a tablet the date stays under the rate when another column changes', async ({ page, open }) => {
  await open('/', { width: 768, height: 800 });
  await expect(rows(page).first().locator('td.num .sub')).toBeVisible();
  await toggle(page, 'Kind');
  await expect(head(page)).toContainText(/kind/i);
  await expect(rows(page).first().locator('td.num .sub')).toBeVisible();
  await toggle(page, 'As of');
  await expect(rows(page).first().locator('td.num .sub')).toHaveCount(0);
});

test('a list that is sorted by a hidden column says so', async ({ page, open }) => {
  await open('/?sort=start', { width: 1024, height: 800 });
  await expect(page.locator('#sort-select')).toBeVisible();
  await expect(page.locator('#sort-select')).toHaveValue('start');
  await toggle(page, 'Data range');
  await expect(page.locator('#sort-select')).toBeHidden();
  await expect(page.locator('th[aria-sort="ascending"]')).toContainText(/data range/i);
});

test('the CSV has every filtered currency, in order, with the shown columns', async ({ page, open }) => {
  await open('/?kind=fiat&base=EUR&sort=name');
  await toggle(page, 'Kind');

  const { name, fields, lines } = await downloadCsv(page);

  expect(name).toBe('fx-EUR.csv');
  expect(fields).toBe('code,name,base,rate,official,change_1y,date,start,end');
  expect(lines.length).toBeGreaterThan(100);
  expect(lines.slice(0, 50).map((line) => line.split(',')[0])).toEqual(await codes(page));
  expect(lines.find((line) => line.startsWith('EUR,'))).toContain(',EUR,1,');
});

test('a phone can download the CSV too', async ({ page, open }) => {
  await open('/?kind=metal', PHONE);
  await expect(page.locator('#columns-btn')).toBeHidden();
  expect((await downloadCsv(page)).lines).toHaveLength(2);
});

test('the Indonesian page has its own texts', async ({ page, open }) => {
  await open('/id/?kind=metal');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.locator('#count')).toHaveText('2 mata uang');
  await expect(page.locator('#columns-btn')).toHaveText('Kolom');
});
