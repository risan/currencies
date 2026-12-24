<script setup>
import { nextTick, onUnmounted, ref, useId, watch } from 'vue';

defineProps({ label: { type: String, default: '' }, hint: { type: String, default: '' }, legend: Boolean });
const id = useId();
const button = ref(null);
const tooltip = ref(null);
const shown = ref(false);
const pinned = ref(false);
const positioned = ref(false);
const position = ref({ left: '0px', top: '0px' });

async function open() {
  shown.value = true;
  positioned.value = false;
  await nextTick();

  if (!button.value || !tooltip.value) {
    return;
  }

  const anchor = button.value.getBoundingClientRect();
  const box = tooltip.value.getBoundingClientRect();
  const left = Math.max(
    12,
    Math.min(anchor.left + anchor.width / 2 - box.width / 2, window.innerWidth - box.width - 12),
  );
  const top = anchor.top > box.height + 12 ? anchor.top - box.height - 7 : anchor.bottom + 7;
  position.value = { left: `${left}px`, top: `${Math.min(top, window.innerHeight - box.height - 12)}px` };
  positioned.value = true;
}

function close() {
  pinned.value = false;
  shown.value = false;
}

function leave() {
  if (!pinned.value && document.activeElement !== button.value) {
    shown.value = false;
  }
}

function toggle() {
  if (pinned.value) {
    close();
  } else {
    pinned.value = true;
    open();
  }
}

function outside(event) {
  if (
    event.target !== button.value &&
    !button.value?.contains(event.target) &&
    !tooltip.value?.contains(event.target)
  ) {
    close();
  }
}

function removeListeners() {
  document.removeEventListener('pointerdown', outside);
  window.removeEventListener('scroll', close, true);
  window.removeEventListener('resize', close);
}

watch(shown, (visible) => {
  if (visible) {
    document.addEventListener('pointerdown', outside);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
  } else {
    removeListeners();
  }
});
onUnmounted(removeListeners);
</script>

<template>
  <span class="status-marker" :class="{ legend }">
    <component
      :is="legend ? 'span' : 'button'"
      ref="button"
      :type="legend ? undefined : 'button'"
      class="status-icon"
      :aria-label="legend ? undefined : label"
      :aria-describedby="shown ? id : undefined"
      :aria-hidden="legend ? true : undefined"
      @pointerenter="!legend && open()"
      @pointerleave="leave"
      @focus="open"
      @blur="close"
      @click="!legend && toggle()"
      @keydown.esc.prevent="close"
    >
      <svg
        viewBox="0 0 16 16"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="1.25"
        aria-hidden="true"
      >
        <circle cx="8" cy="8" r="6" />
        <path d="M8 7v4" />
        <circle cx="8" cy="4.7" r=".65" fill="currentColor" stroke="none" />
      </svg>
    </component>
    <Teleport v-if="shown && !legend" to="body">
      <span
        :id="id"
        ref="tooltip"
        role="tooltip"
        class="status-tooltip"
        :style="{ ...position, visibility: positioned ? 'visible' : 'hidden' }"
        >{{ hint }}</span
      >
    </Teleport>
  </span>
</template>

<style scoped>
.status-marker {
  display: inline-flex;
  flex-shrink: 0;
  vertical-align: middle;
}
.status-icon {
  display: inline-grid;
  place-items: center;
  width: 20px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: var(--r-1);
  background: transparent;
  color: var(--warn);
  cursor: help;
}
.status-icon svg {
  display: block;
}
.legend .status-icon {
  width: 14px;
  height: 14px;
  margin: 0 3px;
  cursor: inherit;
}
.status-tooltip {
  position: fixed;
  z-index: 100;
  width: 240px;
  max-width: calc(100vw - 24px);
  padding: var(--s-3) var(--s-4);
  border: 1px solid var(--rule-strong);
  border-radius: var(--r-2);
  background: var(--surface);
  color: var(--ink);
  font: var(--fs-sm) / 1.5 var(--sans);
  text-align: left;
  white-space: normal;
  box-shadow: var(--shadow-pop);
}
@media (max-width: 580px) {
  .status-icon {
    width: 16px;
  }
}
</style>
