<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { getCoreRowModel, getPaginationRowModel, getSortedRowModel, useVueTable } from '@tanstack/vue-table';
import BaseCombo from './BaseCombo.vue';
import CurrencySearch from './CurrencySearch.vue';
import CurrencyCell from './CurrencyCell.vue';
import GridIntro from './GridIntro.vue';
import GridPager from './GridPager.vue';
import SegFilter from './SegFilter.vue';
import SortButton from './SortButton.vue';
import SortPicker from './SortPicker.vue';
import Sparkline from './Sparkline.vue';
import StatStrip from './StatStrip.vue';
import UnofficialStatus from './UnofficialStatus.vue';
import { currencyIcon } from '../lib/currency-icons.js';
import { formatDate, formatRate, tightenSeparators } from '../lib/format.js';
import { intlLocale } from '../lib/i18n.js';
import { createCurrencySearch } from '../lib/search.js';
import { trendSeries } from '../lib/trend-series.js';
import { openRow, useGrid } from '../lib/use-grid.js';

const { currencies, trends, bases, labels } = defineProps({
  currencies: { type: Array, required: true },
  trends: { type: Object, required: true },
  // The currencies of the strip, each with its median change in a year.
  bases: { type: Array, required: true },
  labels: { type: Object, required: true },
});
const PAGE_SIZES = [10, 25, 50, 100];
const DEFAULT_PAGE_SIZE = 50;

const { locale } = labels;
const kinds = ['all', ...Object.keys(labels.kinds)];
const kindOptions = kinds.map((value) => ({ value, label: labels.kinds[value] ?? labels.all }));
const byCode = new Map(currencies.map((currency) => [currency.code, currency]));
const search = createCurrencySearch(currencies);
const query = ref('');
const baseCode = ref('USD');
const kind = ref('all');
const sorting = ref([]);
const pagination = ref({ pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE });
const mounted = ref(false);
const base = computed(() => byCode.get(baseCode.value));
const filtered = computed(() =>
  search(query.value)
    .filter((currency) => kind.value === 'all' || currency.kind === kind.value)
    .map((currency) => {
      const trend = trendSeries(trends, currency.code, base.value.code);

      return { ...currency, trend, change: trend?.change ?? undefined };
    }),
);

const columns = [
  { accessorKey: 'code', header: labels.columns.code },
  { accessorKey: 'name', header: labels.columns.name },
  { id: 'rate', accessorFn: (currency) => currency.latest.value, meta: { isNumber: true }, sortDescFirst: true },
  { id: 'trend', header: labels.columns.trend, enableSorting: false },
  {
    accessorKey: 'change',
    header: labels.columns.change,
    meta: { isNumber: true },
    sortDescFirst: true,
    sortUndefined: 'last',
  },
  { id: 'date', accessorFn: (currency) => currency.latest.date, header: labels.columns.date, sortDescFirst: true },
  { accessorKey: 'kind', header: labels.columns.kind },
  { accessorKey: 'start', header: labels.columns.range },
].map((column) => ({ sortDescFirst: false, ...column }));
// The first column shows the name too, so the name has no column of its own; it is there to sort by.
const COLUMN_VISIBILITY = { name: false };

const table = useVueTable({
  get data() {
    return filtered.value;
  },
  columns,
  getRowId: (currency) => currency.code,
  state: {
    columnVisibility: COLUMN_VISIBILITY,
    get sorting() {
      return sorting.value;
    },
    get pagination() {
      return pagination.value;
    },
  },
  onSortingChange: (updater) => {
    sorting.value = typeof updater === 'function' ? updater(sorting.value) : updater;
    pagination.value = { ...pagination.value, pageIndex: 0 };
  },
  onPaginationChange: (updater) => {
    pagination.value = typeof updater === 'function' ? updater(pagination.value) : updater;
  },
  enableMultiSort: false,
  autoResetPageIndex: false,
  getCoreRowModel: getCoreRowModel(),
  getSortedRowModel: getSortedRowModel(),
  getPaginationRowModel: getPaginationRowModel(),
});

const percent = new Intl.NumberFormat(intlLocale(locale), {
  style: 'percent',
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});
const shortRate = new Intl.NumberFormat(intlLocale(locale), { notation: 'scientific', maximumSignificantDigits: 6 });
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');

// A change that shows as 0% has no color.
const changeClass = (change) => (!(Math.abs(change) >= 0.0005) ? '' : change > 0 ? 'up' : 'down');
const changeText = (change) => (Number.isFinite(change) ? percent.format(change).replace('-', '−') : '—');
const headerText = (column) =>
  column.id === 'rate' ? fill(labels.columns.rate, { base: base.value.code }) : column.columnDef.header;
