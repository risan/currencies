<script setup>
import Sparkline from './Sparkline.vue';
import UnofficialStatus from './UnofficialStatus.vue';
import { currencyIcon } from '../lib/currency-icons.js';

defineProps({
  // A row of the grid: the currency, and its texts for the current base.
  row: { type: Object, required: true },
  href: { type: String, required: true },
  labels: { type: Object, required: true },
  // Where the kind shows next to the code: 'always', only on a 'card', or 'auto' for the first HTML, by the width.
  kindTag: { type: String, default: 'auto' },
});
</script>

<template>
  <div class="item-cell">
    <img :src="currencyIcon(row.currency.code)" alt="" width="24" height="24" loading="lazy" />
    <div class="item-text">
      <div class="item-line">
        <a :href="href">{{ row.currency.code }}</a>
        <span v-if="row.currency.kind !== 'fiat'" :class="['item-tags card-tag', `is-${kindTag}`]"
          ><span :class="['tag tag-type', `type-${labels.kindTones[row.currency.kind]}`]">{{
            labels.kinds[row.currency.kind]
          }}</span></span
        >
      </div>
      <div class="item-sub" :title="row.currency.name">{{ row.currency.name }}</div>
    </div>
  </div>
  <div class="card-main">
    <span class="card-rate">
      <UnofficialStatus v-if="row.isUnofficial" :label="labels.unofficial" :hint="labels.unofficialHint" />
      <b v-html="row.cellRate"></b>
    </span>
    <Sparkline v-if="row.trend" :series="row.trend" :label="row.trendLabel" :width="64" :height="18" />
  </div>
  <div class="card-line">
    <span v-if="row.trend">{{ labels.columns.change }} <b :class="row.changeClass" v-html="row.change"></b></span>
    <span>{{ row.date }}</span>
  </div>
</template>

<style scoped>
img {
  flex: none;
  object-fit: contain;
}
.card-rate {
  display: inline-flex;
  align-items: center;
}
/* The table has a column for the kind. */
@media (min-width: 720px) {
  .is-card {
    display: none;
  }
}
@media (min-width: 1180px) {
  .is-auto {
    display: none;
  }
}
/* A code is short, so on a card its kind fits next to it. */
@media (max-width: 719px) {
  .item-line {
    display: flex;
    flex-wrap: nowrap;
  }
  .item-line a {
    flex: none;
  }
  .card-tag {
    align-self: center;
    margin-top: 0;
  }
}
</style>
