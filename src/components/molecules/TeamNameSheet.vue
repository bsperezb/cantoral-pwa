<script setup>
// Sheet para crear o renombrar un equipo (un solo campo). El error del servidor se muestra junto al campo.
import { ref, watch } from 'vue';
import BottomSheet from './BottomSheet.vue';

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, required: true },
  initial: { type: String, default: '' },
  submitLabel: { type: String, default: 'Guardar' },
  busy: { type: Boolean, default: false },
  error: { type: String, default: '' },
});
const emit = defineEmits(['close', 'save']);

const name = ref('');
watch(
  () => props.open,
  (v) => {
    if (v) name.value = props.initial;
  }
);

function submit() {
  const clean = name.value.trim();
  if (clean) emit('save', clean);
}
</script>

<template>
  <BottomSheet :open="open" :title="title" @close="emit('close')">
    <form class="form" @submit.prevent="submit">
      <label class="form__label" for="team-name">Nombre del equipo</label>
      <input
        id="team-name"
        v-model="name"
        class="form__input"
        type="text"
        maxlength="80"
        autocomplete="off"
        placeholder="Ej. Coro de las 11:00"
        :aria-invalid="error ? 'true' : 'false'"
        :aria-describedby="error ? 'team-name-error' : undefined"
        required
      />
      <p v-if="error" id="team-name-error" class="form__error" role="alert">{{ error }}</p>
      <button type="submit" class="form__submit" :disabled="busy || !name.trim()">
        {{ busy ? 'Guardando…' : submitLabel }}
      </button>
    </form>
  </BottomSheet>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.form__label {
  font-size: var(--font-size-sm);
  font-weight: 600;
  color: var(--color-text);
}
.form__input {
  min-height: 44px;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-bg);
  color: var(--color-text);
  font: inherit;
}
.form__input[aria-invalid='true'] {
  border-color: var(--color-danger);
}
.form__error {
  margin: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text);
  border-left: 3px solid var(--color-danger);
  padding-left: var(--space-2);
}
.form__submit {
  min-height: 44px;
  margin-top: var(--space-2);
  border-radius: var(--radius-md);
  background: var(--color-primary);
  color: var(--color-primary-contrast);
  font-weight: 700;
}
.form__submit:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>
