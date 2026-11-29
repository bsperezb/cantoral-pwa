import { useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth.store.js';

/** Cierra la sesión y navega SIEMPRE al Home, sin importar la pantalla actual. */
export function useLogout() {
  const auth = useAuthStore();
  const router = useRouter();
  return async function logout() {
    await auth.logout();
    await router.push({ name: 'home' });
  };
}
