<script setup>
import { computed } from 'vue';
import { trendShape } from '../lib/trend-path.js';
import { formatDate } from '../lib/format.js';
import { intlLocale } from '../lib/i18n.js';

const props = defineProps({
  trends: { type: Object, required: true },
  code: { type: String, required: true },
  base: { type: String, required: true },
  locale: { type: String, default: 'en' },
});
const shape = computed(() => trendShape(props.trends, props.code, props.base));
const label = computed(() => {
  if (!shape.value) {
    return props.locale === 'id' ? 'Tren satu tahun tidak tersedia' : 'One-year trend unavailable';
  }

  const percent = new Intl.NumberFormat(intlLocale(props.locale), {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format(shape.value.change);
  const start = formatDate(shape.value.firstDate, props.locale);
  const end = formatDate(shape.value.lastDate, props.locale);

  return `${props.code} per ${props.base}: ${percent}, ${start} – ${end}`;
});
</script>

<template>
  <span v-if="!shape" class="trend-empty" :title="label" :aria-label="label">—</span>
  <svg
    v-else
    class="trend"
    :class="shape.direction"
    viewBox="0 0 106 30"
    width="106"
    height="30"
    role="img"
    :aria-label="label"
  >
    <title>{{ label }}</title>
    <path class="trend-guide" d="M2,27H104" />
    <path :d="shape.path" />
  </svg>
</template>

<style scoped>
.trend {
  display: block;
  flex-shrink: 0;
  color: var(--muted);
}

.trend.up {
  color: var(--trend-positive, #36917b);
}

.trend.down {
  color: var(--trend-negative, #c16b5c);
}

.trend path {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.trend .trend-guide {
  stroke: var(--rule);
  stroke-width: 1;
}

.trend-empty {
  display: inline-block;
  width: 106px;
  color: var(--muted);
  text-align: center;
}
</style>
