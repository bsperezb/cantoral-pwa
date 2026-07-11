<script setup>
/**
 * Lista de roles seleccionables (checkboxes) desde el catálogo del backend.
 * v-model = array de nombres de rol seleccionados.
 */
const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  /** @type {Array<{ name:string, description:string }>} */
  roles: { type: Array, required: true },
  disabled: { type: Boolean, default: false },
});
const emit = defineEmits(['update:modelValue']);

function toggle(name, checked) {
  const next = checked
    ? [...new Set([...props.modelValue, name])]
    : props.modelValue.filter((r) => r !== name);
  emit('update:modelValue', next);
}
</script>

<template>
  <fieldset class="role-list" :disabled="disabled">
    <legend class="role-list__legend">Roles</legend>
    <label v-for="role in roles" :key="role.name" class="role-list__item">
      <input
        type="checkbox"
        class="role-list__checkbox"
        :checked="modelValue.includes(role.name)"
        @change="toggle(role.name, $event.target.checked)"
      />
      <span class="role-list__text">
        <span class="role-list__name">{{ role.name }}</span>
        <span v-if="role.description" class="role-list__description">{{ role.description }}</span>
      </span>
    </label>
  </fieldset>
</template>

<style scoped>
.role-list {
  border: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.role-list:disabled {
  opacity: 0.5;
}
.role-list__legend {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
  font-weight: 500;
  padding: 0;
  margin-bottom: var(--space-1);
}
.role-list__item {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  min-height: 48px;
  cursor: pointer;
}
.role-list__item:has(.role-list__checkbox:checked) {
  border-color: var(--color-primary);
  background: color-mix(in srgb, var(--color-primary) 8%, transparent);
}
.role-list__checkbox {
  width: 18px;
  height: 18px;
  margin-top: 3px;
  accent-color: var(--color-primary);
  flex-shrink: 0;
}
.role-list__checkbox:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.role-list__text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.role-list__name {
  font-weight: 600;
  color: var(--color-text);
  font-size: var(--font-size-sm);
}
.role-list__description {
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
</style>
