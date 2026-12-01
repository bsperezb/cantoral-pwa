<script setup>
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import BaseIcon from '../atoms/BaseIcon.vue';
import { useAuthStore } from '../../stores/auth.store.js';

const emit = defineEmits(['navigate']);
const route = useRoute();
const auth = useAuthStore();

// Ítems públicos (siempre visibles) + ítems que se desbloquean por permiso.
const items = computed(() => {
  const list = [
    { name: 'home', label: 'Inicio', icon: 'home', match: ['home', 'song-detail'] },
    { name: 'categories', label: 'Categorías', icon: 'layers', match: ['categories'] },
    {
      name: 'repertoires',
      label: 'Repertorios',
      icon: 'list-music',
      match: ['repertoires', 'repertoire-edit', 'repertoire-present'],
    },
    { name: 'offline-manager', label: 'Descargas', icon: 'download', match: ['offline-manager'] },
  ];
  if (auth.isAuthenticated) {
    list.push({
      name: 'teams',
      label: 'Equipos de música',
      icon: 'users',
      match: ['teams', 'team-detail'],
    });
  }
  if (auth.can('songs:create')) {
    list.push({
      name: 'song-new',
      label: 'Crear canto',
      icon: 'file-plus',
      match: ['song-new', 'song-edit'],
      highlight: true,
    });
  }
  if (auth.can('users:manage')) {
    list.push({ name: 'users-admin', label: 'Usuarios', icon: 'users', match: ['users-admin'] });
  }
  list.push({ name: 'settings', label: 'Ajustes', icon: 'settings', match: ['settings'] });
  return list;
});

function isActive(item) {
  return route.matched.some((r) => item.match.includes(r.name));
}
</script>

<template>
  <nav class="drawer" aria-label="Navegación principal">
    <RouterLink
      v-for="item in items"
      :key="item.name"
      :to="{ name: item.name }"
      class="drawer__item"
      :class="{ 'drawer__item--active': isActive(item), 'drawer__item--highlight': item.highlight }"
      @click="emit('navigate')"
    >
      <BaseIcon :name="item.icon" :size="22" />
      <span class="drawer__label">{{ item.label }}</span>
    </RouterLink>
  </nav>
</template>

<style scoped>
.drawer {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
}
.drawer__item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-3);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  font-size: var(--font-size-base);
  font-weight: 500;
  text-decoration: none;
  min-height: 48px;
  transition:
    background var(--transition-fast),
    color var(--transition-fast);
}
.drawer__item:hover {
  background: var(--color-surface-2);
  color: var(--color-text);
}
.drawer__item--active {
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary);
  font-weight: 700;
}
.drawer__item--highlight {
  color: var(--color-primary);
}
.drawer__item--highlight.drawer__item--active {
  background: var(--color-primary);
  color: var(--color-primary-contrast);
}
.drawer__label {
  white-space: nowrap;
}
</style>
