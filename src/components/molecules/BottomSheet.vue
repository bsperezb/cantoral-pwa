<script setup>
import { watch, onBeforeUnmount } from 'vue';
import BaseIcon from '../atoms/BaseIcon.vue';

/**
 * Sheet inferior genérico (móvil-first): overlay + panel deslizable con título
 * y cierre por botón, click fuera o Escape. El contenido va por slot.
 */
const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
});
const emit = defineEmits(['close']);

function onKey(e) {
  if (e.key === 'Escape') emit('close');
}
watch(
  () => props.open,
  (v) => {
    if (v) document.addEventListener('keydown', onKey);
    else document.removeEventListener('keydown', onKey);
  }
);
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <Teleport to="body">
    <Transition name="sheet">
      <div
        v-if="open"
        class="sheet"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        @click.self="emit('close')"
      >
        <div class="sheet__panel">
          <header class="sheet__head">
            <h2 class="sheet__title">{{ title }}</h2>
            <button type="button" class="sheet__close" aria-label="Cerrar" @click="emit('close')">
              <BaseIcon name="close" :size="20" />
            </button>
          </header>
          <div class="sheet__body">
            <slot />
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.sheet {
  position: fixed;
  inset: 0;
  background: rgb(0 0 0 / 0.5);
  z-index: 1000;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}
.sheet__panel {
  background: var(--color-surface);
  width: 100%;
  max-width: var(--content-max-width, 640px);
  max-height: 90dvh;
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  display: flex;
  flex-direction: column;
  padding: var(--space-3) var(--space-4) var(--space-5);
  gap: var(--space-3);
}
.sheet__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
}
.sheet__title {
  margin: 0;
  font-size: var(--font-size-lg);
  font-weight: 700;
  color: var(--color-text);
}
.sheet__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  background: transparent;
}
.sheet__close:hover {
  background: var(--color-surface-2);
}
.sheet__body {
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.sheet-enter-active,
.sheet-leave-active {
  transition: opacity var(--transition-fast);
}
.sheet-enter-active .sheet__panel,
.sheet-leave-active .sheet__panel {
  transition: transform var(--transition-normal, 250ms) ease-out;
}
.sheet-enter-from,
.sheet-leave-to {
  opacity: 0;
}
.sheet-enter-from .sheet__panel,
.sheet-leave-to .sheet__panel {
  transform: translateY(100%);
}
@media (prefers-reduced-motion: reduce) {
  .sheet-enter-active,
  .sheet-leave-active,
  .sheet-enter-active .sheet__panel,
  .sheet-leave-active .sheet__panel {
    transition: none;
  }
}
@media (min-width: 768px) {
  .sheet {
    align-items: center;
    padding: var(--space-4);
  }
  .sheet__panel {
    border-radius: var(--radius-lg);
    max-height: 80dvh;
  }
}
</style>
