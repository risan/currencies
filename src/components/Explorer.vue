<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { getCoreRowModel, getPaginationRowModel, getSortedRowModel, useVueTable } from '@tanstack/vue-table';
import BaseCombo from './BaseCombo.vue';
import CurrencySearch from './CurrencySearch.vue';
import GridPager from './GridPager.vue';
import GridSelect from './GridSelect.vue';
import SortButton from './SortButton.vue';
import Sparkline from './Sparkline.vue';
import UnofficialStatus from './UnofficialStatus.vue';
import { currencyIcon } from '../lib/currency-icons.js';
import { formatDate, formatRate } from '../lib/format.js';
import { intlLocale } from '../lib/i18n.js';
import { createCurrencySearch } from '../lib/search.js';
import { trendSeries } from '../lib/trend-series.js';

const { currencies, trends, labels } = defineProps({
  currencies: { type: Array, required: true },
  trends: { type: Object, required: true },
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
  search(query.value).filter((currency) => kind.value === 'all' || currency.kind === kind.value),
);

const columns = [
  { accessorKey: 'code', header: labels.columns.code },
  { accessorKey: 'name', header: labels.columns.name },
  { id: 'rate', accessorFn: (currency) => currency.latest.value, meta: { isNumber: true }, sortDescFirst: true },
  { id: 'trend', header: labels.columns.trend, meta: { isNumber: true }, enableSorting: false },
  { id: 'date', accessorFn: (currency) => currency.latest.date, header: labels.columns.date, sortDescFirst: true },
  { accessorKey: 'kind', header: labels.columns.kind },
  { accessorKey: 'start', header: labels.columns.range },
].map((column) => ({ sortDescFirst: false, ...column }));

const table = useVueTable({
  get data() {
    return filtered.value;
  },
  columns,
  getRowId: (currency) => currency.code,
  state: {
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

const rows = computed(() =>
  table.getRowModel().rows.map(({ original: currency }) => {
    const rate = formatRate(currency.latest.value / base.value.latest.value, locale);
    const trend = trendSeries(trends, currency.code, base.value.code);
    const date = formatDate(currency.latest.date, locale);
    const isRetired = currency.kind === 'retired';

    return {
      currency,
      rate,
      cellRate: rate.length > 13 ? shortRate.format(currency.latest.value / base.value.latest.value) : rate,
      isUnofficial: !currency.official || !base.value.official,
      date: isRetired ? fill(labels.lastValueOn, { date }) : date,
      dateHint: isRetired ? fill(labels.retiredHint, { date }) : undefined,
      trend: trend?.values,
      trendLabel: trend
        ? fill(labels.trend, {
            code: currency.code,
            base: base.value.code,
            change: percent.format(trend.change),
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
  <section class="grid-explorer" :aria-label="labels.search">
    <div class="toolbar flex flex-wrap items-center gap-2">
      <div class="search">
        <CurrencySearch v-model="query" :currencies="filtered" :labels="labels" />
      </div>
      <BaseCombo v-model="baseCode" :currencies="currencies" :labels="labels" />
      <GridSelect id="kind" v-model="kind" :label="labels.kind" :options="kindOptions" />
    </div>
    <p v-if="base.code !== 'USD'" class="base-date muted small" aria-live="polite">
      {{ base.code }} · {{ fill(labels.asOf, { date: formatDate(base.latest.date, locale) }) }}
      <UnofficialStatus v-if="!base.official" :label="labels.unofficial" :hint="labels.unofficialHint" />
    </p>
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
              :class="{ num: column.columnDef.meta?.isNumber }"
              :aria-sort="
                column.getIsSorted() ? (column.getIsSorted() === 'asc' ? 'ascending' : 'descending') : undefined
              "
            >
              <SortButton v-if="column.getCanSort()" :column="column">{{
                column.id === 'rate' ? fill(labels.columns.rate, { base: base.code }) : column.columnDef.header
              }}</SortButton>
              <template v-else>{{ column.columnDef.header }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.currency.code">
            <td class="code">
              <a class="flex items-center gap-2 mono" :href="currencyHref(row.currency.code)">
                <img :src="currencyIcon(row.currency.code)" alt="" width="20" height="20" loading="lazy" />
                {{ row.currency.code }}
              </a>
            </td>
            <td class="name">
              <span :title="row.currency.name">{{ row.currency.name }}</span>
            </td>
            <td class="num mono" :title="row.rate">
              <UnofficialStatus v-if="row.isUnofficial" :label="labels.unofficial" :hint="labels.unofficialHint" />
              {{ row.cellRate }}
            </td>
            <td class="num"><Sparkline :series="row.trend" :label="row.trendLabel" :title="row.trendLabel" /></td>
            <td :title="row.dateHint">{{ row.date }}</td>
            <td>
              <span class="tag tag-type" :class="`type-${labels.kindTones[row.currency.kind]}`">{{
                labels.kinds[row.currency.kind]
              }}</span>
            </td>
            <td class="tnum" :title="row.rangeHint">{{ row.range }}</td>
          </tr>
          <tr v-if="!rows.length">
            <td :colspan="columns.length" class="empty">
              {{ labels.empty }}
              <button class="btn" type="button" @click="reset">{{ labels.reset }}</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <GridPager
      :table="table"
      :count="filtered.length === 1 ? labels.rowsShownOne : fill(labels.rowsShown, { count: filtered.length })"
      :labels="labels"
    />
    <p class="muted small">
      {{ labels.rateNote }} <UnofficialStatus legend /> {{ labels.unofficial }}: {{ labels.unofficialHint }}
    </p>
  </section>
</template>

<style scoped>
.base-date {
  margin-bottom: 12px;
}
.tbl td.code,
.tbl th:first-child {
  position: sticky;
  left: 0;
  z-index: 1;
  border-right: 1px solid var(--rule);
}
.tbl td.code {
  background: var(--surface);
}
.tbl tr:hover td.code {
  background: var(--panel);
}
.tbl td.code img {
  flex: none;
  object-fit: contain;
}
.tbl td.name span {
  display: block;
  max-width: clamp(10rem, 24vw, 26rem);
  overflow: hidden;
  text-overflow: ellipsis;
}
@media (max-width: 719px) {
  .toolbar {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }
  .toolbar :deep(.grid-select__trigger) {
    flex: 1;
  }
  .tbl td.name span {
    max-width: 6.5rem;
  }
}
</style>
