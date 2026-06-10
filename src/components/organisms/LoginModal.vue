<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import BaseInput from '../atoms/BaseInput.vue';
import BaseButton from '../atoms/BaseButton.vue';
import BaseIcon from '../atoms/BaseIcon.vue';
import { useAuthStore } from '../../stores/auth.store.js';

const emit = defineEmits(['close', 'success']);
const auth = useAuthStore();

const email = ref('');
const password = ref('');
const loading = ref(false);
const errorMsg = ref('');

async function submit() {
  if (loading.value) return;
  errorMsg.value = '';
  loading.value = true;
  try {
    await auth.login(email.value.trim(), password.value);
    emit('success');
  } catch (err) {
    errorMsg.value =
      err?.status === 401
        ? 'Correo o contraseña incorrectos.'
        : err?.status === 403
          ? 'Tu usuario está deshabilitado.'
          : 'No se pudo iniciar sesión. Revisa tu conexión.';
  } finally {
    loading.value = false;
  }
}

function onKey(e) {
  if (e.key === 'Escape') emit('close');
}
onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <div class="login-overlay" @click.self="emit('close')">
    <div class="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-title">
      <header class="login-modal__head">
        <h2 id="login-title">Iniciar sesión</h2>
        <BaseButton variant="ghost" icon-only aria-label="Cerrar" @click="emit('close')">
          <BaseIcon name="close" :size="20" />
        </BaseButton>
      </header>

      <form class="login-modal__form" @submit.prevent="submit">
        <BaseInput
          v-model="email"
          type="email"
          label="Correo"
          placeholder="tucorreo@ejemplo.com"
          autocomplete="email"
        />
        <BaseInput
          v-model="password"
          type="password"
          label="Contraseña"
          placeholder="••••••••"
          autocomplete="current-password"
        />

        <p v-if="errorMsg" class="login-modal__error" role="alert">{{ errorMsg }}</p>

        <BaseButton
          type="submit"
          variant="primary"
          size="lg"
          :disabled="loading || !email || !password"
        >
          {{ loading ? 'Entrando…' : 'Entrar' }}
        </BaseButton>
      </form>
    </div>
  </div>
</template>

<style scoped>
.login-overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgb(0 0 0 / 0.45);
  backdrop-filter: blur(2px);
  padding: var(--space-4);
}
.login-modal {
  width: 100%;
  max-width: 420px;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  padding: var(--space-5);
  animation: slide-up var(--transition-base);
}
.login-modal__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--space-4);
}
.login-modal__head h2 {
  margin: 0;
  font-size: var(--font-size-xl);
}
.login-modal__form {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}
.login-modal__error {
  margin: 0;
  color: var(--color-danger);
  font-size: var(--font-size-sm);
}
@keyframes slide-up {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (min-width: 768px) {
  .login-overlay {
    align-items: center;
  }
}
@media (prefers-reduced-motion: reduce) {
  .login-modal {
    animation: none;
  }
}
</style>
