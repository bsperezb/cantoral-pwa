<script setup>
// Tarjetas de categorías para usuarios SIN permiso de gestión: solo las que un gestor marcó visibles.
// Dos por fila en móvil; al tocar una se abre la página con sus cantos.
import { onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { useCategoriesStore } from '../../stores/categories.store.js';
import { useSongsStore } from '../../stores/songs.store.js';

const categoriesStore = useCategoriesStore();
const songsStore = useSongsStore();

onMounted(() => {
  categoriesStore.load(false);
  if (!songsStore.manifest.length) songsStore.loadManifest(); // para la página de cantos
});
</script>

<template>
  <section class="cards">
    <h2>Categorías</h2>

    <p v-if="categoriesStore.loading && !categoriesStore.categories.length" class="cards__hint">
      Cargando…
    </p>
    <p v-else-if="categoriesStore.error" class="cards__error" role="alert">
      {{ categoriesStore.error }}
    </p>
    <p v-else-if="!categoriesStore.categories.length" class="cards__hint">
      Aún no hay categorías disponibles.
    </p>

    <ul v-else class="cards__grid">
      <li v-for="cat in categoriesStore.categories" :key="cat.id">
        <RouterLink
          class="cards__card"
          :to="{ name: 'category-songs', params: { slug: cat.slug } }"
        >
          <span class="cards__name">{{ cat.name }}</span>
          <span class="cards__count">
            {{ cat.songCount }} {{ cat.songCount === 1 ? 'canto' : 'cantos' }}
          </span>
        </RouterLink>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.cards {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.cards h2 {
  margin: 0;
}
.cards__hint {
  margin: 0;
  color: var(--color-text-muted);
}
.cards__error {
  margin: 0;
  color: var(--color-danger, #b91c1c);
}
.cards__grid {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: var(--space-3);
  /* 2 por fila en móvil */
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.cards__card {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-1);
  min-height: 96px;
  height: 100%;
  padding: var(--space-3);
  text-align: center;
  color: var(--color-text);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
  transition:
    border-color var(--transition-fast),
    box-shadow var(--transition-fast);
}
.cards__card:hover {
  border-color: var(--color-primary);
}
.cards__card:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.cards__name {
  font-weight: 600;
  font-size: var(--font-size-base);
  overflow-wrap: anywhere;
}
.cards__count {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
@media (min-width: 640px) {
  .cards__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (min-width: 900px) {
  .cards__grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
