<script setup>
import { ref, computed, watch } from 'vue';
import BottomSheet from '../molecules/BottomSheet.vue';
import RoleChecklist from '../molecules/RoleChecklist.vue';
import BaseInput from '../atoms/BaseInput.vue';
import BaseButton from '../atoms/BaseButton.vue';
import { useUsersStore } from '../../stores/users.store.js';

/** Sheet de creación de usuario (solo admin). */
const props = defineProps({
  open: { type: Boolean, default: false },
});
const emit = defineEmits(['close', 'created']);
const usersStore = useUsersStore();

const name = ref('');
const email = ref('');
const password = ref('');
const selectedRoles = ref(['creador']);
const saving = ref(false);
const errorMsg = ref('');

const canSave = computed(
  () =>
    !saving.value &&
    name.value.trim().length >= 2 &&
    email.value.includes('@') &&
    password.value.length >= 8 &&
    selectedRoles.value.length > 0
);

// Al reabrir, el formulario arranca limpio (evita filtrar datos del intento anterior).
watch(
  () => props.open,
  (v) => {
    if (!v) return;
    name.value = '';
    email.value = '';
    password.value = '';
    selectedRoles.value = ['creador'];
    errorMsg.value = '';
  }
);

async function submit() {
  if (!canSave.value) return;
  saving.value = true;
  errorMsg.value = '';
  try {
    const user = await usersStore.createUser({
      name: name.value.trim(),
      email: email.value.trim(),
      password: password.value,
      roles: selectedRoles.value,
    });
    emit('created', user);
    emit('close');
  } catch (err) {
    errorMsg.value = err?.details?.length
      ? err.details.map((d) => d.message).join(' · ')
      : (err?.message ?? 'No se pudo crear el usuario.');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <BottomSheet :open="open" title="Nuevo usuario" @close="emit('close')">
    <form class="user-form" @submit.prevent="submit">
      <BaseInput v-model="name" label="Nombre" placeholder="Nombre y apellido" autocomplete="off" />
      <BaseInput
        v-model="email"
        type="email"
        label="Correo"
        placeholder="correo@ejemplo.com"
        autocomplete="off"
      />
      <BaseInput
        v-model="password"
        type="password"
        label="Contraseña inicial (mínimo 8 caracteres)"
        placeholder="••••••••"
        autocomplete="new-password"
      />

      <RoleChecklist v-model="selectedRoles" :roles="usersStore.roles" :disabled="saving" />

      <p v-if="errorMsg" class="user-form__error" role="alert">{{ errorMsg }}</p>

      <BaseButton type="submit" variant="primary" size="lg" :disabled="!canSave">
        {{ saving ? 'Creando…' : 'Crear usuario' }}
      </BaseButton>
    </form>
  </BottomSheet>
</template>

<style scoped>
.user-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.user-form__error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--font-size-sm);
}
</style>
