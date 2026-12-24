<script setup>
import { computed, ref } from 'vue';
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxPortal, ComboboxRoot, ComboboxTrigger } from 'reka-ui';
import CurrencyOption from './CurrencyOption.vue';
import { icon } from '../lib/icons.js';
import { createCurrencySearch } from '../lib/search.js';

const props = defineProps({
  currencies: { type: Array, required: true },
  // The code that the clear button goes back to.
  defaultBase: { type: String, default: 'USD' },
  labels: { type: Object, required: true },
});
const base = defineModel({ type: String, required: true });
const open = ref(false);
const term = ref('');
const search = createCurrencySearch(props.currencies);
const matches = computed(() => search(term.value));
const selected = computed(() => {
  const currency = props.currencies.find((item) => item.code === base.value);

  return currency ? `${currency.code} · ${currency.name}` : base.value;
});

function setOpen(value) {
  open.value = value;

  if (!value) {
    term.value = '';
  }
}

function clear() {
  base.value = props.defaultBase;
  setOpen(false);
}
</script>

<template>
  <div class="base-filter flex items-center gap-2">
    <label for="base">{{ labels.base }}</label>
    <ComboboxRoot
      class="base-root"
      :model-value="base"
      :open="open"
      open-on-click
      open-on-focus
      ignore-filter
      :reset-search-term-on-blur="false"
      :reset-search-term-on-select="false"
      @update:open="setOpen"
      @update:model-value="base = $event ?? defaultBase"
    >
      <ComboboxAnchor class="combo-anchor">
        <ComboboxInput
          id="base"
          class="combo-pick"
          type="text"
          :model-value="open ? term : selected"
          :placeholder="labels.searchBase"
          autocomplete="off"
          spellcheck="false"
          @update:model-value="term = $event"
        />
        <button
          v-if="base !== defaultBase || term"
          type="button"
          class="combo-clear"
          :aria-label="labels.clearBase"
          @mousedown.prevent
          @click="clear"
          v-html="icon('x', { size: 15 })"
        ></button>
        <ComboboxTrigger :aria-label="labels.base">
          <span class="flex" v-html="icon('chevron-down', { size: 16 })"></span>
        </ComboboxTrigger>
      </ComboboxAnchor>
      <ComboboxPortal>
        <ComboboxContent class="combo-menu base-menu" position="popper" :side-offset="5" :collision-padding="8">
          <div v-if="!matches.length" class="combo-empty" role="status">{{ labels.empty }}</div>
          <CurrencyOption
            v-for="currency in matches"
            :key="currency.code"
            :currency="currency"
            :selected="currency.code === base"
          />
        </ComboboxContent>
      </ComboboxPortal>
    </ComboboxRoot>
  </div>
</template>

<style>
.base-filter {
  min-width: 0;
  color: var(--ink-2);
  font-size: var(--fs-sm);
}
.base-filter label {
  white-space: nowrap;
}
.base-root {
  width: 240px;
  min-width: 0;
}
.base-menu {
  width: max(280px, var(--reka-combobox-trigger-width));
}
@media (max-width: 719px) {
  .base-root {
    flex: 1;
  }
}
</style>
