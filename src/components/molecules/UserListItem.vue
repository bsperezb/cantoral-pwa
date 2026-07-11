<script setup>
import BaseIcon from '../atoms/BaseIcon.vue';
import BaseTag from '../atoms/BaseTag.vue';

defineProps({
  /** @type {{ id:string, name:string, email:string, isActive:boolean, roles:string[] }} */
  user: { type: Object, required: true },
});
const emit = defineEmits(['manage']);
</script>

<template>
  <li class="user-item" :class="{ 'user-item--inactive': !user.isActive }">
    <div class="user-item__avatar" aria-hidden="true">
      <BaseIcon name="user" :size="20" />
    </div>

    <div class="user-item__info">
      <p class="user-item__name">
        {{ user.name }}
        <span v-if="!user.isActive" class="user-item__status">
          <BaseIcon name="minus" :size="12" />
          Deshabilitado
        </span>
      </p>
      <p class="user-item__email">{{ user.email }}</p>
      <div v-if="user.roles.length" class="user-item__roles">
        <BaseTag v-for="role in user.roles" :key="role">{{ role }}</BaseTag>
      </div>
    </div>

    <button
      type="button"
      class="user-item__manage"
      :aria-label="`Gestionar a ${user.name}`"
      @click="emit('manage', user)"
    >
      <BaseIcon name="pencil" :size="18" />
    </button>
  </li>
</template>

<style scoped>
.user-item {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
  min-height: 64px;
}
.user-item--inactive .user-item__name,
.user-item--inactive .user-item__email {
  color: var(--color-text-muted);
}
.user-item__avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 50%;
  background: color-mix(in srgb, var(--color-primary) 12%, transparent);
  color: var(--color-primary);
}
.user-item--inactive .user-item__avatar {
  background: var(--color-surface-2);
  color: var(--color-text-muted);
}
.user-item__info {
  flex: 1;
  min-width: 0;
}
.user-item__name {
  margin: 0;
  font-weight: 600;
  color: var(--color-text);
  display: flex;
  align-items: center;
  gap: var(--space-2);
  flex-wrap: wrap;
}
.user-item__status {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: var(--font-size-xs, 0.75rem);
  font-weight: 600;
  color: var(--color-danger);
  border: 1px solid color-mix(in srgb, var(--color-danger) 40%, transparent);
  border-radius: var(--radius-full);
  padding: 1px var(--space-2);
}
.user-item__email {
  margin: 2px 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.user-item__roles {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: var(--space-1);
}
.user-item__manage {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  flex-shrink: 0;
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  background: transparent;
}
.user-item__manage:hover {
  background: var(--color-surface-2);
  color: var(--color-text);
}
</style>
