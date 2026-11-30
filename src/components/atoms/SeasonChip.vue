<script setup>
// Chip de tiempo litúrgico: punto de color + NOMBRE siempre (el color nunca va solo) y borde del color
// de la tinta, para que los tonos claros (blanco de Navidad, dorado de Pascua) se vean sobre cualquier fondo.
import { computed } from 'vue';
import { seasonBySlug, seasonVars } from '../../services/liturgicalSeasons.js';

const props = defineProps({ season: { type: String, default: null } });

const info = computed(() => seasonBySlug(props.season));
const style = computed(() => {
  if (!info.value) return {};
  const v = seasonVars(info.value.slug);
  return { '--chip-dot': v.dot, '--chip-ink': v.ink };
});
</script>

<template>
  <span v-if="info" class="season-chip" :style="style">
    <span class="season-chip__dot" aria-hidden="true" />
    {{ info.name }}
  </span>
</template>

<style scoped>
.season-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 2px var(--space-2);
  border: 1px solid color-mix(in srgb, var(--chip-ink) 45%, transparent);
  border-radius: var(--radius-full);
  background: color-mix(in srgb, var(--chip-ink) 10%, transparent);
  color: var(--chip-ink);
  font-size: var(--font-size-xs);
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
}
.season-chip__dot {
  flex: none;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--chip-dot);
  border: 1px solid var(--chip-ink);
}
</style>
