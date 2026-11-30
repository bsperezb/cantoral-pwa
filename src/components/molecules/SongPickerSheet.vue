<script setup>
// Buscador de cantos para añadir a un momento del repertorio: texto + filtro por categorías (unión).
// Todo se filtra en el cliente sobre el catálogo ya cargado (funciona sin conexión).
import { computed, ref, watch, nextTick } from 'vue';
import { filterSongs } from '../../services/songFilter.js';
import BottomSheet from './BottomSheet.vue';
import CategoryMultiSelect from './CategoryMultiSelect.vue';
import BaseButton from '../atoms/BaseButton.vue';
import BaseIcon from '../atoms/BaseIcon.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  songs: { type: Array, default: () => [] }, // [{ id, title, artist, categories[] (slugs) }]
  categories: { type: Array, default: () => [] }, // [{ slug, name }] candidatas para el filtro
  excludedIds: { type: Array, default: () => [] },
  title: { type: String, default: 'Añadir canto' },
});
const emit = defineEmits(['close', 'select']);

const query = ref('');
const selectedCats = ref([]);
const inputRef = ref(null);

const excluded = computed(() => new Set(props.excludedIds));

// Solo se ofrecen categorías con al menos un canto en el catálogo: un chip que da cero resultados no sirve.
const options = computed(() => {
  const withSongs = new Set(props.songs.flatMap((s) => s.categories ?? []));
  return props.categories
    .filter((c) => withSongs.has(c.slug))
    .map((c) => ({ slug: c.slug, name: c.name }));
});

const filtered = computed(() =>
  filterSongs(props.songs, {
    query: query.value,
    categories: selectedCats.value,
    excluded: excluded.value,
  })
);
const filtering = computed(() => !!query.value.trim() || selectedCats.value.length > 0);

function clearFilters() {
  query.value = '';
  selectedCats.value = [];
}

watch(
  () => props.open,
  (v) => {
    if (v) {
      clearFilters();
      nextTick(() => inputRef.value?.focus());
    }
  }
);
</script>

<template>
  <BottomSheet :open="open" :title="title" @close="emit('close')">
    <div class="picker__filters">
      <div class="picker__search">
        <BaseIcon name="search" :size="16" />
        <input
          ref="inputRef"
          v-model="query"
          type="search"
          placeholder="Buscar canto…"
          aria-label="Buscar canto"
          class="picker__input"
        />
      </div>
      <CategoryMultiSelect
        v-if="options.length"
        v-model="selectedCats"
        :options="options"
        label="Filtrar por categorías"
        placeholder="Escribe una categoría…"
      />
    </div>

    <span class="visually-hidden" role="status" aria-live="polite">
      {{ filtered.length }} {{ filtered.length === 1 ? 'canto' : 'cantos' }}
    </span>

    <ul v-if="filtered.length" class="picker__list">
      <li v-for="song in filtered" :key="song.id">
        <button type="button" class="picker__item" @click="emit('select', song.id)">
          <div class="picker__item-info">
            <p class="picker__item-title">{{ song.title }}</p>
            <p v-if="song.artist" class="picker__item-artist">{{ song.artist }}</p>
          </div>
          <BaseIcon name="plus" :size="18" />
        </button>
      </li>
    </ul>
    <div v-else class="picker__empty">
      <p>{{ filtering ? 'Ningún canto coincide con el filtro.' : 'No hay cantos para añadir.' }}</p>
      <BaseButton v-if="filtering" variant="secondary" size="sm" @click="clearFilters">
        Quitar filtros
      </BaseButton>
    </div>
  </BottomSheet>
</template>

<style scoped>
/* El sheet hace scroll como una sola región; la búsqueda y los filtros quedan fijos arriba. */
.picker__filters {
  position: sticky;
  top: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-2);
  background: var(--color-surface);
}
.picker__search {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  background: var(--color-bg);
}
.picker__input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font: inherit;
  color: var(--color-text);
  min-height: 32px;
}
.picker__list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.picker__item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-3);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text);
  min-height: 56px;
}
.picker__item:hover {
  background: var(--color-surface-2);
}
.picker__item-info {
  text-align: left;
  min-width: 0;
}
.picker__item-title {
  margin: 0;
  font-weight: 600;
  font-size: var(--font-size-base);
}
.picker__item-artist {
  margin: 2px 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.picker__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-5);
  text-align: center;
  color: var(--color-text-muted);
}
.picker__empty p {
  margin: 0;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
