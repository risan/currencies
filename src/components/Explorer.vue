<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { PopoverContent, PopoverPortal, PopoverRoot, PopoverTrigger } from 'reka-ui';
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
import { OPTIONAL_COLUMNS, columnsForWidth, currenciesToCsv, parseColumns } from '../lib/columns.js';
import { currencyIcon } from '../lib/currency-icons.js';
import { formatDate, formatRate, tightenSeparators } from '../lib/format.js';
import { intlLocale } from '../lib/i18n.js';
import { icon } from '../lib/icons.js';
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
// On a slow phone, a reader can type before Vue starts, which then empties the box.
const typed = import.meta.env.SSR ? '' : (document.querySelector('#q')?.value ?? '');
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
const STORAGE_KEY = 'explorer-columns';
// The first HTML has every column; until the page knows its width, the styles hide the ones that do not fit.
const width = ref(Infinity);
const ownColumns = ref(null);
const shownColumns = computed(() => ownColumns.value ?? columnsForWidth(width.value));
const isShown = (id) => shownColumns.value.includes(id);
// The first column shows the name too, so the name has no column of its own; it is there to sort by.
const columnVisibility = computed(() => ({
  name: false,
  ...Object.fromEntries(OPTIONAL_COLUMNS.map((id) => [id, isShown(id)])),
}));

const table = useVueTable({
  get data() {
    return filtered.value;
  },
  columns,
  getRowId: (currency) => currency.code,
  state: {
    get columnVisibility() {
      return columnVisibility.value;
    },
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
// Without room for its own column, the date shows under the rate.
const isDateUnderRate = computed(() => !isShown('date') && !columnsForWidth(width.value).includes('date'));
// A link, or a change of the width, can leave the list sorted by a column that does not show.
const isSortHidden = computed(() => {
  const [sort] = sorting.value;

  return OPTIONAL_COLUMNS.includes(sort?.id) && !isShown(sort.id);
});
const columnOptions = computed(() =>
  OPTIONAL_COLUMNS.map((id) => ({ id, label: labels.columnOptions[id], isShown: isShown(id) })),
);

function toggleColumn(id) {
  ownColumns.value = OPTIONAL_COLUMNS.filter((other) => (other === id ? !isShown(id) : isShown(other)));

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ownColumns.value));
  } catch {
    // Keep the choice in memory when storage is disabled.
  }
}

function readOwnColumns() {
  try {
    ownColumns.value = parseColumns(localStorage.getItem(STORAGE_KEY));
  } catch {
    // Storage may be disabled.
  }
}

function followWidth() {
  width.value = window.innerWidth;
}

function exportCsv() {
  const list = table.getPrePaginationRowModel().rows.map((row) => row.original);
  const file = new Blob([currenciesToCsv(list, base.value, shownColumns.value)], { type: 'text/csv;charset=utf-8' });
  const link = document.createElement('a');

  link.href = URL.createObjectURL(file);
  link.download = `fx-${base.value.code}.csv`;
  link.click();
  // Safari reads the file only after its own question to the reader.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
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

  // A browser can restore the same words after a reload, and then the page number must stay.
  if (typed) {
    query.value = typed;
  }

  readOwnColumns();
  followWidth();
  mounted.value = true;
  window.addEventListener('popstate', restoreUrl);
  window.addEventListener('resize', followWidth);
});
onUnmounted(() => {
  window.removeEventListener('popstate', restoreUrl);
  window.removeEventListener('resize', followWidth);
});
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
        <SortPicker :class="{ 'is-needed': isSortHidden }" :table="table" :options="sortOptions" :labels="labels" />
        <div class="toolbar-actions">
          <PopoverRoot>
            <PopoverTrigger id="columns-btn" class="btn btn-columns"
              ><span v-html="icon('columns-3', { size: 14 })"></span>{{ labels.chooseColumns }}</PopoverTrigger
            >
            <PopoverPortal>
              <PopoverContent
                class="columns-pop columns-short"
                align="end"
                :side-offset="6"
                :collision-padding="10"
                :aria-label="labels.chooseColumns"
              >
                <label v-for="option in columnOptions" :key="option.id" class="flex items-center gap-2">
                  <input type="checkbox" :checked="option.isShown" @change="toggleColumn(option.id)" />
                  {{ option.label }}
                </label>
              </PopoverContent>
            </PopoverPortal>
          </PopoverRoot>
          <button
            id="export"
            class="btn"
            type="button"
            data-pagepulse-click="Download data"
            :title="labels.csvTitle"
            :aria-label="labels.csvTitle"
            :disabled="!filtered.length"
            @click="exportCsv"
          >
            <span v-html="icon('download', { size: 14 })"></span><span class="btn-label">CSV</span>
          </button>
        </div>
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
                  'wide-only': !mounted && ['kind', 'start'].includes(column.id),
                  'date-column': !mounted && column.id === 'date',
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
                <CurrencyCell
                  :row="row"
                  :href="currencyHref(row.currency.code)"
                  :labels="labels"
                  :kind-tag="!mounted ? 'auto' : isShown('kind') ? 'card' : 'always'"
                />
              </td>
              <td :class="['num', { 'is-sorted': isSorted('rate') }]" :title="row.rate">
                <UnofficialStatus v-if="row.isUnofficial" :label="labels.unofficial" :hint="labels.unofficialHint" />
                <span v-html="row.cellRate"></span>
                <div v-if="!mounted || isDateUnderRate" :class="['sub', { 'rate-date': !mounted }]">
                  {{ row.date }}
                </div>
              </td>
              <td v-if="isShown('trend')">
                <Sparkline :series="row.trend" :label="row.trendLabel" :title="row.trendLabel" />
              </td>
              <td
                v-if="isShown('change')"
                :class="['num', row.changeClass, { 'is-sorted': isSorted('change') }]"
                v-html="row.change"
              ></td>
              <td
                v-if="isShown('date')"
                :class="{ 'date-column': !mounted, 'is-sorted': isSorted('date') }"
                :title="row.dateHint"
              >
                {{ row.date }}
              </td>
              <td v-if="isShown('kind')" :class="{ 'wide-only': !mounted }">
                <span class="tag tag-type" :class="`type-${labels.kindTones[row.currency.kind]}`">{{
                  labels.kinds[row.currency.kind]
                }}</span>
              </td>
              <td
                v-if="isShown('start')"
                :class="['tnum', { 'wide-only': !mounted, 'is-sorted': isSorted('start') }]"
                :title="row.rangeHint"
              >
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
.is-needed {
  display: flex;
}
/* Only for the first HTML; later the script knows the width. The widths are the ones of columns.js. */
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
}
@media (max-width: 719px) {
  .toolbar .toolbar-item {
    flex: 1 1 100%;
  }
}
</style>

<style>
/* The menu renders outside this component. */
.columns-pop.columns-short {
  width: 220px;
}
</style>
