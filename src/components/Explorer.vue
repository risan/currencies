<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { getCoreRowModel, getPaginationRowModel, getSortedRowModel, useVueTable } from '@tanstack/vue-table';
import CurrencyCombobox from './CurrencyCombobox.vue';
import GridSelect from './GridSelect.vue';
import Trend from './Trend.vue';
import UnofficialStatus from './UnofficialStatus.vue';
import { formatDate, formatRate } from '../lib/format.js';
import { intlLocale, localizeHref, translator } from '../lib/i18n.js';
import { currencyIcon } from '../lib/icons.js';
import { searchCurrencies } from '../lib/search.js';

const props = defineProps({
  currencies: { type: Array, required: true },
  trends: { type: Object, required: true },
  locale: { type: String, default: 'en' },
});
const t = translator(props.locale);
const kinds = ['all', 'fiat', 'retired', 'sdr', 'metal', 'crypto'];
const pageSizeOptions = [10, 25, 50, 100].map((size) => ({ value: String(size), label: String(size) }));
const query = ref('');
const baseInput = ref('USD');
const kind = ref('all');
const sorting = ref([]);
const pagination = ref({ pageIndex: 0, pageSize: 25 });
const mounted = ref(false);
let restoring = false;
const base = computed(
  () =>
    props.currencies.find((currency) => currency.code === baseInput.value) ??
    props.currencies.find((currency) => currency.code === 'USD'),
);
const filtered = computed(() =>
  searchCurrencies(props.currencies, query.value).filter(
    (currency) => kind.value === 'all' || currency.kind === kind.value,
  ),
);
const columns = [
  { accessorKey: 'code', header: () => t('col_code'), sortDescFirst: false },
  { accessorKey: 'name', header: () => t('col_name'), sortDescFirst: false },
  { accessorKey: 'kind', header: () => t('col_kind'), sortDescFirst: false },
  {
    id: 'rate',
    accessorFn: (currency) => currency.latest.value,
    header: () => t('col_rate_per', { base: base.value.code }),
    sortDescFirst: true,
  },
  { accessorKey: 'latest.date', id: 'date', header: () => t('col_as_of'), sortDescFirst: true },
  { id: 'trend', header: () => t('col_trend'), enableSorting: false },
  { accessorKey: 'start', header: () => t('col_range'), sortDescFirst: false },
];
const table = useVueTable({
  get data() {
    return filtered.value;
  },
  columns,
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
  getCoreRowModel: getCoreRowModel(),
  getSortedRowModel: getSortedRowModel(),
  getPaginationRowModel: getPaginationRowModel(),
  autoResetPageIndex: false,
});
const rows = computed(() => table.getRowModel().rows);
const pageCount = computed(() => Math.max(1, table.getPageCount()));
const pageSummary = computed(() =>
  t('pagination_summary', {
    first: filtered.value.length === 0 ? 0 : pagination.value.pageIndex * pagination.value.pageSize + 1,
    last: Math.min((pagination.value.pageIndex + 1) * pagination.value.pageSize, filtered.value.length),
    total: filtered.value.length,
  }),
);

function currencyHref(code) {
  const href = localizeHref(`/currency/${code.toLowerCase()}/`, props.locale);

  return base.value.code === 'USD' ? href : `${href}?base=${encodeURIComponent(base.value.code)}`;
}

function compactRate(value, maxLength) {
  const full = formatRate(value, props.locale);

  return full.length > maxLength
    ? new Intl.NumberFormat(intlLocale(props.locale), { notation: 'scientific', maximumSignificantDigits: 6 }).format(
        value,
      )
    : full;
}

function dateLabel(currency) {
  return currency.kind === 'retired'
    ? t('last_value_on', { date: formatDate(currency.latest.date, props.locale) })
    : formatDate(currency.latest.date, props.locale);
}

function dateHint(currency) {
  return currency.kind === 'retired'
    ? t('retired_rate_hint', { date: formatDate(currency.latest.date, props.locale) })
    : undefined;
}

