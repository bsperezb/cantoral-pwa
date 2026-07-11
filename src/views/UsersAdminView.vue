<script setup>
import { ref, computed, onMounted } from 'vue';
import { useUsersStore } from '../stores/users.store.js';
import BaseButton from '../components/atoms/BaseButton.vue';
import BaseIcon from '../components/atoms/BaseIcon.vue';
import UserListItem from '../components/molecules/UserListItem.vue';
import UserFormSheet from '../components/organisms/UserFormSheet.vue';
import UserManageSheet from '../components/organisms/UserManageSheet.vue';

const usersStore = useUsersStore();
const creating = ref(false);
// Se guarda el id (no el objeto): tras cada mutación el store reemplaza la fila,
// y derivarla con computed mantiene el sheet siempre sincronizado.
const managedId = ref(null);
const managed = computed(() => usersStore.users.find((u) => u.id === managedId.value) ?? null);

onMounted(() => usersStore.load());
</script>

<template>
  <section class="users-admin">
    <header class="users-admin__header">
      <div>
        <h2 class="users-admin__title">Usuarios</h2>
        <p class="users-admin__subtitle">
          {{ usersStore.users.length }} en total ·
          {{ usersStore.users.filter((u) => u.isActive).length }} activos
        </p>
      </div>
      <BaseButton variant="primary" @click="creating = true">
        <BaseIcon name="plus" :size="16" />
        Nuevo
      </BaseButton>
    </header>

    <p v-if="usersStore.loading" class="users-admin__status">Cargando usuarios…</p>

    <template v-else-if="usersStore.error">
      <p class="users-admin__status users-admin__status--error" role="alert">
        {{ usersStore.error }}
      </p>
      <BaseButton variant="secondary" @click="usersStore.load()">Reintentar</BaseButton>
    </template>

    <p v-else-if="usersStore.users.length === 0" class="users-admin__status">
      Aún no hay usuarios. Crea el primero con “Nuevo”.
    </p>

    <ul v-else class="users-admin__list">
      <UserListItem
        v-for="user in usersStore.users"
        :key="user.id"
        :user="user"
        @manage="managedId = $event.id"
      />
    </ul>

    <UserFormSheet :open="creating" @close="creating = false" />
    <UserManageSheet :user="managed" @close="managedId = null" />
  </section>
</template>

<style scoped>
.users-admin {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.users-admin__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
}
.users-admin__title {
  margin: 0;
  font-size: var(--font-size-xl);
}
.users-admin__subtitle {
  margin: 2px 0 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.users-admin__status {
  text-align: center;
  color: var(--color-text-muted);
  padding-block: var(--space-6);
  margin: 0;
}
.users-admin__status--error {
  color: var(--color-danger);
}
.users-admin__list {
  list-style: none;
  margin: 0;
  padding: 0;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}
.users-admin__list :deep(li:last-child) {
  border-bottom: none;
}
</style>
