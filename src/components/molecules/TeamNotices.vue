<script setup>
// Avisos de los equipos: sin conexión (solo lectura), error al cargar y error de una acción.
// Los errores se anuncian a los lectores de pantalla (`role="alert"`); el de acción se puede cerrar.
import { useTeamsStore } from '../../stores/teams.store.js';
import BaseIcon from '../atoms/BaseIcon.vue';

const store = useTeamsStore();
</script>

<template>
  <div v-if="store.offline || store.loadError || store.actionError" class="notices">
    <p v-if="store.offline" class="notice notice--info" role="status">
      <BaseIcon name="wifi-off" :size="14" />
      <span>Sin conexión: puedes ver los equipos y presentar, pero no modificarlos.</span>
    </p>
    <p v-if="store.loadError" class="notice notice--error" role="alert">
      <BaseIcon name="info" :size="14" />
      <span>{{ store.loadError }}</span>
    </p>
    <p v-if="store.actionError" class="notice notice--error" role="alert">
      <BaseIcon name="info" :size="14" />
      <span>{{ store.actionError }}</span>
      <button
        type="button"
        class="notice__close"
        aria-label="Cerrar aviso"
        @click="store.dismissError()"
      >
        <BaseIcon name="close" :size="14" />
      </button>
    </p>
  </div>
</template>

<style scoped>
.notices {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.notice {
  display: flex;
  align-items: flex-start;
  gap: var(--space-2);
  margin: 0;
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  font-size: var(--font-size-sm);
  font-weight: 500;
}
.notice > span {
  flex: 1;
  min-width: 0;
}
.notice--info {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary);
}
.notice--error {
  background: color-mix(in srgb, var(--color-danger) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--color-danger) 45%, transparent);
  color: var(--color-text);
}
.notice--error :deep(svg) {
  color: var(--color-danger);
  flex: none;
  margin-top: 2px;
}
.notice__close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-3)) calc(-1 * var(--space-2)) 0;
  background: transparent;
  color: var(--color-text-muted);
}
</style>
