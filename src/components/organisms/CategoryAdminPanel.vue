<script setup>
// Gestión de categorías (permiso `categories:manage`): crear, renombrar, eliminar y decidir cuáles
// ven los demás usuarios (Visible/Oculta). Eliminar solo desvincula: los cantos NO se borran.
import { ref, onMounted } from 'vue';
import { RouterLink } from 'vue-router';
import { useCategoriesStore } from '../../stores/categories.store.js';
import { useSongsStore } from '../../stores/songs.store.js';
import BaseButton from '../atoms/BaseButton.vue';
import BaseIcon from '../atoms/BaseIcon.vue';
import BaseToggle from '../atoms/BaseToggle.vue';

const categoriesStore = useCategoriesStore();
const songsStore = useSongsStore();

const newName = ref('');
const editingId = ref(null);
const editName = ref('');
const busy = ref(false);
const errorMsg = ref('');

onMounted(() => categoriesStore.load(true)); // todas, ocultas incluidas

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
const toggleVisible = (cat, value) => mutate(() => categoriesStore.setVisible(cat.id, value));
async function remove(cat) {
  const n = cat.songCount;
  const msg = n
    ? `¿Eliminar la categoría "${cat.name}"? Se quitará de ${n} canto${n === 1 ? '' : 's'}; los cantos NO se borran.`
    : `¿Eliminar la categoría "${cat.name}"?`;
  if (!window.confirm(msg)) return;
  await mutate(() => categoriesStore.remove(cat.id));
}
</script>

<template>
  <section class="admin">
    <header class="admin__head">
      <h2>Categorías</h2>
      <p class="admin__hint">
        Crea, renombra y elimina categorías. Los demás usuarios solo ven las que marques como
        <strong>Visible</strong>; las nuevas nacen <strong>Ocultas</strong>.
      </p>
    </header>

    <form class="admin__new" @submit.prevent="create">
      <label class="visually-hidden" for="new-category">Nombre de la nueva categoría</label>
      <input
        id="new-category"
        v-model="newName"
        class="admin__input"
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

    <p v-if="errorMsg" class="admin__error" role="alert">{{ errorMsg }}</p>
    <p v-if="categoriesStore.loading && !categoriesStore.categories.length" class="admin__hint">
      Cargando…
    </p>
    <p v-else-if="categoriesStore.error" class="admin__error" role="alert">
      {{ categoriesStore.error }}
    </p>

    <ul class="admin__list">
      <li
        v-for="cat in categoriesStore.categories"
        :key="cat.id"
        class="admin__item"
        :class="{ 'admin__item--hidden': !cat.isVisible }"
      >
        <form
          v-if="editingId === cat.id"
          class="admin__edit"
          @submit.prevent="saveEdit(cat)"
          @keydown.esc="editingId = null"
        >
          <label class="visually-hidden" :for="`edit-${cat.id}`">Nuevo nombre</label>
          <input
            :id="`edit-${cat.id}`"
            v-model="editName"
            class="admin__input"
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
          <div class="admin__info">
            <span class="admin__name">{{ cat.name }}</span>
            <span class="admin__count">
              {{ cat.songCount }} {{ cat.songCount === 1 ? 'canto' : 'cantos' }}
            </span>
          </div>
          <div class="admin__actions">
            <BaseToggle
              :model-value="cat.isVisible"
              :label="cat.isVisible ? 'Visible' : 'Oculta'"
              :disabled="busy"
              @update:model-value="toggleVisible(cat, $event)"
            />
            <RouterLink
              class="admin__icon-link"
              :to="{ name: 'category-songs', params: { slug: cat.slug } }"
              :aria-label="`Ver cantos de ${cat.name}`"
            >
              <BaseIcon name="eye" :size="16" />
            </RouterLink>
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
  </section>
</template>

<style scoped>
.admin {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.admin__head h2 {
  margin: 0;
}
.admin__hint {
  margin: var(--space-1) 0 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.admin__error {
  margin: 0;
  color: var(--color-danger, #b91c1c);
  font-size: var(--font-size-sm);
}
.admin__new,
.admin__edit {
  display: flex;
  gap: var(--space-2);
  align-items: center;
  flex-wrap: wrap;
}
.admin__input {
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
.admin__input:focus {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent);
}
.admin__list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  gap: var(--space-2);
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
}
.admin__item {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  padding: var(--space-3);
}
.admin__item--hidden {
  border-style: dashed;
  background: color-mix(in srgb, var(--color-surface) 70%, var(--color-surface-2));
}
.admin__info {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-2);
}
.admin__name {
  font-weight: 600;
  overflow-wrap: anywhere;
}
.admin__count {
  flex-shrink: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.admin__actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--space-2);
}
.admin__actions > :first-child {
  margin-right: auto;
}
.admin__icon-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 40px;
  min-height: 40px;
  border-radius: var(--radius-md);
  color: var(--color-text);
}
.admin__icon-link:hover {
  background: var(--color-surface-2);
}
.admin__icon-link:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.admin__edit {
  width: 100%;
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
