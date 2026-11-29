<script setup>
import { computed, onMounted, ref } from 'vue';
import { useSongsStore } from '../stores/songs.store.js';
import { useCategoriesStore } from '../stores/categories.store.js';
import { useSearch } from '../composables/useSearch.js';
import SearchBar from '../components/molecules/SearchBar.vue';
import CategoryFilter from '../components/molecules/CategoryFilter.vue';
import SongList from '../components/organisms/SongList.vue';

const songsStore = useSongsStore();
const categoriesStore = useCategoriesStore();
const selectedCategory = ref(null);
const downloadedIds = ref(new Set());

// La búsqueda corre sobre el manifest completo (local + FTS remota por letra);
// el filtro de categoría se aplica DESPUÉS, sobre el resultado combinado.
const { query, results, searching } = useSearch(
  computed(() => songsStore.manifest),
  (q) => songsStore.searchSongs(q)
);

const visibleSongs = computed(() => {
  if (!selectedCategory.value) return results.value;
  // `categories` (slugs); los catálogos cacheados antes del cambio solo traen `tags`.
  return results.value.filter((s) =>
    (s.categories ?? s.tags ?? []).includes(selectedCategory.value)
  );
});

onMounted(async () => {
  await songsStore.loadManifest();
  await categoriesStore.load();
  downloadedIds.value = await songsStore.repo.downloadedIds();
});
</script>

<template>
  <div class="home">
    <SearchBar v-model="query" />

    <CategoryFilter
      :categories="categoriesStore.categories"
      :selected-id="selectedCategory"
      @select="selectedCategory = $event"
    />

    <p v-if="songsStore.loadingManifest" class="home__status">Cargando cantos…</p>
    <p v-else-if="songsStore.error" class="home__status home__status--error">
      {{ songsStore.error }}
    </p>

    <template v-else>
      <p v-if="searching" class="home__searching" role="status">Buscando en las letras…</p>
      <SongList :songs="visibleSongs" :downloaded-ids="downloadedIds" />
    </template>
  </div>
</template>

<style scoped>
.home {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.home__status {
  text-align: center;
  color: var(--color-text-muted);
  padding-block: var(--space-6);
}
.home__status--error {
  color: var(--color-danger);
}
.home__searching {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  text-align: center;
}
</style>
