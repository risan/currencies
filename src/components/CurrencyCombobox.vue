<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { currencyIcon } from '../lib/icons.js';
import { searchCurrencies } from '../lib/search.js';

const props = defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true },
  placeholder: { type: String, default: '' },
  locale: { type: String, default: 'en' },
  currencies: { type: Array, required: true },
  modelValue: { type: String, default: '' },
});
const emit = defineEmits(['update:modelValue']);
const root = ref(null);
const input = ref(null);
const open = ref(false);
const query = ref('');
const active = ref(-1);
const selected = computed(() => props.currencies.find((currency) => currency.code === props.modelValue));
const displayValue = () =>
  props.id === 'base' && selected.value ? `${selected.value.code} · ${selected.value.name}` : props.modelValue;
const text = ref(displayValue());
const matches = computed(() => searchCurrencies(props.currencies, query.value));
const listId = computed(() => `${props.id}-options`);
const activeId = computed(() => (open.value && active.value >= 0 ? `${props.id}-option-${active.value}` : undefined));
const copy = computed(() =>
  props.locale === 'id'
    ? {
        clear: 'Hapus',
        empty: 'Tidak ada mata uang yang cocok.',
        results: 'mata uang ditemukan',
        hint: 'Gunakan tombol panah untuk menjelajah dan Enter untuk memilih.',
      }
    : {
        clear: 'Clear',
        empty: 'No currencies found.',
        results: 'currencies found',
        hint: 'Use arrow keys to browse and Enter to select.',
      },
);

watch(
  () => props.modelValue,
  () => {
    text.value = displayValue();
  },
);

watch(matches, () => {
  active.value = -1;
});

function expand() {
  if (!open.value) {
    query.value = props.id === 'base' ? '' : text.value;
    active.value = -1;
    open.value = true;
  }
}

function focusInput() {
  expand();

  if (props.id === 'base' && selected.value && text.value === displayValue()) {
    input.value?.select();
  }
}

function close() {
  open.value = false;
  active.value = -1;

  if (props.id === 'base') {
    text.value = displayValue();
  }
}

function update(event) {
  text.value = event.target.value;
  query.value = text.value;
  open.value = true;

  if (props.id === 'search') {
    emit('update:modelValue', text.value);
  } else if (!text.value) {
    emit('update:modelValue', '');
  }
}

function select(currency) {
  emit('update:modelValue', currency.code);
  text.value = props.id === 'base' ? `${currency.code} · ${currency.name}` : currency.code;
  input.value?.focus();
  open.value = false;
  active.value = -1;
}

function clear() {
  emit('update:modelValue', '');
  text.value = '';
  query.value = '';
  input.value?.focus();
  open.value = true;
  active.value = -1;
}

function toggle() {
  if (open.value) {
    close();
    return;
  }

  input.value?.focus();
  expand();
}

async function onKeydown(event) {
  if (event.isComposing) {
    return;
  }

  if (event.key === 'Escape') {
    if (open.value) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }

    return;
  }

  if (event.key === 'Tab') {
    close();
    return;
  }

  if (event.key === 'Enter' && open.value && matches.value.length && (active.value >= 0 || query.value.trim())) {
    event.preventDefault();
    select(matches.value[Math.max(0, active.value)]);
    return;
  }

  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
    return;
  }

  event.preventDefault();
  expand();
  await nextTick();

  if (!matches.value.length) {
    return;
  }

  if (event.key === 'ArrowDown') {
    active.value = (active.value + 1) % matches.value.length;
  } else {
    active.value = active.value <= 0 ? matches.value.length - 1 : active.value - 1;
  }

  await nextTick();
  root.value?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
}

function outside(event) {
  if (!root.value?.contains(event.target)) {
    close();
  }
}

function focusout(event) {
  if (!root.value?.contains(event.relatedTarget)) {
    close();
  }
}

onMounted(() => document.addEventListener('pointerdown', outside));
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside));
</script>

