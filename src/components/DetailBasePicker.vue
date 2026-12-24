<script setup>
import { onMounted, ref, watch } from 'vue';
import BaseCombo from './BaseCombo.vue';

const props = defineProps({
  currencies: { type: Array, required: true },
  defaultBase: { type: String, required: true },
  labels: { type: Object, required: true },
});
const root = ref(null);
const base = ref(props.defaultBase);

// The script of the page draws the chart, and it is not a Vue component.
watch(base, (code) => {
  root.value?.dispatchEvent(new CustomEvent('basechange', { bubbles: true, detail: { code } }));
});

onMounted(() => {
  const requested = new URLSearchParams(location.search).get('base')?.toUpperCase();

  if (props.currencies.some((currency) => currency.code === requested)) {
    base.value = requested;
  }
});
</script>

<template>
  <div ref="root">
    <BaseCombo v-model="base" :currencies="currencies" :default-base="defaultBase" :labels="labels" />
  </div>
</template>
