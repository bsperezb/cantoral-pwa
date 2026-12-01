<script setup>
// Repertorio dentro de un equipo (resumen que manda `GET /teams/:id`, sin los cantos). Presentar siempre;
// Editar y Quitar según permiso. Quitar solo lo saca del equipo: sigue en la cuenta de su dueño.
import { TEMPLATES } from '../../services/repertoireTemplates.js';
import BaseIcon from '../atoms/BaseIcon.vue';

const props = defineProps({
  entry: { type: Object, required: true },
  mine: { type: Boolean, default: false }, // ¿es un repertorio de la persona que mira?
  canEdit: { type: Boolean, default: false },
});
defineEmits(['present', 'edit', 'remove']);

const template = TEMPLATES[props.entry.templateType] ?? TEMPLATES.blank;
</script>

<template>
  <article class="card">
    <div class="card__info">
      <h3 class="card__title">{{ entry.name }}</h3>
      <p class="card__sub">
        {{ mine ? 'Tuyo' : `De ${entry.ownerName}` }} · {{ entry.momentCount }}
        {{ entry.momentCount === 1 ? 'momento' : 'momentos' }}
        · {{ template.name }}
      </p>
    </div>
    <div class="card__actions">
      <button type="button" class="btn btn--primary" @click="$emit('present')">
        <BaseIcon name="play" :size="14" />
        Presentar
      </button>
      <button v-if="canEdit" type="button" class="btn" @click="$emit('edit')">
        <BaseIcon name="pencil" :size="14" />
        Editar
      </button>
      <button
        v-if="entry.canRemove"
        type="button"
        class="btn btn--quiet"
        :aria-label="`Quitar ${entry.name} del equipo`"
        @click="$emit('remove')"
      >
        <BaseIcon name="close" :size="14" />
        Quitar
      </button>
    </div>
  </article>
</template>

<style scoped>
.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}
.card__title {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: 700;
  color: var(--color-text);
  overflow-wrap: anywhere;
}
.card__sub {
  margin: 2px 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.card__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text);
  font-size: var(--font-size-sm);
  font-weight: 600;
  transition: background var(--transition-fast);
}
.btn:hover {
  background: var(--color-surface-2);
}
.btn--primary {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: var(--color-primary-contrast);
}
.btn--primary:hover {
  background: var(--color-primary-hover);
}
.btn--quiet {
  border-color: transparent;
  color: var(--color-text-muted);
  margin-left: auto;
}
</style>
