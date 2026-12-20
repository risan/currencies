// Runs both at build time and in the browser, so it must not import Node modules.
export const DEFAULT_LOCALE = 'en';
export const LOCALES = ['en', 'id'];

const INTL_LOCALES = { en: 'en-US', id: 'id-ID' };

export const intlLocale = (locale) => INTL_LOCALES[locale] ?? INTL_LOCALES[DEFAULT_LOCALE];

// The pages of this site. JSON, CSV, and zip files are the same in every language, so their paths stay as they are.
const PAGE_HREF = /^\/(?:[?#].*)?$|^\/(?:currency|api|download|sources)\/[^.?#]*(?:[?#].*)?$/;

export function localizeHref(href, locale) {
  if (locale === DEFAULT_LOCALE || !PAGE_HREF.test(href)) {
    return href;
  }

  return `/${locale}${href}`;
}

// The static paths of a page in every language, for the `[...lang]` route: no prefix for the default language.
export function localePaths(paramsList = [{}]) {
  return LOCALES.flatMap((locale) => paramsList.map((params) => ({ params: { lang: locale === DEFAULT_LOCALE ? undefined : locale, ...params } })));
}

// The path of a page without its language prefix: /id/currency/gbp/ and /currency/gbp/ are the same page.
export function unlocalizedPath(pathname) {
  const stripped = pathname.replace(/^\/id(?=\/|$)/, '');

  return stripped === '' ? '/' : stripped;
}

const STRINGS = {
  en: {
    site_name: 'Currencies',
    site_description: 'Open dataset, static API, and explorer for the exchange rates of every currency in the world, from the oldest data available to today.',
    skip_to_content: 'Skip to content',
    nav_main: 'Main',
    nav_currencies: 'Currencies',
    nav_download: 'Download',
    nav_api: 'API',
    nav_sources: 'Sources',
    language_label: 'Language',
    theme_label: 'Theme: {mode}',
    theme_system: 'System',
    theme_light: 'Light',
    theme_dark: 'Dark',
    footer_credit: 'Rates come from the sources listed on {sources}.',
    footer_sources_link: 'the sources page',
    footer_disclaimer: 'Not financial advice. Check a rate with your bank or broker before you trade.',
    footer_market_note: 'Where no official daily source exists, unofficial market values fill the gaps; they are labeled "unofficial" wherever they appear.',
    footer_source_code: 'Source code',
    home_title: 'Exchange rates of every currency',
    home_lede: 'Open data from the oldest observation to today: national currencies, retired currencies, the IMF SDR, precious metals, and crypto. Pick any base currency.',
    search_label: 'Search currencies',
    search_placeholder: 'Search by code or name, for example IDR or franc',
    kind_label: 'Kind',
    kind_all: 'All',
    kind_fiat: 'Fiat',
    kind_retired: 'Retired',
    kind_sdr: 'SDR',
    kind_metal: 'Metal',
    kind_crypto: 'Crypto',
    base_label: 'Base currency',
    col_code: 'Code',
    col_name: 'Name',
    col_kind: 'Kind',
    col_rate: 'Latest rate',
    col_rate_per: 'Latest rate per 1 {base}',
    col_range: 'Data range',
    col_date: 'Date',
    col_value: 'Value (per 1 USD)',
    col_source: 'Source',
    unofficial: 'unofficial',
    unofficial_hint: 'The latest value comes from a free market aggregator, not an official source.',
    last_value_on: 'last {date}',
    retired_rate_hint: "Last recorded value on {date}; compared against the base currency's latest value.",
    count_shown: '{shown} of {total} currencies',
    list_empty: 'No currency matches your search.',
    rate_note: 'Each row shows how many units of the currency one unit of the base buys, from its latest value. Dates can differ between currencies.',
    rate_per: '{code} per 1 {base}',
    currency_title: '{code}: {name}',
    currency_description: 'History of the {name} ({code}) exchange rate against any currency, from {start} to {end}.',
    frequency_label: 'Frequency',
    freq_daily: 'Daily',
    freq_weekly: 'Weekly',
    freq_monthly: 'Monthly',
    data_range: 'Data range',
    latest_value: 'Latest value',
    as_of: 'as of {date}',
    range_label: 'Range',
    range_max: 'Max',
    chart_label: 'Exchange rate chart',
    chart_loading: 'Loading chart…',
    chart_empty: 'No dates in common between {code} and {base}.',
    chart_error: 'The chart could not be loaded.',
    chart_note: 'Dates before the daily series begin are monthly averages. A pair drawn from a monthly series has one point per month.',
    recent_rows: 'Last 30 rows',
    recent_note: 'Values are units of {code} per 1 USD, as stored in the dataset.',
    downloads: 'Download',
    download_csv: 'CSV',
    download_json: 'JSON',
    download_all: 'All rates (zip)',
    back_to_list: 'All currencies',
    usd_note: 'USD is the base of the dataset: its value is always 1 and it has no file of its own.',
    api_title: 'API',
    api_lede: 'Static JSON and CSV files, rebuilt after every data update. No key, no login, open CORS.',
    api_endpoints: 'Endpoints',
    api_endpoint: 'Endpoint',
    api_description: 'Description',
    api_currencies: 'The list of currencies with kind, date range, frequency, sources, and the latest value.',
    api_sources: 'Every source with its link, whether it is official, and its frequency.',
    api_rates: 'The full history of one currency: sources and compact rows [date, value, sourceIndex], oldest first. Values are units of the code per 1 USD.',
    api_csv: 'The same history as CSV with the header date,value,source.',
    api_zip: 'All data files in one zip, or a numbered set when one zip would be too large.',
    api_conventions: 'Conventions',
    api_conv_base: 'Every value is units of the currency per 1 USD. USD itself has no file and is always 1.',
    api_conv_cross: 'A cross rate is value(quote) divided by value(base), on a date both currencies have.',
    api_conv_dates: 'Dates are ISO YYYY-MM-DD. Older dates are monthly averages dated the first of the month (sources bis-monthly, imf-monthly, worldbank-monthly); later dates are daily.',
    api_conv_source: 'sourceIndex points into the sources array of the same file. The sources market and yahoo are unofficial.',
    api_example: 'Example',
    api_cross_example: 'Computing the rate of JPY per 1 EUR in JavaScript',
    sources_title: 'Sources',
    sources_lede: 'Every value in this dataset names the source it came from. Official sources win on any date where they have a value.',
    col_source_name: 'Source',
    col_status: 'Status',
    col_frequency: 'Frequency',
    official: 'official',
    sources_note: 'The market and yahoo sources are unofficial (a free community aggregator and Yahoo Finance futures). They fill gaps where no official daily source exists and are labeled "unofficial" wherever their values are shown.',
    download_title: 'Download',
    download_lede: 'The whole dataset as zip archives, or read the raw files from the repository under data/.',
    download_archive: 'Archive',
    download_size: 'Size',
    download_contents: 'Contents',
    download_contents_text: '{count} currencies ({first} to {last}) plus currencies.json and sources.json',
    not_found_title: 'Page not found',
    not_found_text: 'This page does not exist. Try the list of currencies.',
  },
  id: {
    site_name: 'Currencies',
    site_description: 'Dataset terbuka, API statis, dan penjelajah kurs semua mata uang di dunia, dari data tertua sampai hari ini.',
    skip_to_content: 'Lewati ke konten',
    nav_main: 'Utama',
    nav_currencies: 'Mata uang',
    nav_download: 'Unduh',
    nav_api: 'API',
    nav_sources: 'Sumber',
    language_label: 'Bahasa',
    theme_label: 'Tema: {mode}',
    theme_system: 'Sistem',
    theme_light: 'Terang',
    theme_dark: 'Gelap',
    footer_credit: 'Kurs berasal dari sumber yang tercantum di {sources}.',
    footer_sources_link: 'halaman sumber',
    footer_disclaimer: 'Bukan nasihat keuangan. Periksa kurs di bank atau pialang Anda sebelum bertransaksi.',
    footer_market_note: 'Jika tidak ada sumber harian resmi, nilai pasar tidak resmi mengisi kekosongan; nilai itu diberi label "tidak resmi" di mana pun ditampilkan.',
    footer_source_code: 'Kode sumber',
    home_title: 'Kurs semua mata uang',
    home_lede: 'Data terbuka dari pengamatan tertua sampai hari ini: mata uang nasional, mata uang yang sudah tidak dipakai, SDR IMF, logam mulia, dan kripto. Pilih mata uang dasar apa pun.',
    search_label: 'Cari mata uang',
    search_placeholder: 'Cari dengan kode atau nama, misalnya IDR atau franc',
    kind_label: 'Jenis',
    kind_all: 'Semua',
    kind_fiat: 'Fiat',
    kind_retired: 'Tidak berlaku',
    kind_sdr: 'SDR',
    kind_metal: 'Logam',
    kind_crypto: 'Kripto',
    base_label: 'Mata uang dasar',
    col_code: 'Kode',
    col_name: 'Nama',
    col_kind: 'Jenis',
    col_rate: 'Kurs terbaru',
    col_rate_per: 'Kurs terbaru per 1 {base}',
    col_range: 'Rentang data',
    col_date: 'Tanggal',
    col_value: 'Nilai (per 1 USD)',
    col_source: 'Sumber',
    unofficial: 'tidak resmi',
    unofficial_hint: 'Nilai terbaru berasal dari agregator pasar gratis, bukan sumber resmi.',
    last_value_on: 'terakhir {date}',
    retired_rate_hint: 'Nilai terakhir tercatat pada {date}; dibandingkan dengan nilai terbaru mata uang dasar.',
    count_shown: '{shown} dari {total} mata uang',
    list_empty: 'Tidak ada mata uang yang cocok dengan pencarian Anda.',
    rate_note: 'Setiap baris menunjukkan berapa unit mata uang itu yang didapat dari satu unit mata uang dasar, menurut nilai terbarunya. Tanggalnya bisa berbeda antar mata uang.',
    rate_per: '{code} per 1 {base}',
    currency_title: '{code}: {name}',
    currency_description: 'Riwayat kurs {name} ({code}) terhadap mata uang apa pun, dari {start} sampai {end}.',
    frequency_label: 'Frekuensi',
    freq_daily: 'Harian',
    freq_weekly: 'Mingguan',
    freq_monthly: 'Bulanan',
    data_range: 'Rentang data',
    latest_value: 'Nilai terbaru',
    as_of: 'per {date}',
    range_label: 'Rentang',
    range_max: 'Maks',
    chart_label: 'Grafik kurs',
    chart_loading: 'Memuat grafik…',
    chart_empty: 'Tidak ada tanggal yang sama antara {code} dan {base}.',
    chart_error: 'Grafik tidak dapat dimuat.',
    chart_note: 'Tanggal sebelum seri harian dimulai adalah rata-rata bulanan. Pasangan dari seri bulanan hanya punya satu titik per bulan.',
    recent_rows: '30 baris terakhir',
    recent_note: 'Nilai dalam unit {code} per 1 USD, seperti tersimpan di dataset.',
    downloads: 'Unduh',
    download_csv: 'CSV',
    download_json: 'JSON',
    download_all: 'Semua kurs (zip)',
    back_to_list: 'Semua mata uang',
    usd_note: 'USD adalah dasar dataset: nilainya selalu 1 dan tidak punya berkas sendiri.',
    api_title: 'API',
    api_lede: 'Berkas JSON dan CSV statis, dibangun ulang setiap data diperbarui. Tanpa kunci, tanpa login, CORS terbuka.',
    api_endpoints: 'Endpoint',
    api_endpoint: 'Endpoint',
    api_description: 'Keterangan',
    api_currencies: 'Daftar mata uang dengan jenis, rentang tanggal, frekuensi, sumber, dan nilai terbaru.',
    api_sources: 'Setiap sumber dengan tautan, status resmi atau tidak, dan frekuensinya.',
    api_rates: 'Riwayat lengkap satu mata uang: sumber dan baris ringkas [tanggal, nilai, indeksSumber], dari yang tertua. Nilai dalam unit kode per 1 USD.',
    api_csv: 'Riwayat yang sama sebagai CSV dengan header date,value,source.',
    api_zip: 'Semua berkas data dalam satu zip, atau satu set bernomor bila satu zip terlalu besar.',
    api_conventions: 'Konvensi',
    api_conv_base: 'Setiap nilai adalah unit mata uang per 1 USD. USD sendiri tidak punya berkas dan selalu bernilai 1.',
    api_conv_cross: 'Kurs silang adalah nilai(kuotasi) dibagi nilai(dasar), pada tanggal yang dimiliki kedua mata uang.',
    api_conv_dates: 'Tanggal berformat ISO YYYY-MM-DD. Tanggal lama adalah rata-rata bulanan bertanggal awal bulan (sumber bis-monthly, imf-monthly, worldbank-monthly); tanggal berikutnya harian.',
    api_conv_source: 'indeksSumber menunjuk ke larik sources di berkas yang sama. Sumber market dan yahoo tidak resmi.',
    api_example: 'Contoh',
    api_cross_example: 'Menghitung kurs JPY per 1 EUR dengan JavaScript',
    sources_title: 'Sumber',
    sources_lede: 'Setiap nilai di dataset ini menyebut sumbernya. Sumber resmi menang pada tanggal yang punya nilai dari sumber resmi.',
    col_source_name: 'Sumber',
    col_status: 'Status',
    col_frequency: 'Frekuensi',
    official: 'resmi',
    sources_note: 'Sumber market dan yahoo tidak resmi (agregator komunitas gratis dan kontrak berjangka Yahoo Finance). Keduanya mengisi kekosongan saat tidak ada sumber harian resmi dan diberi label "tidak resmi" di mana pun nilainya ditampilkan.',
    download_title: 'Unduh',
    download_lede: 'Seluruh dataset sebagai arsip zip, atau baca berkas mentah dari repositori di folder data/.',
    download_archive: 'Arsip',
    download_size: 'Ukuran',
    download_contents: 'Isi',
    download_contents_text: '{count} mata uang ({first} sampai {last}) ditambah currencies.json dan sources.json',
    not_found_title: 'Halaman tidak ditemukan',
    not_found_text: 'Halaman ini tidak ada. Coba daftar mata uang.',
  },
};

// A string with {name} placeholders filled from params.
export function translate(locale, key, params = {}) {
  const template = STRINGS[locale]?.[key] ?? STRINGS[DEFAULT_LOCALE][key];

  if (template === undefined) {
    throw new Error(`Missing string: ${key}`);
  }

  return template.replace(/\{(\w+)\}/g, (_, name) => String(params[name] ?? ''));
}

export function translator(locale) {
  return (key, params) => translate(locale, key, params);
}

export const STRING_KEYS = Object.keys(STRINGS[DEFAULT_LOCALE]);
export const STRING_KEYS_BY_LOCALE = Object.fromEntries(LOCALES.map((locale) => [locale, Object.keys(STRINGS[locale])]));