function restoreUrl() {
  restoring = true;
  const params = new URLSearchParams(window.location.search);
  query.value = params.get('q') ?? '';
  kind.value = kinds.includes(params.get('kind')) ? params.get('kind') : 'all';
  const requestedBase = (params.get('base') ?? 'USD').toUpperCase();
  baseInput.value = props.currencies.some((currency) => currency.code === requestedBase) ? requestedBase : 'USD';
  const sort = params.get('sort');
  sorting.value = columns.some((column) => (column.id ?? column.accessorKey) === sort && column.enableSorting !== false)
    ? [{ id: sort, desc: params.get('direction') === 'desc' }]
    : [];
  const size = Number(params.get('size'));
  const pageSize = [10, 25, 50, 100].includes(size) ? size : 25;
  const page = Number(params.get('page'));
  const pageIndex = Number.isSafeInteger(page) && page > 0 ? page - 1 : 0;
  pagination.value = {
    pageSize,
    pageIndex: Math.min(pageIndex, Math.max(0, Math.ceil(filtered.value.length / pageSize) - 1)),
  };
  restoring = false;
}

function saveUrl() {
  if (!mounted.value || restoring) {
    return;
  }

  const url = new URL(window.location.href);
  const values = {
    q: query.value || null,
    kind: kind.value === 'all' ? null : kind.value,
    base: base.value.code === 'USD' ? null : base.value.code,
    sort: sorting.value[0]?.id ?? null,
    direction: sorting.value[0]?.desc ? 'desc' : null,
    size: pagination.value.pageSize === 25 ? null : String(pagination.value.pageSize),
    page: pagination.value.pageIndex === 0 ? null : String(pagination.value.pageIndex + 1),
  };

  for (const [key, value] of Object.entries(values)) {
    if (value === null) {
      url.searchParams.delete(key);
    } else {
      url.searchParams.set(key, value);
    }
  }

  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

watch(
  [query, kind],
  () => {
    if (!restoring) {
      pagination.value = { ...pagination.value, pageIndex: 0 };
    }
  },
  { flush: 'sync' },
);
watch([query, kind, baseInput, sorting, pagination], saveUrl, { deep: true });
onMounted(() => {
  restoreUrl();
  mounted.value = true;
  window.addEventListener('popstate', restoreUrl);
});
onUnmounted(() => {
  window.removeEventListener('popstate', restoreUrl);
});
</script>

<template>
  <section id="explorer" :aria-label="t('nav_currencies')">
    <div class="explorer-toolbar grid gap-3 md:grid-cols-[minmax(0,1fr)_280px]">
      <CurrencyCombobox
        id="search"
        v-model="query"
        :label="t('search_label')"
        :placeholder="t('search_placeholder')"
        :locale="locale"
        :currencies="currencies"
      />
      <CurrencyCombobox
        id="base"
        v-model="baseInput"
        :label="t('base_label')"
        :placeholder="t('base_placeholder')"
        :locale="locale"
        :currencies="currencies"
      />
    </div>
    <div class="filter-bar flex flex-wrap items-center justify-between gap-3">
      <div id="kinds" class="kind-filters flex flex-wrap gap-1" role="group" :aria-label="t('kind_label')">
        <button
          v-for="option in kinds"
          :key="option"
          type="button"
          :data-kind="option"
          :aria-pressed="kind === option"
          @click="kind = option"
        >
          {{ t(`kind_${option}`) }}
        </button>
      </div>
      <p id="count" class="count" aria-live="polite">
        {{ t('count_shown', { shown: filtered.length, total: currencies.length }) }}
      </p>
    </div>
    <p v-if="base.code !== 'USD'" id="base-date" class="base-date" aria-live="polite">
      {{ base.code }} · {{ t('as_of', { date: formatDate(base.latest.date, locale) }) }}
      <UnofficialStatus v-if="!base.official" :label="t('unofficial')" :hint="t('unofficial_hint')" />
    </p>
    <div class="grid-panel">
      <table class="currency-grid">
        <caption class="visually-hidden">
          {{ t('grid_caption', { base: base.code }) }}
        </caption>
        <thead>
          <tr v-for="group in table.getHeaderGroups()" :key="group.id">
            <th
              v-for="header in group.headers"
              :key="header.id"
              scope="col"
              :class="`column-${header.column.id}`"
              :aria-sort="
                header.column.getIsSorted()
                  ? header.column.getIsSorted() === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : undefined
              "
            >
              <button
                v-if="header.column.getCanSort()"
                class="sort"
                type="button"
                @click="header.column.toggleSorting()"
              >
                {{ header.column.columnDef.header() }}
                <span class="sort-indicator" aria-hidden="true">
                  <svg v-if="!header.column.getIsSorted()" class="sort-pair" viewBox="0 0 14 14" focusable="false">
                    <path d="m3.5 5 3.5-3 3.5 3M3.5 9l3.5 3 3.5-3" />
                  </svg>
                  <svg v-else class="sort-arrow" viewBox="0 0 14 14" focusable="false">
                    <path
                      :d="
                        header.column.getIsSorted() === 'asc'
                          ? 'M7 11V3M7 3 3.5 6.5M7 3l3.5 3.5'
                          : 'M7 3v8m0 0 3.5-3.5M7 11 3.5 7.5'
                      "
                    />
                  </svg>
                </span>
              </button>
              <template v-else>{{ header.column.columnDef.header() }}</template>
            </th>
          </tr>
        </thead>
        <tbody id="rows">
          <tr v-for="row in rows" :key="row.original.code" :data-code="row.original.code">
            <td class="column-code">
              <a class="currency-identity flex items-center gap-2" :href="currencyHref(row.original.code)">
                <img
                  :src="currencyIcon(row.original.code)"
                  alt=""
                  width="24"
                  height="16"
                  loading="lazy"
                  class="currency-icon"
                />
                <span class="identity-text"
                  ><span class="currency-code mono">{{ row.original.code }}</span
                  ><span class="mobile-name">{{ row.original.name }}</span></span
                >
              </a>
            </td>
            <td class="column-name"><a :href="currencyHref(row.original.code)">{{ row.original.name }}</a></td>
            <td class="column-kind">
              <span :class="`badge badge-kind-${row.original.kind}`">{{ t(`kind_${row.original.kind}`) }}</span>
            </td>
            <td class="column-rate">
              <div class="rate-line">
                <UnofficialStatus
                  v-if="!row.original.official || !base.official"
                  :label="t('unofficial')"
                  :hint="t('unofficial_hint')"
                />
                <span class="rate mono" :title="formatRate(row.original.latest.value / base.latest.value, locale)"
                  ><span class="full-rate">{{ compactRate(row.original.latest.value / base.latest.value, 13) }}</span
                  ><span class="mobile-rate">{{
                    compactRate(row.original.latest.value / base.latest.value, 11)
                  }}</span></span
                >
              </div>
              <span
                v-if="row.original.code !== 'USD' || row.original.kind === 'retired'"
                class="rate-meta"
                :title="dateHint(row.original)"
                >{{ dateLabel(row.original) }}</span
              >
            </td>
            <td class="column-date"><span :title="dateHint(row.original)">{{ dateLabel(row.original) }}</span></td>
            <td class="column-trend">
              <Trend :trends="trends" :code="row.original.code" :base="base.code" :locale="locale" />
            </td>
            <td
              class="column-start"
              :title="
                row.original.start
                  ? `${formatDate(row.original.start, locale)} – ${formatDate(row.original.end, locale)}`
                  : undefined
              "
            >
              {{ row.original.start ? `${row.original.start.slice(0, 4)} – ${row.original.end.slice(0, 4)}` : '–' }}
            </td>
          </tr>
          <tr v-if="rows.length === 0">
            <td colspan="7" class="empty-state">{{ t('list_empty') }}</td>
          </tr>
        </tbody>
      </table>
      <div class="pagination flex flex-wrap items-center justify-between gap-3">
        <p class="page-summary" aria-live="polite">{{ pageSummary }}</p>
        <div class="pagination-controls flex items-center gap-3">
          <GridSelect
            id="page-size"
            :label="t('rows_per_page')"
            :options="pageSizeOptions"
            :model-value="String(pagination.pageSize)"
            @update:model-value="table.setPageSize(Number($event))"
          />
          <nav class="page-nav flex items-center gap-2" :aria-label="t('pagination_label')">
            <button
              type="button"
              :disabled="!table.getCanPreviousPage()"
              :aria-label="t('first_page')"
              @click="table.firstPage()"
            >
              «
            </button>
            <button
              type="button"
              :disabled="!table.getCanPreviousPage()"
              :aria-label="t('previous_page')"
              @click="table.previousPage()"
            >
              ‹
            </button>
            <span class="page-number">{{ t('page_of', { page: pagination.pageIndex + 1, total: pageCount }) }}</span>
            <button
              type="button"
              :disabled="!table.getCanNextPage()"
              :aria-label="t('next_page')"
              @click="table.nextPage()"
            >
              ›
            </button>
            <button
              type="button"
              :disabled="!table.getCanNextPage()"
              :aria-label="t('last_page')"
              @click="table.lastPage()"
            >
              »
            </button>
          </nav>
        </div>
      </div>
    </div>
    <p class="grid-note">
      {{ t('rate_note') }} <UnofficialStatus legend /> {{ t('unofficial') }}:
      {{ t('unofficial_hint') }}
    </p>
  </section>
</template>

<style scoped>
.explorer-toolbar {
  margin-bottom: 16px;
}
.filter-bar {
  margin-bottom: 12px;
}
.kind-filters button {
  border: 1px solid transparent;
  border-radius: 5px;
  padding: 5px 11px;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.kind-filters button:hover {
  background: var(--panel);
  color: var(--ink);
}
.kind-filters button[aria-pressed='true'] {
  border-color: var(--rule);
  background: var(--surface);
  color: var(--accent);
  font-weight: 600;
  box-shadow: 0 1px 2px #00000006;
}
.count,
.base-date {
  color: var(--muted);
  font-size: 12px;
}
.base-date {
  margin-bottom: 10px;
}
.grid-panel {
  border: 1px solid var(--rule);
  border-radius: 7px;
  background: var(--surface);
}
.currency-grid {
  table-layout: fixed;
}
.currency-grid th {
  height: 38px;
  vertical-align: middle;
  background: var(--panel);
  font-size: 11px;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.035em;
}

.currency-grid .sort {
  display: inline-flex;
  height: 34px;
  align-items: center;
  gap: 3px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  text-align: left;
  text-transform: inherit;
  letter-spacing: inherit;
}

.currency-grid .sort:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.sort-indicator {
  display: inline-flex;
  min-width: 12px;
  align-items: center;
  justify-content: center;
  color: color-mix(in srgb, var(--muted) 65%, var(--rule-strong));
}

.sort-indicator svg {
  display: block;
  width: 14px;
  height: 14px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.sort-indicator .sort-pair {
  stroke-width: 1;
}

.currency-grid th[aria-sort] .sort,
.currency-grid .sort:hover {
  color: var(--ink);
}

.currency-grid th[aria-sort] .sort-indicator {
  color: var(--accent);
}
.currency-grid td {
  height: 38px;
  padding-block: 3px;
  vertical-align: middle;
  font-size: 12px;
}
.currency-grid tbody tr:hover {
  background: color-mix(in srgb, var(--accent-wash) 35%, var(--surface));
}
.column-code {
  width: 110px;
}
.column-name {
  width: auto;
}
.column-kind {
  width: 90px;
}
.column-rate {
  width: 188px;
  text-align: right;
}
.column-trend {
  width: 125px;
  text-align: center;
}
.column-date {
  width: 149px;
  color: var(--muted);
  font-size: 11px;
  white-space: nowrap;
}
.column-start {
  width: 108px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.currency-grid .column-rate {
  padding-right: 22px;
}
.currency-grid .column-name a {
  font-size: 13px;
  color: var(--ink);
}
.currency-identity {
  color: var(--ink);
}
.currency-icon {
  display: block;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  object-fit: contain;
}
.currency-code {
  font-size: 13px;
  font-weight: 500;
}
.mobile-name {
  display: none;
}
.rate {
  font-size: 13px;
  min-width: 0;
}
.full-rate {
  display: block;
  white-space: nowrap;
}
.mobile-rate {
  display: none;
}
.rate-line {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}
.rate-meta {
  display: none;
  font-size: 10px;
  line-height: 1.5;
}
.currency-grid .badge {
  padding: 1px 6px;
  font-size: 10px;
  font-weight: 500;
}
.pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 12px;
  border-top: 1px solid var(--rule);
  color: var(--muted);
  font-size: 11px;
}

.page-summary {
  margin: 0 auto 0 0;
}

.pagination-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.page-nav button {
  width: 32px;
  height: 28px;
  border: 1px solid var(--rule);
  border-radius: 4px;
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  font-size: 18px;
  line-height: 1;
}

.page-nav button:hover:enabled {
  border-color: var(--accent);
  color: var(--accent);
}

.page-nav button:disabled {
  opacity: 0.35;
  cursor: default;
}

.page-number {
  min-width: 57px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.currency-grid .empty-state {
  height: 140px;
  text-align: center;
  color: var(--muted);
}
.grid-note {
  max-width: 105ch;
  margin-top: 12px;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.7;
}
@media (max-width: 1000px) {
  .column-kind {
    display: none;
  }
  .column-name {
    width: auto;
  }
  .column-rate {
    width: 188px;
  }
}
@media (max-width: 900px) {
  .column-start {
    display: none;
  }
}
@media (max-width: 760px) {
  .column-start,
  .column-date {
    display: none;
  }
  .rate-meta {
    display: block;
    font-size: 11px;
  }
  .full-rate {
    display: none;
  }
  .mobile-rate {
    display: inline;
  }
  .currency-grid td {
    height: 44px;
  }
  .column-code {
    width: 96px;
  }
  .column-rate {
    width: 170px;
  }
  .column-trend {
    width: 126px;
  }
}
@media (max-width: 580px) {
  .explorer-toolbar {
    gap: 10px;
  }
  .filter-bar {
    gap: 8px;
  }
  .kind-filters {
    gap: 0;
  }
  .kind-filters button {
    padding-inline: 8px;
    font-size: 11px;
  }
  .count {
    font-size: 11px;
  }
  .currency-grid .column-name {
    display: none;
  }
  .column-code {
    width: auto;
  }
  .column-rate {
    width: 112px;
  }
  .column-trend {
    width: 100px;
  }
  .currency-grid th,
  .currency-grid td {
    padding-inline: 8px;
  }
  .currency-grid th {
    font-size: 10px;
    white-space: normal;
  }
  .currency-grid .column-rate {
    padding-right: 7px;
  }
  .currency-grid .column-trend {
    padding-inline: 3px;
  }
  .column-trend :deep(svg),
  .column-trend :deep(.trend-empty) {
    max-width: 100%;
  }
  .currency-icon {
    width: 20px;
    height: 20px;
  }
  .currency-identity {
    gap: 6px;
  }
  .identity-text {
    min-width: 0;
  }
  .mobile-name {
    display: block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 10px;
    color: var(--muted);
  }
  .rate {
    font-size: 11px;
  }
  .rate-line {
    gap: 3px;
  }
  .currency-code {
    font-size: 12px;
  }
  .rate-meta {
    font-size: 10px;
  }
  .pagination {
    padding: 9px 8px;
    gap: 8px;
  }
  .pagination-controls {
    margin-left: auto;
    gap: 8px;
  }
  .page-nav {
    gap: 4px;
  }
  .page-nav button {
    width: 28px;
  }
  .page-number {
    min-width: 46px;
  }
}
@media (max-width: 400px) {
  .page-summary {
    flex-basis: 100%;
  }
  .pagination-controls {
    width: 100%;
    justify-content: space-between;
  }
}
@media (prefers-reduced-motion: no-preference) {
  .kind-filters button,
  .page-nav button {
    transition:
      background-color 0.12s,
      color 0.12s;
  }
}
</style>
