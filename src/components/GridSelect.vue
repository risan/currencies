<script setup>
import { computed } from 'vue';
import {
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectLabel,
  SelectPortal,
  SelectRoot,
  SelectTrigger,
  SelectValue,
  SelectViewport,
} from 'reka-ui';

const props = defineProps({
  id: { type: String, required: true },
  label: { type: String, required: true },
  options: { type: Array, required: true },
});

const modelValue = defineModel({ type: String, required: true });
const labelId = computed(() => `${props.id}-label`);
</script>

<template>
  <div class="grid-select">
    <label :id="labelId" class="grid-select__label" :for="props.id">
      {{ props.label }}
    </label>

    <SelectRoot v-model="modelValue">
      <SelectTrigger :id="props.id" class="grid-select__trigger" :aria-labelledby="labelId">
        <SelectValue class="grid-select__value" />

        <svg aria-hidden="true" class="grid-select__chevron" viewBox="0 0 16 16" fill="none">
          <path
            d="m4.5 6 3.5 3.5L11.5 6"
            stroke="currentColor"
            stroke-linecap="round"
            stroke-linejoin="round"
            stroke-width="1.5"
          />
        </svg>
      </SelectTrigger>

      <SelectPortal>
        <SelectContent class="grid-select__content" position="popper" :side-offset="4" :collision-padding="8">
          <SelectViewport class="grid-select__viewport">
            <SelectGroup>
              <SelectLabel class="grid-select__group-label">
                {{ props.label }}
              </SelectLabel>

              <SelectItem
                v-for="option in props.options"
                :key="option.value"
                :value="option.value"
                class="grid-select__item"
              >
                <SelectItemText class="grid-select__item-text">
                  {{ option.label }}
                </SelectItemText>

                <SelectItemIndicator class="grid-select__item-indicator">
                  <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
                    <path
                      d="m3.5 8.25 3 3L12.5 5"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="1.8"
                    />
                  </svg>
                </SelectItemIndicator>
              </SelectItem>
            </SelectGroup>
          </SelectViewport>
        </SelectContent>
      </SelectPortal>
    </SelectRoot>
  </div>
</template>

<style scoped>
.grid-select {
  display: inline-flex;
  min-width: 0;
  max-width: 100%;
  align-items: center;
  gap: 12px;
}

:global(.grid-select__label) {
  flex: none;
  color: var(--muted);
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}
</style>

<style>
.grid-select__trigger {
  display: inline-flex;
  min-width: 58px;
  height: 32px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 0 10px;
  border: 1px solid var(--rule-strong);
  border-radius: 8px;
  background: var(--surface);
  color: var(--ink);
  cursor: pointer;
  font: inherit;
  text-align: left;
}

.grid-select__trigger:hover:not(:disabled) {
  border-color: var(--rule-strong);
  background: var(--panel);
}

.grid-select__trigger[aria-expanded='true'] {
  border-color: var(--accent);
}

.grid-select__trigger:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.grid-select__value {
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grid-select__chevron {
  width: 16px;
  height: 16px;
  flex: none;
  color: var(--muted);
  transition: transform 120ms ease;
}

.grid-select__trigger[aria-expanded='true'] .grid-select__chevron {
  transform: rotate(180deg);
}

.grid-select__content {
  z-index: 50;
  width: max-content;
  min-width: min(var(--reka-select-trigger-width, 0px), calc(100vw - 16px));
  max-width: min(var(--reka-select-content-available-width, calc(100vw - 16px)), calc(100vw - 16px));
  max-height: min(var(--reka-select-content-available-height, calc(100vh - 16px)), calc(100vh - 16px));
  overflow: hidden;
  border: 1px solid var(--rule-strong);
  border-radius: 12px;
  background: var(--surface);
  color: var(--ink);
  box-shadow: 0 8px 24px #00000018;
  transform-origin: var(--reka-select-content-transform-origin);
}

.grid-select__content[data-state='open'] {
  animation: grid-select-enter 120ms ease;
}

.grid-select__viewport {
  width: 100%;
  max-height: inherit;
  padding: 6px;
  overscroll-behavior: contain;
}

.grid-select__group-label {
  display: block;
  overflow: hidden;
  padding: 6px 9px 5px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grid-select__item {
  position: relative;
  display: flex;
  min-height: 36px;
  align-items: center;
  padding: 7px 34px 7px 9px;
  border-radius: 7px;
  color: var(--ink);
  cursor: pointer;
  font-size: 13px;
  line-height: 1.4;
  outline: none;
  user-select: none;
}

.grid-select__item[data-highlighted] {
  background: var(--panel);
  color: var(--ink);
}

.grid-select__item[data-state='checked'] {
  font-weight: 600;
}

.grid-select__item[data-disabled] {
  color: var(--muted);
  cursor: not-allowed;
}

.grid-select__item-text {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.grid-select__item-indicator {
  position: absolute;
  top: 50%;
  right: 10px;
  display: grid;
  width: 16px;
  height: 16px;
  place-items: center;
  transform: translateY(-50%);
}

.grid-select__item-indicator svg {
  display: block;
  width: 16px;
  height: 16px;
}

@keyframes grid-select-enter {
  from {
    opacity: 0;
    transform: scale(0.98);
  }

  to {
    opacity: 1;
    transform: scale(1);
  }
}

@media (max-width: 719px) {
  .grid-select__content {
    max-height: min(var(--reka-select-content-available-height, calc(100dvh - 16px)), calc(100dvh - 16px));
  }
}

@media (prefers-reduced-motion: reduce) {
  .grid-select__trigger,
  .grid-select__chevron {
    transition: none;
  }

  .grid-select__content[data-state='open'] {
    animation: none;
  }
}
</style>
