<script setup>
import { ref, computed, watch } from 'vue';
import BottomSheet from '../molecules/BottomSheet.vue';
import RoleChecklist from '../molecules/RoleChecklist.vue';
import BaseInput from '../atoms/BaseInput.vue';
import BaseButton from '../atoms/BaseButton.vue';
import BaseToggle from '../atoms/BaseToggle.vue';
import { useAuthStore } from '../../stores/auth.store.js';
import { useUsersStore } from '../../stores/users.store.js';

/**
 * Sheet de gestión de un usuario existente: habilitar/deshabilitar,
 * reasignar roles y resetear contraseña (cada acción es independiente).
 */
const props = defineProps({
  /** @type {{ id:string, name:string, email:string, isActive:boolean, roles:string[] } | null} */
  user: { type: Object, default: null },
});
const emit = defineEmits(['close']);
const auth = useAuthStore();
const usersStore = useUsersStore();

const selectedRoles = ref([]);
const newPassword = ref('');
const busy = ref(false);
const errorMsg = ref('');
const successMsg = ref('');

// Editarse a sí mismo está bloqueado: deshabilitarse o quitarse admin dejaría
// la administración sin acceso. Otro admin puede hacerlo si hiciera falta.
const isSelf = computed(() => props.user && String(props.user.id) === String(auth.user?.id));
const rolesChanged = computed(
  () =>
    props.user &&
    [...selectedRoles.value].sort().join(',') !== [...props.user.roles].sort().join(',')
);

// Por id, no por objeto: cada mutación reemplaza la fila en el store y no debe
// resetear el formulario ni borrar los mensajes de resultado.
watch(
  () => props.user?.id,
  () => {
    selectedRoles.value = props.user ? [...props.user.roles] : [];
    newPassword.value = '';
    errorMsg.value = '';
    successMsg.value = '';
  }
);

/** Envuelve una acción del store con estado busy y mensajes de resultado. */
async function run(action, okMessage) {
  if (busy.value) return;
  busy.value = true;
  errorMsg.value = '';
  successMsg.value = '';
  try {
    await action();
    successMsg.value = okMessage;
  } catch (err) {
    errorMsg.value = err?.details?.length
      ? err.details.map((d) => d.message).join(' · ')
      : (err?.message ?? 'No se pudo completar la acción.');
  } finally {
    busy.value = false;
  }
}

function toggleActive(isActive) {
  const label = isActive ? 'Usuario habilitado.' : 'Usuario deshabilitado (sesiones revocadas).';
  run(() => usersStore.setActive(props.user.id, isActive), label);
}

function saveRoles() {
  run(() => usersStore.setRoles(props.user.id, selectedRoles.value), 'Roles actualizados.');
}

function resetPassword() {
  run(async () => {
    await usersStore.resetPassword(props.user.id, newPassword.value);
    newPassword.value = '';
  }, 'Contraseña restablecida (sesiones revocadas).');
}
</script>

<template>
  <BottomSheet :open="!!user" :title="user?.name ?? ''" @close="emit('close')">
    <template v-if="user">
      <p class="manage__email">{{ user.email }}</p>

      <p v-if="isSelf" class="manage__self-note" role="note">
        Esta es tu propia cuenta: para evitar perder el acceso de administración, pídele a otro
        administrador cualquier cambio sobre ella.
      </p>

      <template v-else>
        <section class="manage__section">
          <BaseToggle
            :model-value="user.isActive"
            :label="user.isActive ? 'Cuenta habilitada' : 'Cuenta deshabilitada'"
            :disabled="busy"
            @update:model-value="toggleActive"
          />
          <p class="manage__hint">Al deshabilitarla se cierran todas sus sesiones.</p>
        </section>

        <section class="manage__section">
          <RoleChecklist v-model="selectedRoles" :roles="usersStore.roles" :disabled="busy" />
          <BaseButton
            variant="secondary"
            :disabled="busy || !rolesChanged || selectedRoles.length === 0"
            @click="saveRoles"
          >
            Guardar roles
          </BaseButton>
        </section>

        <section class="manage__section">
          <BaseInput
            v-model="newPassword"
            type="password"
            label="Nueva contraseña (mínimo 8 caracteres)"
            placeholder="••••••••"
            autocomplete="new-password"
          />
          <BaseButton
            variant="secondary"
            :disabled="busy || newPassword.length < 8"
            @click="resetPassword"
          >
            Restablecer contraseña
          </BaseButton>
        </section>
      </template>

      <p v-if="errorMsg" class="manage__error" role="alert">{{ errorMsg }}</p>
      <p v-if="successMsg" class="manage__success" role="status">{{ successMsg }}</p>
    </template>
  </BottomSheet>
</template>

<style scoped>
.manage__email {
  margin: 0;
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.manage__self-note {
  margin: 0;
  padding: var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface-2);
  color: var(--color-text-muted);
  font-size: var(--font-size-sm);
}
.manage__section {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-top: var(--space-3);
  border-top: 1px solid var(--color-border);
}
.manage__hint {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-muted);
}
.manage__error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--font-size-sm);
}
.manage__success {
  margin: 0;
  color: var(--color-success, #15803d);
  font-size: var(--font-size-sm);
}
</style>
