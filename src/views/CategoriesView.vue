<script setup>
// Pestaña Categorías: gestión para quien tenga `categories:manage`; tarjetas para el resto.
import { ref, onMounted } from 'vue';
import { useAuthStore } from '../stores/auth.store.js';
import CategoryAdminPanel from '../components/organisms/CategoryAdminPanel.vue';
import CategoryCards from '../components/organisms/CategoryCards.vue';

const auth = useAuthStore();
const ready = ref(false); // evita parpadear tarjetas → gestión mientras se resuelve la sesión

onMounted(async () => {
  await auth.ensureLoaded();
  ready.value = true;
});
</script>

<template>
  <p v-if="!ready" class="categories-loading">Cargando…</p>
  <CategoryAdminPanel v-else-if="auth.can('categories:manage')" />
  <CategoryCards v-else />
</template>

<style scoped>
.categories-loading {
  color: var(--color-text-muted);
}
</style>