const sortOptions = computed(() => [
  { id: '', label: labels.sortDefault },
  ...table
    .getAllLeafColumns()
    .filter((column) => column.getCanSort())
    .map((column) => ({ id: column.id, label: headerText(column) })),
]);
// The first column sorts by its code and by its name.
function ariaSort(column) {
  const [sort] = sorting.value;
  const ids = column.id === 'code' ? ['code', 'name'] : [column.id];

  return ids.includes(sort?.id) ? (sort.desc ? 'descending' : 'ascending') : undefined;
}
const strip = bases.map(({ code, median, count }) => {
  const { name } = byCode.get(code);

  return {
    key: code,
    name: code,
    title: `${code} · ${name}`,
    image: currencyIcon(code),
    detail: name,
    figure: changeText(median),
    figureClass: changeClass(median),
    figureNote: labels.baseMedian,
    figureTitle: fill(labels.baseMedianTitle, { base: code, count }),
  };
});
const baseNote = computed(() => {
  const note = fill(labels.baseNote, {
    base: `${base.value.code} (${base.value.name})`,
    date: formatDate(base.value.latest.date, locale),
  });

  return base.value.official ? note : `${note} · ${labels.unofficial}`;
});
const countLabel = computed(() =>
  filtered.value.length === 1 ? labels.rowsShownOne : fill(labels.rowsShown, { count: filtered.value.length }),
);
const root = ref(null);
const { showTop } = useGrid(root, () => [query.value, kind.value, sorting.value]);

const isSorted = (id) => sorting.value[0]?.id === id;

const rows = computed(() =>
  table.getRowModel().rows.map(({ original: currency }) => {
    const rate = formatRate(currency.latest.value / base.value.latest.value, locale);
    const { trend } = currency;
    const date = formatDate(currency.latest.date, locale);
    const isRetired = currency.kind === 'retired';

    return {
      currency,
      rate,
      cellRate: tightenSeparators(
        rate.length > 13 ? shortRate.format(currency.latest.value / base.value.latest.value) : rate,
      ),
      change: tightenSeparators(changeText(currency.change)),
      changeClass: changeClass(currency.change),
      isUnofficial: !currency.official || !base.value.official,
      date: isRetired ? fill(labels.lastValueOn, { date }) : date,
      dateHint: isRetired ? fill(labels.retiredHint, { date }) : undefined,
      trend: trend?.values,
      trendLabel: trend
        ? fill(labels.trend, {
            code: currency.code,
            base: base.value.code,
            change: changeText(trend.change),
            start: formatDate(trend.firstDate, locale),
            end: formatDate(trend.lastDate, locale),
          })
        : labels.trendUnavailable,
      range: currency.start ? `${currency.start.slice(0, 4)} – ${currency.end.slice(0, 4)}` : '–',
      rangeHint: currency.start
        ? `${formatDate(currency.start, locale)} – ${formatDate(currency.end, locale)}`
        : undefined,
    };
  }),
);

function currencyHref(code) {
  const href = `${labels.hrefBase}${code.toLowerCase()}/`;

  return base.value.code === 'USD' ? href : `${href}?base=${base.value.code}`;
}

function reset() {
  query.value = '';
  kind.value = 'all';
}

function restoreUrl() {
  const params = new URLSearchParams(location.search);
  const requestedBase = (params.get('base') ?? '').toUpperCase();
  const sort = columns.find(
    (column) => column.enableSorting !== false && (column.id ?? column.accessorKey) === params.get('sort'),
  );
  const size = Number(params.get('size'));
  const page = Number(params.get('page'));

  query.value = params.get('q') ?? '';
  kind.value = kinds.includes(params.get('kind')) ? params.get('kind') : 'all';
  baseCode.value = byCode.has(requestedBase) ? requestedBase : 'USD';
  sorting.value = sort ? [{ id: sort.id ?? sort.accessorKey, desc: params.get('direction') === 'desc' }] : [];

  const pageSize = PAGE_SIZES.includes(size) ? size : DEFAULT_PAGE_SIZE;
  const lastPage = Math.max(1, Math.ceil(filtered.value.length / pageSize));

  pagination.value = {
    pageSize,
    pageIndex: Number.isSafeInteger(page) && page > 0 ? Math.min(page, lastPage) - 1 : 0,
  };
}

function saveUrl() {
  if (!mounted.value) {
    return;
  }

  const { pageIndex, pageSize } = pagination.value;
  const [sort] = sorting.value;
  const url = new URL(location.href);
  const values = {
    q: query.value,
    kind: kind.value === 'all' ? '' : kind.value,
    base: baseCode.value === 'USD' ? '' : baseCode.value,
    sort: sort?.id,
    direction: sort?.desc ? 'desc' : '',
    size: pageSize === DEFAULT_PAGE_SIZE ? '' : String(pageSize),
    page: pageIndex === 0 ? '' : String(pageIndex + 1),
  };

  for (const [key, value] of Object.entries(values)) {
    if (value) {
      url.searchParams.set(key, value);
    } else {
      url.searchParams.delete(key);
    }
  }

  history.replaceState(history.state, '', url);
}

