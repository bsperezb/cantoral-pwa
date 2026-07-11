import { defineStore } from 'pinia';
import { ref } from 'vue';
import { api } from '../services/apiClient.js';

/** Normaliza un usuario del backend al shape que consume la UI de administración. */
function mapUser(u) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    isActive: u.isActive,
    roles: (u.roles ?? []).map((r) => r.name),
    createdAt: u.createdAt,
  };
}

/** Normaliza un rol del catálogo (los roles viven en la BD, nunca hardcodeados). */
function mapRole(r) {
  return {
    name: r.name,
    description: r.description ?? '',
    permissions: (r.permissions ?? []).map((p) => p.code),
  };
}

/**
 * Administración de usuarios (requiere permiso users:manage; el backend
 * revalida cada acción). Sin caché offline: es una pantalla de gestión,
 * no tiene sentido operarla sin red.
 */
export const useUsersStore = defineStore('users', () => {
  const users = ref([]);
  const roles = ref([]);
  const loading = ref(false);
  const error = ref(null);

  /** Actualiza en sitio la fila devuelta por el backend tras una mutación. */
  function upsert(user) {
    const mapped = mapUser(user);
    const idx = users.value.findIndex((u) => u.id === mapped.id);
    if (idx >= 0) users.value[idx] = mapped;
    else users.value.unshift(mapped);
    return mapped;
  }

  /** Carga usuarios y catálogo de roles (una sola pasada para la vista). */
  async function load() {
    loading.value = true;
    error.value = null;
    try {
      const [usersData, rolesData] = await Promise.all([api.get('/users'), api.get('/roles')]);
      users.value = (usersData.users ?? []).map(mapUser);
      roles.value = (rolesData.roles ?? []).map(mapRole);
    } catch (err) {
      error.value = err?.message ?? 'No se pudieron cargar los usuarios.';
    } finally {
      loading.value = false;
    }
  }

  /** Crea un usuario con roles explícitos (default del backend: 'creador'). */
  async function createUser({ email, name, password, roles: roleNames }) {
    const { user } = await api.post('/users', { email, name, password, roles: roleNames });
    return upsert(user);
  }

  /** Habilita/deshabilita. Al deshabilitar, el backend revoca sus sesiones. */
  async function setActive(id, isActive) {
    const { user } = await api.patch(`/users/${id}/status`, { isActive });
    return upsert(user);
  }

  /** Reset de contraseña (solo admin). Revoca las sesiones del usuario. */
  async function resetPassword(id, password) {
    await api.patch(`/users/${id}/password`, { password });
  }

  /** Reemplaza el conjunto de roles del usuario. */
  async function setRoles(id, roleNames) {
    const { user } = await api.put(`/users/${id}/roles`, { roles: roleNames });
    return upsert(user);
  }

  return {
    users,
    roles,
    loading,
    error,
    load,
    createUser,
    setActive,
    resetPassword,
    setRoles,
  };
});
