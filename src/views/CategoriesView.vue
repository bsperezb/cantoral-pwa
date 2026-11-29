<script setup>
// Categorías: cualquiera filtra cantos por categoría; con `categories:manage` además se crean,
// renombran y eliminan (eliminar solo desvincula: los cantos NO se borran).
import { ref, computed, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useCategoriesStore } from '../stores/categories.store.js';
import { useSongsStore } from '../stores/songs.store.js';
import { useAuthStore } from '../stores/auth.store.js';
import BaseButton from '../components/atoms/BaseButton.vue';
import BaseIcon from '../components/atoms/BaseIcon.vue';
import SongList from '../components/organisms/SongList.vue';

const categoriesStore = useCategoriesStore();
const songsStore = useSongsStore();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const canManage = computed(() => auth.can('categories:manage'));

// La categoría elegida vive en la URL (?c=slug): "Volver" desde un canto regresa al mismo filtro.
const selectedSlug = computed(() => (typeof route.query.c === 'string' ? route.query.c : null));
const selected = computed(
  () => categoriesStore.categories.find((c) => c.slug === selectedSlug.value) ?? null
);
const songs = computed(() =>
  selected.value
    ? songsStore.manifest.filter((s) => (s.categories ?? []).includes(selected.value.slug))
    : []
);
const select = (cat) =>
  router.replace({ query: selectedSlug.value === cat.slug ? {} : { c: cat.slug } });

const newName = ref('');
const editingId = ref(null);
const editName = ref('');
const busy = ref(false);
const errorMsg = ref('');

onMounted(async () => {
  await Promise.all([
    categoriesStore.load(),
    songsStore.manifest.length || songsStore.loadManifest(),
  ]);
});

// Tras cambiar una categoría se refresca el catálogo: los nombres de los cantos cambian.
async function mutate(action) {
  busy.value = true;
  errorMsg.value = '';
  try {
    await action();
    await songsStore.loadManifest();
    return true;
  } catch (err) {
    errorMsg.value = err?.message ?? 'No se pudo completar la acción.';
    return false;
  } finally {
    busy.value = false;
  }
}

async function create() {
  const name = newName.value.trim();
  if (!name) return;
  if (await mutate(() => categoriesStore.create(name))) newName.value = '';
}
function startEdit(cat) {
  editingId.value = cat.id;
  editName.value = cat.name;
  errorMsg.value = '';
}
async function saveEdit(cat) {
  const name = editName.value.trim();
  if (!name) return;
  if (name === cat.name || (await mutate(() => categoriesStore.rename(cat.id, name)))) {
    editingId.value = null;
  }
}
async function remove(cat) {
  const n = cat.songCount;
  const msg = n
    ? `¿Eliminar la categoría "${cat.name}"? Se quitará de ${n} canto${n === 1 ? '' : 's'}; los cantos NO se borran.`
    : `¿Eliminar la categoría "${cat.name}"?`;
  if (!window.confirm(msg)) return;
  if ((await mutate(() => categoriesStore.remove(cat.id))) && selectedSlug.value === cat.slug) {
    router.replace({ query: {} });
  }
}
</script>