// Runs at once, so that a page number from the address, which is set after the filters, is not lost.
watch(
  [query, kind],
  () => {
    pagination.value = { ...pagination.value, pageIndex: 0 };
  },
  { flush: 'sync' },
);
watch([query, kind, baseCode, sorting, pagination], saveUrl);

onMounted(() => {
  restoreUrl();
  mounted.value = true;
  window.addEventListener('popstate', restoreUrl);
});
onUnmounted(() => window.removeEventListener('popstate', restoreUrl));
</script>

<template>
  <section ref="root" class="grid-explorer" :aria-label="labels.search">
    <GridIntro :facts="labels.facts" :download-href="labels.downloadHref" :download-label="labels.downloadAll">
      <CurrencySearch v-model="query" :currencies="filtered" :labels="labels" />
    </GridIntro>
    <StatStrip v-model="baseCode" :items="strip" :label="labels.base" :note="baseNote" keep-note />
    <div class="grid-body">
      <div class="toolbar">
        <span id="count" class="result-count" aria-live="polite">{{ countLabel }}</span>
        <SegFilter v-model="kind" :options="kindOptions" :label="labels.kind" />
        <BaseCombo v-model="baseCode" class="toolbar-item" :currencies="currencies" :labels="labels" />
        <SortPicker :table="table" :options="sortOptions" :labels="labels" />
      </div>
      <div class="table-scroll">
        <table class="tbl">
          <caption class="visually-hidden">
            {{ fill(labels.caption, { base: base.code }) }}
          </caption>
          <thead>
            <tr>
              <th
                v-for="column in table.getVisibleLeafColumns()"
                :key="column.id"
                scope="col"
                :class="{
                  'c-main': column.id === 'code',
                  num: column.columnDef.meta?.isNumber,
                  'wide-only': ['kind', 'start'].includes(column.id),
                  'date-column': column.id === 'date',
                }"
                :aria-sort="ariaSort(column)"
              >
                <div v-if="column.id === 'code'" class="sort-pair-group">
                  <SortButton v-for="id in ['code', 'name']" :key="id" :column="table.getColumn(id)">{{
                    labels.columns[id]
                  }}</SortButton>
                </div>
                <SortButton v-else-if="column.getCanSort()" :column="column">{{ headerText(column) }}</SortButton>
                <template v-else>{{ column.columnDef.header }}</template>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="row.currency.code"
              :data-href="currencyHref(row.currency.code)"
              @click="openRow($event, currencyHref(row.currency.code))"
            >
              <td class="c-main">
                <CurrencyCell :row="row" :href="currencyHref(row.currency.code)" :labels="labels" />
              </td>
              <td :class="['num', { 'is-sorted': isSorted('rate') }]" :title="row.rate">
                <UnofficialStatus v-if="row.isUnofficial" :label="labels.unofficial" :hint="labels.unofficialHint" />
                <span v-html="row.cellRate"></span>
                <div class="sub rate-date">{{ row.date }}</div>
              </td>
              <td><Sparkline :series="row.trend" :label="row.trendLabel" :title="row.trendLabel" /></td>
              <td :class="['num', row.changeClass, { 'is-sorted': isSorted('change') }]" v-html="row.change"></td>
              <td :class="['date-column', { 'is-sorted': isSorted('date') }]" :title="row.dateHint">{{ row.date }}</td>
              <td class="wide-only">
                <span class="tag tag-type" :class="`type-${labels.kindTones[row.currency.kind]}`">{{
                  labels.kinds[row.currency.kind]
                }}</span>
              </td>
              <td :class="['tnum wide-only', { 'is-sorted': isSorted('start') }]" :title="row.rangeHint">
                {{ row.range }}
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td :colspan="table.getVisibleLeafColumns().length" class="empty">
                {{ labels.empty }}
                <button class="btn" type="button" @click="reset">{{ labels.reset }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <GridPager :table="table" :count="countLabel" :labels="labels" @turn="showTop" />
    <p class="muted small">
      {{ labels.rateNote }} <UnofficialStatus legend /> {{ labels.unofficial }}: {{ labels.unofficialHint }}
    </p>
  </section>
</template>

<style scoped>
.toolbar .toolbar-item {
  margin-left: auto;
}
@media (min-width: 960px) {
  .rate-date {
    display: none;
  }
}
@media (max-width: 959px) {
  .date-column {
    display: none;
  }
}
@media (max-width: 1179px) {
  .wide-only {
    display: none;
  }
  /* Some columns are hidden, so the select is there to sort by them. */
  .toolbar :deep(.sort-picker) {
    display: flex;
  }
}
@media (max-width: 719px) {
  .toolbar .toolbar-item {
    flex: 1 1 100%;
    margin-left: 0;
  }
}
</style>
