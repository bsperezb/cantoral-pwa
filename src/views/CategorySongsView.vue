<script setup>
// Cantos de una categoría (/categorias/:slug). Funciona sobre el catálogo local (también offline).
// Los usuarios solo llegan a categorías visibles; un gestor puede abrir también las ocultas.
import { ref, computed, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { useAuthStore } from '../stores/auth.store.js';
import { useCategoriesStore } from '../stores/categories.store.js';
import { useSongsStore } from '../stores/songs.store.js';
import BaseIcon from '../components/atoms/BaseIcon.vue';
import SongList from '../components/organisms/SongList.vue';

const props = defineProps({ slug: { type: String, required: true } });

const auth = useAuthStore();
const categoriesStore = useCategoriesStore();
const songsStore = useSongsStore();

const ready = ref(false);
const category = computed(() => categoriesStore.categories.find((c) => c.slug === props.slug));
const songs = computed(() =>
  songsStore.manifest.filter((s) => (s.categories ?? []).includes(props.slug))
);

onMounted(async () => {
  await auth.ensureLoaded();
  await Promise.all([
    categoriesStore.load(auth.can('categories:manage')),
    songsStore.manifest.length || songsStore.loadManifest(),
  ]);
  ready.value = true;
});
</script>

<template>
  <section class="cat-songs">
    <RouterLink :to="{ name: 'categories' }" class="cat-songs__back">
      <BaseIcon name="back" :size="20" />
      <span>Categorías</span>
    </RouterLink>

    <p v-if="!ready" class="cat-songs__hint">Cargando…</p>

    <template v-else-if="category">
      <header>
        <h2>{{ category.name }}</h2>
        <p class="cat-songs__hint">
          {{ songs.length }} {{ songs.length === 1 ? 'canto' : 'cantos' }}
        </p>
      </header>
      <SongList v-if="songs.length" :songs="songs" :link-query="{ cat: slug }" />
      <p v-else class="cat-songs__hint">Todavía no hay cantos en esta categoría.</p>
    </template>

    <div v-else class="cat-songs__missing" role="status">
      <p>Esta categoría no está disponible.</p>
      <RouterLink :to="{ name: 'categories' }">Ver todas las categorías</RouterLink>
    </div>
  </section>
</template>

<style scoped>
.cat-songs {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}
.cat-songs h2 {
  margin: 0;
}
.cat-songs__back {
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  min-height: 44px;
  align-self: flex-start;
  color: var(--color-text-muted);
  font-weight: 500;
}
.cat-songs__hint {
  margin: var(--space-1) 0 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.cat-songs__missing {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-block: var(--space-6);
  text-align: center;
  color: var(--color-text-muted);
}
</style>