<template>
  <div ref="root" class="currency-combobox relative min-w-0 w-full" @focusout="focusout">
    <label :for="id" class="combo-label block">{{ label }}</label>
    <div class="combo-control relative flex w-full items-center" :class="{ 'is-open': open }">
      <img
        v-if="selected"
        :src="currencyIcon(selected.code)"
        width="20"
        height="20"
        alt=""
        class="leading-icon currency-icon shrink-0"
      />
      <svg
        v-else
        class="leading-icon shrink-0"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.7"
        aria-hidden="true"
      >
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 4.5 4.5" />
      </svg>
      <input
        :id="id"
        ref="input"
        :value="text"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-haspopup="listbox"
        :aria-expanded="open"
        :aria-controls="listId"
        :aria-activedescendant="activeId"
        :aria-describedby="`${id}-hint`"
        :placeholder="placeholder"
        autocomplete="off"
        autocapitalize="off"
        :spellcheck="false"
        class="combo-input min-w-0 w-full"
        @focus="focusInput"
        @click="focusInput"
        @input="update"
        @keydown="onKeydown"
      />
      <button
        v-if="text"
        type="button"
        class="combo-action shrink-0"
        :aria-label="`${copy.clear} ${label.toLowerCase()}`"
        @click="clear"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
      <button
        type="button"
        class="combo-action combo-toggle shrink-0"
        :aria-label="label"
        :aria-expanded="open"
        :aria-controls="listId"
        tabindex="-1"
        @mousedown.prevent
        @click="toggle"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path d="m8 9 4-4 4 4m-8 6 4 4 4-4" />
        </svg>
      </button>
    </div>
    <span :id="`${id}-hint`" class="visually-hidden">{{ copy.hint }}</span>
    <div v-if="open" class="combo-popover absolute w-full">
      <ul :id="listId" role="listbox" :aria-label="label" class="combo-list">
        <li
          v-for="(currency, index) in matches"
          :id="`${id}-option-${index}`"
          :key="currency.code"
          role="option"
          :aria-selected="modelValue === currency.code"
          :data-active="active === index"
          class="combo-option flex items-center"
          @pointermove="active = index"
          @mousedown.prevent
          @click="select(currency)"
        >
          <img
            :src="currencyIcon(currency.code)"
            width="20"
            height="20"
            alt=""
            class="currency-icon shrink-0"
            loading="lazy"
          />
          <span class="option-code shrink-0">{{ currency.code }}</span>
          <span class="option-name min-w-0">{{ currency.name }}</span>
          <svg
            v-if="modelValue === currency.code"
            class="option-check shrink-0"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            aria-hidden="true"
          >
            <path d="m5 12 4 4L19 6" />
          </svg>
        </li>
      </ul>
      <p v-if="!matches.length" class="combo-empty">{{ copy.empty }}</p>
    </div>
    <span class="visually-hidden" role="status" aria-live="polite">{{
      open ? `${matches.length} ${copy.results}` : ''
    }}</span>
  </div>
</template>

<style scoped>
.combo-label {
  margin-bottom: 6px;
  color: var(--muted);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.combo-control {
  height: 38px;
  border: 1px solid var(--rule-strong);
  border-radius: 6px;
  background: var(--surface);
  transition:
    border-color 120ms,
    box-shadow 120ms;
}
.combo-control:focus-within,
.combo-control.is-open {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-wash);
}
.leading-icon {
  margin-left: 10px;
  color: var(--muted);
}
.combo-input {
  height: 36px;
  padding: 0 8px;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--ink);
  font: inherit;
  font-size: var(--fs-sm);
  text-overflow: ellipsis;
}
.combo-input::placeholder {
  color: var(--muted);
  opacity: 1;
}
.combo-action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}
.combo-action:hover {
  color: var(--ink);
  background: var(--panel);
}
.combo-toggle {
  margin-right: 4px;
}
.combo-popover {
  z-index: 50;
  top: calc(100% + 5px);
  padding: 4px;
  border: 1px solid var(--rule);
  border-radius: 7px;
  background: var(--surface);
  box-shadow: 0 8px 24px #00000018;
}
.combo-list {
  max-height: 280px;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  list-style: none;
  scrollbar-width: thin;
}
.combo-option {
  min-height: 36px;
  gap: 9px;
  padding: 6px 8px;
  border-radius: 4px;
  color: var(--ink);
  cursor: pointer;
  font-size: var(--fs-sm);
}
.combo-option[data-active='true'] {
  background: var(--accent-wash);
}
.currency-icon {
  display: block;
  width: 20px;
  height: 20px;
  object-fit: contain;
}
.option-code {
  width: 4ch;
  font-family: var(--mono);
  font-size: 11px;
}
.option-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.option-check {
  margin-left: auto;
  color: var(--accent);
}
.combo-empty {
  padding: 18px 10px;
  color: var(--muted);
  text-align: center;
  font-size: var(--fs-sm);
}
@media (prefers-reduced-motion: reduce) {
  .combo-control {
    transition: none;
  }
}
</style>
