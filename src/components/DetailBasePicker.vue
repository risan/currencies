<script setup>
import { onMounted, ref } from 'vue';
import CurrencyCombobox from './CurrencyCombobox.vue';

const props = defineProps({
  currencies: { type: Array, required: true },
  defaultBase: { type: String, required: true },
  label: { type: String, required: true },
  placeholder: { type: String, required: true },
  locale: { type: String, default: 'en' },
});

const root = ref(null);
const selected = ref(props.defaultBase);

onMounted(() => {
  const requested = new URLSearchParams(window.location.search).get('base')?.toUpperCase();

  if (props.currencies.some((currency) => currency.code === requested)) {
    selected.value = requested;
  }
});

function changeBase(value) {
  selected.value = value;
  root.value?.dispatchEvent(
    new CustomEvent('basechange', {
      bubbles: true,
      detail: { code: value || props.defaultBase },
    }),
  );
}
</script>

<template>
  <div ref="root" class="detail-base-picker">
    <CurrencyCombobox
      id="base"
      :model-value="selected"
      :currencies="currencies"
      :label="label"
      :placeholder="placeholder"
      :locale="locale"
      @update:model-value="changeBase"
    />
  </div>
</template>

<style scoped>
.detail-base-picker {
  width: min(100%, 22rem);
}
</style>
