<script setup>
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxPortal, ComboboxRoot, ComboboxTrigger } from 'reka-ui';
import CurrencyOption from './CurrencyOption.vue';
import { icon } from '../lib/icons.js';

defineProps({
  // The currencies that match the text.
  currencies: { type: Array, required: true },
  labels: { type: Object, required: true },
});
const query = defineModel({ type: String, required: true });
</script>

<template>
  <ComboboxRoot
    :model-value="query"
    ignore-filter
    open-on-click
    :reset-search-term-on-blur="false"
    :reset-search-term-on-select="false"
    :reset-model-value-on-clear="false"
    @update:model-value="query = $event ?? ''"
  >
    <ComboboxAnchor class="combo-anchor">
      <span class="lens" v-html="icon('search', { size: 15 })"></span>
      <ComboboxInput
        id="q"
        class="combo-search"
        type="text"
        :aria-label="labels.search"
        :placeholder="labels.placeholder"
        :model-value="query"
        autocomplete="off"
        spellcheck="false"
        @update:model-value="query = $event"
      />
      <button
        v-if="query"
        type="button"
        class="combo-clear"
        :aria-label="labels.clearSearch"
        @mousedown.prevent
        @click="query = ''"
        v-html="icon('x', { size: 15 })"
      ></button>
      <ComboboxTrigger :aria-label="labels.search">
        <span class="flex" v-html="icon('chevron-down', { size: 16 })"></span>
      </ComboboxTrigger>
    </ComboboxAnchor>
    <ComboboxPortal>
      <ComboboxContent class="combo-menu search-menu" position="popper" :side-offset="5" :collision-padding="8">
        <div v-if="!currencies.length" class="combo-empty" role="status">{{ labels.empty }}</div>
        <CurrencyOption
          v-for="currency in currencies"
          :key="currency.code"
          :currency="currency"
          :selected="currency.code === query"
        />
      </ComboboxContent>
    </ComboboxPortal>
  </ComboboxRoot>
</template>

<style>
.search-menu {
  width: var(--reka-combobox-trigger-width);
}
</style>
