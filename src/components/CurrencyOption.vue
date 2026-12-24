<script setup>
import { ComboboxItem } from 'reka-ui';
import { currencyIcon } from '../lib/currency-icons.js';

defineProps({ currency: { type: Object, required: true }, selected: Boolean });
</script>

<template>
  <ComboboxItem class="combo-option" :value="currency.code" :text-value="currency.code">
    <img :src="currencyIcon(currency.code)" alt="" width="20" height="20" loading="lazy" />
    <strong class="option-code mono">{{ currency.code }}</strong>
    <span class="option-name">{{ currency.name }}</span>
    <span v-if="selected" class="option-check" aria-hidden="true">✓</span>
  </ComboboxItem>
</template>

<style scoped>
img {
  flex: none;
  object-fit: contain;
}
.option-code {
  min-width: 5ch;
  color: var(--accent);
}
.option-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.option-check {
  margin-left: auto;
}
</style>