<template>
  <section class="categories">
    <header class="categories__head">
      <h2>Categorías</h2>
      <p class="categories__hint">
        Toca una categoría para ver sus cantos.
        <span v-if="canManage">Puedes crear, renombrar o eliminar categorías.</span>
      </p>
    </header>

    <form v-if="canManage" class="categories__new" @submit.prevent="create">
      <label class="visually-hidden" for="new-category">Nombre de la nueva categoría</label>
      <input
        id="new-category"
        v-model="newName"
        class="categories__input"
        type="text"
        maxlength="80"
        placeholder="Nueva categoría (p. ej. Pascua)"
        autocomplete="off"
      />
      <BaseButton variant="primary" type="submit" :disabled="busy || !newName.trim()">
        <BaseIcon name="plus" :size="18" />
        Crear
      </BaseButton>
    </form>

    <p v-if="errorMsg" class="categories__error" role="alert">{{ errorMsg }}</p>
    <p
      v-if="categoriesStore.loading && !categoriesStore.categories.length"
      class="categories__hint"
    >
      Cargando…
    </p>
    <p v-else-if="categoriesStore.error" class="categories__error" role="alert">
      {{ categoriesStore.error }}
    </p>

    <ul class="categories__list">
      <li
        v-for="cat in categoriesStore.categories"
        :key="cat.id"
        class="categories__item"
        :class="{ 'categories__item--active': selectedSlug === cat.slug }"
      >
        <form
          v-if="editingId === cat.id"
          class="categories__edit"
          @submit.prevent="saveEdit(cat)"
          @keydown.esc="editingId = null"
        >
          <label class="visually-hidden" :for="`edit-${cat.id}`">Nuevo nombre</label>
          <input
            :id="`edit-${cat.id}`"
            v-model="editName"
            class="categories__input"
            type="text"
            maxlength="80"
            autofocus
          />
          <BaseButton
            variant="primary"
            size="sm"
            type="submit"
            :disabled="busy || !editName.trim()"
          >
            Guardar
          </BaseButton>
          <BaseButton variant="ghost" size="sm" @click="editingId = null">Cancelar</BaseButton>
        </form>

        <template v-else>
          <button
            type="button"
            class="categories__pick"
            :aria-pressed="selectedSlug === cat.slug"
            @click="select(cat)"
          >
            <span class="categories__name">{{ cat.name }}</span>
            <span class="categories__count">
              {{ cat.songCount }} {{ cat.songCount === 1 ? 'canto' : 'cantos' }}
            </span>
          </button>
          <div v-if="canManage" class="categories__actions">
            <BaseButton
              variant="ghost"
              size="sm"
              icon-only
              :aria-label="`Renombrar ${cat.name}`"
              :disabled="busy"
              @click="startEdit(cat)"
            >
              <BaseIcon name="pencil" :size="16" />
            </BaseButton>
            <BaseButton
              variant="danger"
              size="sm"
              icon-only
              :aria-label="`Eliminar ${cat.name}`"
              :disabled="busy"
              @click="remove(cat)"
            >
              <BaseIcon name="trash" :size="16" />
            </BaseButton>
          </div>
        </template>
      </li>
    </ul>

    <section v-if="selected" class="categories__songs" aria-live="polite">
      <h3>
        {{ selected.name }} · {{ songs.length }} {{ songs.length === 1 ? 'canto' : 'cantos' }}
      </h3>
      <SongList v-if="songs.length" :songs="songs" />
      <p v-else class="categories__hint">Todavía no hay cantos en esta categoría.</p>
    </section>
  </section>
</template>

<style scoped>
.categories {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.categories__head h2 {
  margin: 0;
}
.categories__hint {
  margin: var(--space-1) 0 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.categories__error {
  margin: 0;
  color: var(--color-danger, #b91c1c);
  font-size: var(--font-size-sm);
}
.categories__new,
.categories__edit {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  flex-wrap: wrap;
}
.categories__input {
  flex: 1 1 180px;
  min-width: 0;
  min-height: 44px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  padding: var(--space-2) var(--space-4);
  font-size: var(--font-size-base);
}
.categories__input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
}
.categories__list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: var(--space-2);
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
}
.categories__item {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding-right: var(--space-2);
  min-height: 56px;
}
.categories__item--active {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--color-primary) 25%, transparent);
}
.categories__pick {
  flex: 1;
  min-width: 0;
  min-height: 56px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 2px;
  padding: var(--space-2) var(--space-3);
  text-align: left;
  color: var(--color-text);
  cursor: pointer;
  border-radius: var(--radius-md);
}
.categories__pick:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: -2px;
}
.categories__name {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.categories__count {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.categories__actions {
  display: flex;
  gap: var(--space-1);
}
.categories__edit {
  padding: var(--space-2);
  width: 100%;
}
.categories__songs h3 {
  margin: 0 0 var(--space-2);
  font-size: var(--font-size-base);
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
