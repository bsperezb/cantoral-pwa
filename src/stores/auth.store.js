import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { api } from '../services/apiClient.js';

/**
 * Sesión del usuario. La fuente de verdad del RBAC es el SERVIDOR: el JWT vive en
 * una cookie httpOnly (no legible por JS, por seguridad). El front sólo cachea el
 * perfil devuelto por /auth/me para GATEAR la UI por permisos; el backend revalida
 * cada petición protegida.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref(null); // { id, name, email, roles[], permissions[] }
  const status = ref('idle'); // 'idle' | 'loading' | 'authenticated' | 'anonymous'
  const error = ref(null);

  const isAuthenticated = computed(() => !!user.value);
  const permissions = computed(() => user.value?.permissions ?? []);
  const roles = computed(() => user.value?.roles ?? []);
  const displayName = computed(() => user.value?.name ?? '');

  /** ¿El usuario tiene este permiso atómico? (ej. 'songs:create'). */
  function can(permission) {
    return permissions.value.includes(permission);
  }
  function hasRole(role) {
    return roles.value.includes(role);
  }

  // Promesa memoizada de la primera resolución de sesión, para que el guard del
  // router y App.vue compartan UNA sola llamada a /auth/me (evita carreras en
  // deep-links a rutas protegidas tras recarga dura).
  let initPromise = null;
  function ensureLoaded() {
    if (!initPromise) initPromise = fetchMe();
    return initPromise;
  }

  /** Carga el perfil desde la cookie de sesión. Silencioso si no hay sesión. */
  async function fetchMe() {
    status.value = 'loading';
    try {
      const data = await api.get('/auth/me');
      user.value = { ...data.user, roles: data.roles, permissions: data.permissions };
      status.value = 'authenticated';
    } catch {
      user.value = null;
      status.value = 'anonymous';
    }
    return user.value;
  }

  async function login(email, password) {
    error.value = null;
    await api.post('/auth/login', { email, password });
    return fetchMe();
  }

  async function logout() {
    try {
      await api.post('/auth/logout');
    } catch {
      /* aunque falle la red, limpiamos el estado local */
    }
    user.value = null;
    status.value = 'anonymous';
  }

  return {
    user,
    status,
    error,
    isAuthenticated,
    permissions,
    roles,
    displayName,
    can,
    hasRole,
    fetchMe,
    ensureLoaded,
    login,
    logout,
  };
});
